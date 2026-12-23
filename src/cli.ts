#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { openSync, closeSync, readSync, readFileSync, realpathSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { validateRoot } from "./root.ts";
import { filesystemProxy } from "./filesystem.ts";
import { maxPolicyBytes, parsePolicy } from "./policy.ts";
import { decodeFilesystemFrame } from "./session.ts";
import { BoundedStdioTransport } from "./stdio.ts";

async function main() {
  const [command, flag, filename, ...extra] = process.argv.slice(2);
  if (!["validate", "doctor", "serve"].includes(command ?? "") || flag !== "--config" || !filename || filename.startsWith("--") || extra.length) {
    console.error("Usage: agentfirewall <validate|doctor|serve> --config <file>");
    return 2;
  }
  const fd = openSync(filename, "r");
  const bytes = Buffer.alloc(maxPolicyBytes + 1);
  let length = 0;
  try {
    while (length < bytes.length) {
      const count = readSync(fd, bytes, length, bytes.length - length, null);
      if (!count) break;
      length += count;
    }
  } finally {
    closeSync(fd);
  }
  if (length > maxPolicyBytes) throw new Error("Policy too large");
  const policy = parsePolicy(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, length)), resolve(filename));
  if (command === "validate") {
    console.log("Configuration valid");
    return 0;
  }
  if (process.platform !== "linux") throw new Error("Filesystem mapping requires Linux");
  const root = validateRoot(policy.root);
  const entry = realpathSync(policy.entry);
  let dir = dirname(entry);
  while (!existsSync(join(dir, "package.json"))) {
    if (dirname(dir) === dir) throw new Error("Missing upstream package manifest");
    dir = dirname(dir);
  }
  const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  if (pkg.name !== "@modelcontextprotocol/server-filesystem" || pkg.version !== "2.5.0"
      || pkg.bin?.["mcp-server-filesystem"] !== "dist/index.js" || realpathSync(join(dir, "dist/index.js")) !== entry) {
    throw new Error("Expected the installed filesystem server 2.5.0 executable");
  }
  const version = execFileSync(policy.node, ["--version"], { encoding: "utf8", timeout: 5000, env: {}, stdio: ["ignore", "pipe", "ignore"] });
  if (!/^v24\.\d+\.\d+\s*$/.test(version)) throw new Error("upstream.node must run Node 24.x");
  const session = await filesystemProxy(root, policy.resources, policy.grant, policy.node,
    [entry, "--read-only", "--confine-roots", root.path], true);
  if (command === "doctor") {
    await session.close();
    console.log("Runtime, filesystem mappings, and upstream descriptor verified");
  } else {
    const transport = new BoundedStdioTransport(process.stdin, process.stdout, async (failed) => {
      if (failed) process.exitCode = 1;
      try {
        await session.close();
      } catch {
        console.error("Shutdown failed");
        process.exitCode = 1;
      } finally {
        process.off("SIGTERM", shutdown);
        process.off("SIGINT", shutdown);
      }
    }, decodeFilesystemFrame);
    function shutdown() {
      void transport.close().catch(() => {
        console.error("Shutdown failed");
        process.exitCode = 1;
      });
    }
    process.on("SIGTERM", shutdown);
    process.on("SIGINT", shutdown);
    const server = transport.observeDelivery(session.server);
    serveStdio(() => server, { transport, onerror: () => console.error("MCP transport error") });
  }
  return 0;
}
try {
  const status = await main();
  if (status !== 0 || process.exitCode === undefined) process.exitCode = status;
}
catch {
  console.error("AgentFirewall startup failed");
  process.exitCode = 1;
}
