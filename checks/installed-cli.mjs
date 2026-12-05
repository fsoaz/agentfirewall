import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

process.env.AF_SYNTHETIC_ENV_CHECK = "fixture";
const bin = process.env.NODE24_BIN;
if (!bin) throw new Error("Set NODE24_BIN and install the locked filesystem fixture first");
const base = mkdtempSync(join(tmpdir(), "af-cli-"));
const consumer = join(base, "consumer");
const cwd = join(base, "unrelated");
const conf = join(base, "config");
const root = join(conf, "docs");
const filename = join(conf, "policy.json");
const log = join(base, "events");
const shim = join(base, "instrumented-node");
const fixture = fileURLToPath(new URL("./filesystem/", import.meta.url));
const entry = join(fixture, "node_modules/@modelcontextprotocol/server-filesystem/dist/index.js");
const policy = { version: 1, mapping: "filesystem.read.v1", root: "docs", upstream: { node: shim, entry },
  resources: { public: "approved", private: "restricted" }, grants: { "files.read": ["public"] } };
const save = () => writeFileSync(filename, JSON.stringify(policy));
const events = () => existsSync(log) ? readFileSync(log, "utf8").trim().split("\n").map((line) => JSON.parse(line)) : [];
const calls = () => events().filter((row) => "call" in row);
try {
  mkdirSync(root, { recursive: true });
  mkdirSync(consumer);
  mkdirSync(cwd);
  const packed = JSON.parse(execFileSync("npm", ["pack", "--ignore-scripts", "--json", "--pack-destination", base], { encoding: "utf8" }))[0];
  assert.ok(packed.files.every(({ path }) => /^(dist\/|README.md$|LICENSE$|package.json$)/.test(path)));
  execFileSync("npm", ["install", "--omit=dev", "--no-audit", "--no-fund", join(base, packed.filename)], { cwd: consumer });
  const cli = join(consumer, "node_modules/.bin/agentfirewall");
  assert.equal(realpathSync(cli), join(consumer, "node_modules/agent-firewall/dist/cli.js"));
  const run = (...args) => spawnSync(cli, args, { cwd, encoding: "utf8", timeout: 15000 });
  const command = (cmd) => run(cmd, "--config", filename);
  writeFileSync(shim, `#!${process.execPath}
const fs = require("node:fs");
if (process.env.AF_SYNTHETIC_ENV_CHECK) process.exit(4);
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({launch:true})+"\\n");
if (process.argv[2] === "--version") {
  process.stdout.write(require("node:child_process").execFileSync(${JSON.stringify(bin)}, ["--version"]));
} else {
  const [entry, ro, confined, root] = process.argv.slice(2);
  if(ro !== "--read-only" || confined !== "--confine-roots") process.exit(3);
  process.argv = [process.execPath,"observer",${JSON.stringify(log)},${JSON.stringify(bin)},entry,root];
  import(${JSON.stringify(new URL("./filesystem/observer.mjs", import.meta.url).href)});
}`, { mode: 0o755 });
  save();
  assert.equal(command("validate").status, 0);
  assert.equal(run("validate", "--config", filename, "--config", filename).status, 2);
  writeFileSync(filename, "{}");
  for (const action of ["doctor", "serve"]) assert.equal(command(action).status, 1);
  assert.deepEqual(events(), []);
  writeFileSync(join(root, "approved"), "public fixture");
  writeFileSync(join(root, "restricted"), "private fixture");
  save();

  const fake = join(base, "fake");
  mkdirSync(join(fake, "dist"), { recursive: true });
  const candidate = join(fake, "dist/index.js");
  writeFileSync(candidate, "");
  policy.upstream.entry = candidate;
  for (const [name, version, executable] of [
    ["wrong", "2.4.1", "dist/index.js"],
    ["@modelcontextprotocol/server-filesystem", "0.0.0", "dist/index.js"],
    ["@modelcontextprotocol/server-filesystem", "2.4.1", "wrong.js"],
  ]) {
    writeFileSync(join(fake, "package.json"), JSON.stringify({ name, version, bin: { "mcp-server-filesystem": executable } }));
    save();
    assert.equal(command("serve").status, 1);
  }
  // A package claiming the right identity must still pass live discovery.
  writeFileSync(join(fake, "package.json"), JSON.stringify({ type: "module", name: "@modelcontextprotocol/server-filesystem",
    version: "2.4.1", bin: { "mcp-server-filesystem": "dist/index.js" } }));
  const synthetic = new URL("../examples/upstream.ts", import.meta.url).href;
  const sdk = import.meta.resolve("@modelcontextprotocol/server/stdio");
  writeFileSync(candidate, `import { serveStdio } from ${JSON.stringify(sdk)};
    import { labelServer } from ${JSON.stringify(synthetic)};
    serveStdio(() => labelServer());`);
  assert.equal(command("doctor").status, 1);
  assert.equal(calls().length, 0);
  policy.upstream.entry = entry;
  const wrongNode = join(base, "wrong-node");
  writeFileSync(wrongNode, "#!/bin/sh\necho v22.0.0\n", { mode: 0o755 });
  policy.upstream.node = wrongNode;
  save();
  assert.equal(command("doctor").status, 1);
  policy.upstream.node = shim;
  save();
  async function session(callback) {
    const client = new Client({ name: "installed-check", version: "1" });
    try {
      await client.connect(new StdioClientTransport({ command: cli, args: ["serve", "--config", filename], cwd }));
      assert.deepEqual((await client.listTools()).tools.map((t) => t.name), ["files.read"]);
      await assert.rejects(client.callTool({ name: "read_file", arguments: {} }));
      await callback(async (fileId, allowed) => {
        const response = await client.callTool({ name: "files.read", arguments: { fileId } });
        assert.equal(response.isError, !allowed);
        assert.deepEqual(response.content, [{ type: "text", text: allowed ? fileId + " fixture" : "RESOURCE_NOT_GRANTED" }]);
      });
    } finally { await client.close(); }
  }
  await session(async (read) => {
    await read("public", true);
    await read("private", false);
    await read("public", true);
  });
  assert.deepEqual(calls().map((row) => row.file), ["file-1", "file-1"]);
  const doctor = command("doctor");
  assert.equal(doctor.status, 0, doctor.stderr);
  assert.equal(calls().length, 2);
  await session(async (read) => {
    policy.grants["files.read"] = ["private"];
    save();
    await read("public", true);
    await read("private", false);
  });
  await session(async (read) => { await read("public", false); await read("private", true); });
  policy.grants["files.read"] = [];
  save();
  await session(async (read) => { await read("public", false); await read("private", false); });
  assert.equal(calls().length, 4);
  for (const {pid} of events().filter((e) => e.pid)) assert.throws(() => process.kill(pid, 0), { code: "ESRCH" });
  console.log("Installed CLI passed: 0 invalid-policy spawns, 0 doctor calls, 2 granted primary forwards, restart and empty-grant checks passed.");
} finally { rmSync(base, { recursive: true, force: true }); }
