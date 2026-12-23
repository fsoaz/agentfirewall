import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { chmodSync, copyFileSync, renameSync, symlinkSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

process.env.AF_SYNTHETIC_ENV_CHECK = "fixture";
const bin = process.env.NODE24_BIN;
if (!bin) throw new Error("Set NODE24_BIN and install the locked filesystem fixture first");
const bundle = process.env.AF_CLI_RELEASE_BUNDLE;
const base = mkdtempSync(join(tmpdir(), "af-cli-"));
const consumer = join(base, "consumer");
const cwd = join(base, "unrelated");
const conf = join(base, "config");
const root = join(conf, "docs");
const filename = join(conf, "policy.json");
const log = join(base, "events");
const shim = join(base, "instrumented-node");
const dist = fileURLToPath(new URL("../dist/", import.meta.url));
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
  mkdirSync(dist, { recursive: true });
  const leftover = mkdtempSync(join(dist, "inventory-check-"));
  let packed;
  try {
    writeFileSync(join(leftover, "retired.js"), "// Synthetic leftover from an earlier build\n");
    packed = JSON.parse(execFileSync("npm", ["pack", "--json", "--pack-destination", base], { encoding: "utf8" }))[0];
    assert.deepEqual(packed.files.map(({ path }) => path).sort(), [
      "LICENSE",
      "README.md",
      "dist/cli.js",
      "dist/contracts.js",
      "dist/core.js",
      "dist/filesystem.js",
      "dist/policy.js",
      "dist/proxy.js",
      "dist/read-contract.json",
      "dist/root.js",
      "dist/session.js",
      "dist/stdio.js",
      "package.json",
    ]);
  } finally {
    rmSync(leftover, { recursive: true, force: true });
  }
  if (bundle) {
    assert.deepEqual(readFileSync(join(bundle, packed.filename)), readFileSync(join(base, packed.filename)),
      "Release tarball differs from the checkout's packed CLI");
    for (const filename of ["package.json", "package-lock.json", packed.filename]) {
      copyFileSync(join(bundle, filename), join(consumer, filename));
    }
    const manifest = JSON.parse(readFileSync(join(consumer, "package.json"), "utf8"));
    const lock = JSON.parse(readFileSync(join(consumer, "package-lock.json"), "utf8"));
    const dependency = `file:${packed.filename}`;
    assert.deepEqual(manifest.dependencies, { "agent-firewall": dependency });
    assert.equal(lock.packages["node_modules/agent-firewall"].resolved, dependency);
    assert.equal(lock.packages["node_modules/agent-firewall"].integrity, packed.integrity);
    execFileSync("npm", ["ci", "--omit=dev", "--ignore-scripts", "--no-audit", "--no-fund"], { cwd: consumer });
    console.log(`Verified frozen CLI tarball and consumer lock (${packed.integrity})`);
  } else {
    execFileSync("npm", ["install", "--omit=dev", "--no-audit", "--no-fund", join(base, packed.filename)], { cwd: consumer });
  }
  const cli = join(consumer, "node_modules/.bin/agentfirewall");
  assert.equal(realpathSync(cli), join(consumer, "node_modules/agent-firewall/dist/cli.js"));
  const run = (...args) => spawnSync(cli, args, { cwd, encoding: "utf8", timeout: 15000 });
  const command = (cmd) => run(cmd, "--config", filename);
  writeFileSync(shim, `#!${process.execPath}
const fs = require("node:fs");
if (process.env.AF_SYNTHETIC_ENV_CHECK) process.exit(4);
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({launch:true})+"\\n");
const mode = fs.readFileSync(${JSON.stringify(join(base, "mode"))}, "utf8");
if (process.argv[2] === "--version") {
  if (mode === "version") {
    fs.renameSync(${JSON.stringify(root)}, ${JSON.stringify(root + "-saved")});
    fs.cpSync(${JSON.stringify(root + "-saved")}, ${JSON.stringify(root)}, { recursive: true });
  }
  process.stdout.write(require("node:child_process").execFileSync(${JSON.stringify(bin)}, ["--version"]));
} else {
  const [entry, ro, confined, root] = process.argv.slice(2);
  if(ro !== "--read-only" || confined !== "--confine-roots") process.exit(3);
  process.argv = [process.execPath,"observer",${JSON.stringify(log)},${JSON.stringify(bin)},entry,root,mode];
  if (root !== ${JSON.stringify(root)}) process.exit(5);
  import(${JSON.stringify(new URL("./filesystem/observer.mjs", import.meta.url).href)});
}`, { mode: 0o755 });
  const mode = join(base, "mode");
  writeFileSync(mode, "normal");
  save();
  assert.equal(command("validate").status, 0);
  assert.equal(run("validate", "--config", filename, "--config", filename).status, 2);
  writeFileSync(filename, "{}");
  for (const action of ["doctor", "serve"]) assert.equal(command(action).status, 1);
  assert.deepEqual(events(), []);
  writeFileSync(join(root, "approved"), "public fixture");
  writeFileSync(join(root, "restricted"), "private fixture");
  save();

  const preload = join(base, "inspect.cjs");
  writeFileSync(preload, `
const fs = require("node:fs");
const targets = ${JSON.stringify([conf, shim, fixture])};
const offline = process.argv.includes("validate");
for (const name of ["statSync", "lstatSync", "accessSync", "existsSync", "realpathSync", "readFileSync", "openSync"]) {
  const original = fs[name];
  fs[name] = function(path, ...args) {
    if (offline && path !== ${JSON.stringify(filename)} && typeof path === "string" &&
        targets.some(t => path === t || path.startsWith(t + "/"))) process.exit(6);
    const result = original(path, ...args);
    if (!offline && name === "realpathSync" && path === ${JSON.stringify(join(root, "restricted"))}) {
      fs.renameSync(${JSON.stringify(root)}, ${JSON.stringify(root + "-saved")});
    }
    return result;
  };
  Object.assign(fs[name], original);
}
require("node:module").syncBuiltinESMExports();
`);
  const instrument = (action) => spawnSync(process.execPath, ["--require", preload, cli, action, "--config", filename],
    { cwd, encoding: "utf8", timeout: 15000 });
  assert.equal(instrument("validate").status, 0);
  assert.deepEqual(events(), []);
  assert.notEqual(process.getuid(), 0, "Run permission checks as an unprivileged account");
  symlinkSync(root, join(conf, "linked"));
  symlinkSync(conf, join(conf, "ancestor"));
  symlinkSync("absent", join(conf, "dangling"));
  symlinkSync("loop", join(conf, "loop"));
  const locked = join(conf, "locked");
  mkdirSync(join(locked, "child"), { recursive: true });
  chmodSync(locked, 0);
  const invalid = ["linked", "ancestor/docs", "dangling", "loop", "absent", "docs/approved",
    "docs/approved/nested", "locked", "locked/child", "docs/../docs"];
  try {
    for (const path of invalid) {
      policy.root = path;
      save();
      assert.equal(instrument("validate").status, path.includes("..") ? 1 : 0, path);
      for (const action of ["doctor", "serve"]) {
        const result = command(action);
        assert.equal(result.status, 1, action + " " + path);
        assert.equal(result.stdout, "");
        assert.equal(result.stderr.trim(), "AgentFirewall startup failed");
        assert.deepEqual(events(), []);
      }
    }
  } finally { chmodSync(locked, 0o700); }
  console.log(invalid.length * 2, "invalid root starts, zero configured launches, uid", process.getuid());
  policy.root = root;
  save();
  for (const phase of ["version", "preconnect", "discovery"]) {
    writeFileSync(mode, phase);
    for (const action of ["doctor", "serve"]) {
      const start = events().length;
      const result = phase === "preconnect" ? instrument(action) : command(action);
      assert.equal(result.status, 1, action + " " + phase);
      assert.equal(result.stdout, "");
      const observed = events().slice(start);
      assert.equal(observed.filter(e => e.launch).length, phase === "discovery" ? 2 : 1);
      assert.equal(observed.filter(e => "discovery" in e).length, phase === "discovery" ? 1 : 0);
      assert.equal(calls().length, 0);
      if (phase === "version") rmSync(root, { recursive: true });
      renameSync(root + "-saved", root);
    }
  }
  writeFileSync(mode, "normal");
  assert.equal(command("doctor").status, 0);
  assert.equal(calls().length, 0);
  policy.root = "docs";
  save();

  const fake = join(base, "fake");
  mkdirSync(join(fake, "dist"), { recursive: true });
  const candidate = join(fake, "dist/index.js");
  writeFileSync(candidate, "");
  policy.upstream.entry = candidate;
  const beforeIdentityChecks = events().length;
  for (const [name, version, executable] of [
    ["wrong", "2.5.0", "dist/index.js"],
    ["@modelcontextprotocol/server-filesystem", "2.4.1", "dist/index.js"],
    ["@modelcontextprotocol/server-filesystem", "2.4.2", "dist/index.js"],
    ["@modelcontextprotocol/server-filesystem", "2.4.3", "wrong.js"],
    ["@modelcontextprotocol/server-filesystem", "2.5.0", "wrong.js"],
  ]) {
    writeFileSync(join(fake, "package.json"), JSON.stringify({ name, version, bin: { "mcp-server-filesystem": executable } }));
    save();
    for (const action of ["doctor", "serve"]) assert.equal(command(action).status, 1);
    assert.equal(events().length, beforeIdentityChecks);
  }
  // A package claiming the right identity must still pass live discovery.
  writeFileSync(join(fake, "package.json"), JSON.stringify({ type: "module", name: "@modelcontextprotocol/server-filesystem",
    version: "2.5.0", bin: { "mcp-server-filesystem": "dist/index.js" } }));
  const synthetic = new URL("../examples/upstream.ts", import.meta.url).href;
  const sdk = import.meta.resolve("@modelcontextprotocol/server/stdio");
  writeFileSync(candidate, `import { serveStdio } from ${JSON.stringify(sdk)};
    import { labelServer } from ${JSON.stringify(synthetic)};
    serveStdio(() => labelServer());`);
  assert.equal(command("doctor").status, 1);
  assert.equal(events().slice(beforeIdentityChecks).filter((event) => "discovery" in event).length, 1);
  assert.equal(calls().length, 0);
  policy.upstream.entry = entry;
  const wrongNode = join(base, "wrong-node");
  writeFileSync(wrongNode, "#!/bin/sh\necho v22.0.0\n", { mode: 0o755 });
  policy.upstream.node = wrongNode;
  save();
  assert.equal(command("doctor").status, 1);
  policy.upstream.node = shim;
  save();
  const probeLog = join(base, "request-probes");
  const probeModule = join(base, "request-probes.cjs");
  writeFileSync(probeModule, `
const fs = require("node:fs");
const root = ${JSON.stringify(root)};
for (const name of ["lstatSync", "statSync", "realpathSync", "accessSync"]) {
  const original = fs[name];
  fs[name] = function(path, ...args) {
    if (typeof path === "string" && (path === root || path.startsWith(root + "/"))) {
      fs.appendFileSync(${JSON.stringify(probeLog)}, name + "\\n");
    }
    return original(path, ...args);
  };
  Object.assign(fs[name], original);
}
require("node:module").syncBuiltinESMExports();
`);
  const probes = () => readFileSync(probeLog, "utf8").trim().split("\n").length;
  async function session(callback, observeProbes = false) {
    const client = new Client({ name: "installed-check", version: "1" });
    try {
      const env = observeProbes ? { NODE_OPTIONS: `--require=${probeModule}` } : undefined;
      await client.connect(new StdioClientTransport({ command: cli, args: ["serve", "--config", filename], cwd, env }));
      assert.equal(client.getNegotiatedProtocolVersion(), "2025-11-25");
      assert.deepEqual((await client.listTools()).tools.map((t) => t.name), ["files.read"]);
      await assert.rejects(client.callTool({ name: "read_file", arguments: {} }));
      await callback(async (fileId, allowed) => {
        const response = await client.callTool({ name: "files.read", arguments: { fileId } });
        assert.equal(response.isError, !allowed);
        assert.deepEqual(response.content, [{ type: "text", text: allowed ? fileId + " fixture" : "RESOURCE_NOT_GRANTED" }]);
      }, client);
    } finally { await client.close(); }
  }
  policy.root = root;
  save();
  await session(async (read, client) => {
    await read("public", true);
    const checked = probes();
    assert.ok(checked > 0);
    await read("private", false);
    const count = calls().length;
    for (const args of [{ fileId: 42 }, { fileId: "public", extra: true }]) {
      const rejected = await client.callTool({ name: "files.read", arguments: args });
      assert.equal(rejected.isError, true);
      assert.deepEqual(rejected.content, [{ type: "text", text: "INVALID_ARGUMENTS" }]);
    }
    assert.equal(calls().length, count);
    assert.equal(probes(), checked);
    await read("public", true);
    assert.ok(probes() > checked);
  }, true);
  assert.deepEqual(calls().map((row) => row.file), ["file-1", "file-1"]);
  await verifyTransportBoundary();
  policy.root = "docs";
  save();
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
  console.log("Installed CLI passed (legacy MCP 2025-11-25): 0 invalid-policy spawns, 0 doctor calls, 2 granted primary forwards, 0 rejected protocol or argument probes and forwards, transport shutdown and child reap, restart and empty-grant checks passed.");

  async function verifyTransportBoundary() {
    const child = spawn(process.execPath, ["--require", probeModule, cli, "serve", "--config", filename],
      { cwd, stdio: ["pipe", "pipe", "pipe"] });
    const lines = createInterface({ input: child.stdout });
    const signal = AbortSignal.timeout(15000);
    const closed = once(child, "close", { signal });
    // Closing admission is allowed to interrupt the pipe write.
    const pipeErrors = [];
    child.stdin.on("error", (error) => pipeErrors.push(error.code));
    child.stderr.resume();
    let id = 0;
    async function request(method, params = {}) {
      const ready = once(lines, "line", { signal });
      const requestId = ++id;
      child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: requestId, method, params }) + "\n");
      const reply = JSON.parse((await ready)[0]);
      assert.equal(reply.id, requestId);
      return reply;
    }
    try {
      assert.deepEqual((await request("ping")).result, {});
      const checked = probes();
      const before = calls().length;
      const init = { clientInfo: { name: "transport-check", version: "1" }, capabilities: {} };
      assert.equal((await request("tools/list")).error.code, -32600);
      assert.equal((await request("server/discover")).error.code, -32601);
      assert.equal((await request("initialize", { ...init, protocolVersion: "2025-06-18" })).error.code, -32602);
      const initialized = (await request("initialize", { ...init, protocolVersion: "2025-11-25" })).result;
      assert.equal(initialized.serverInfo.name, "agentfirewall");
      assert.equal(initialized.protocolVersion, "2025-11-25");
      assert.deepEqual((await request("tools/list")).result.tools.map(({ name }) => name), ["files.read"]);
      assert.equal(probes(), checked);
      assert.equal(calls().length, before);
      child.stdin.write(Buffer.alloc(1024 * 1024 + 1, " "));
      assert.deepEqual(await closed, [1, null]);
      assert.equal(calls().length, before);
      assert.ok(pipeErrors.every((code) => code === "EPIPE"));
    } finally {
      if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
      await closed.catch(() => {});
      lines.close();
    }
  }
} finally { rmSync(base, { recursive: true, force: true }); }
