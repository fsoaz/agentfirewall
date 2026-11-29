#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { readFileSync, realpathSync, existsSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { filesystemProxy } from "./filesystem.ts";
import { parsePolicy } from "./policy.ts";

async function main() {
  const [command, flag, filename, ...extra] = process.argv.slice(2);
  if (!["validate", "doctor", "serve"].includes(command ?? "") || flag !== "--config" || !filename || filename.startsWith("--") || extra.length) {
    console.error("Usage: agentfirewall <validate|doctor|serve> --config <file>");
    return 2;
  }
  const policy = parsePolicy(readFileSync(filename, "utf8"), resolve(filename));
  if (command === "validate") {
    console.log("Configuration valid");
    return 0;
  }
  if (process.platform !== "linux") throw new Error("Filesystem mapping requires Linux");
  const entry = realpathSync(policy.entry);
  let dir = dirname(entry);
  while (!existsSync(join(dir, "package.json"))) {
    if (dirname(dir) === dir) throw new Error("Missing upstream package manifest");
    dir = dirname(dir);
  }
  const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  if (pkg.name !== "@modelcontextprotocol/server-filesystem" || pkg.version !== "2.4.1"
      || pkg.bin?.["mcp-server-filesystem"] !== "dist/index.js" || realpathSync(join(dir, "dist/index.js")) !== entry) {
    throw new Error("Expected the installed filesystem server 2.4.1 executable");
  }
  const version = execFileSync(policy.node, ["--version"], { encoding: "utf8", timeout: 5000, env: {}, stdio: ["ignore", "pipe", "ignore"] });
  if (!/^v24\.\d+\.\d+\s*$/.test(version)) throw new Error("upstream.node must run Node 24.x");
  if (!statSync(policy.root).isDirectory()) throw new Error("root must be a directory");
  const session = await filesystemProxy(policy.root, policy.resources, policy.grant, policy.node,
    [entry, "--read-only", "--confine-roots", policy.root], true);
  if (command === "doctor") {
    await session.close();
    console.log("Runtime, filesystem mappings, and upstream descriptor verified");
  } else {
    process.stdin.once("end", () => { void session.close(); });
    serveStdio(() => session.server, { onerror: () => console.error("MCP transport error") });
  }
  return 0;
}
try { process.exitCode = await main(); }
catch (error) {
  console.error(error instanceof Error ? error.message : "AgentFirewall startup failed");
  process.exitCode = 1;
}
