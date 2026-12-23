import { verifyRoots } from "./roots.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs, { existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { mock } from "node:test";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { entry, filesystemProxy, readText } from "./mapping.ts";
import fixture from "./package.json" with { type: "json" };

const bin = process.env.NODE24_BIN;
if (!bin || !isAbsolute(bin) || !existsSync(bin)) throw new Error("Set NODE24_BIN to an absolute Node 24 executable");
const version = execFileSync(bin, ["--version"], { encoding: "utf8" }).trim();
if (!version.startsWith("v24.")) throw new Error("NODE24_BIN must identify Node 24");
if (!existsSync(entry)) throw new Error("Run npm ci --prefix checks/filesystem with Node 24");
const installed = JSON.parse(readFileSync(join(dirname(entry), "../package.json"), "utf8"));
assert.equal(installed.version, fixture.dependencies["@modelcontextprotocol/server-filesystem"]);
if (process.platform !== "linux") throw new Error("This check requires Linux");
const parent = mkdtempSync(join(tmpdir(), "af-files-"));
const root = join(parent, "fixture");
const approved = join(root, "approved");
const restricted = join(root, "restricted");
const log = join(parent, "counts");
const observer = fileURLToPath(new URL("./observer.mjs", import.meta.url));
const events = () => readFileSync(log, "utf8").trim().split("\n").map((line) => JSON.parse(line));
const textResult = (text: string) => ({ content: [{ type: "text", text }], structuredContent: { content: text } });
try {
  mkdirSync(root);
  writeFileSync(approved, "public fixture");
  writeFileSync(restricted, "restricted fixture");
  const direct = new Client({ name: "control", version: "1" });
  try {
    await direct.connect(new StdioClientTransport({ command: bin, args: [entry, "--read-only", "--confine-roots", root], stderr: "ignore" }));
    for (const [path, text] of [[approved, "public fixture"], [restricted, "restricted fixture"]] as const) {
      assert.ok(readText(await direct.callTool({ name: "read_text_file", arguments: { path } })) === text);
    }
  } finally { await direct.close(); }

  const sibling = root + "-other";
  mkdirSync(sibling);
  writeFileSync(join(sibling, "other"), "");
  mkdirSync(join(root, "dir"));
  writeFileSync(join(root, "dir", "child"), "");
  symlinkSync("approved", join(root, "link"));
  symlinkSync("missing", join(root, "broken"));
  symlinkSync("dir", join(root, "parent-link"));
  execFileSync("mkfifo", [join(root, "pipe")]);
  const files = { "file-1": "approved", "file-2": "restricted", sibling: join(sibling, "other"), link: "link",
    parent: "parent-link/child", broken: "broken", hard: "hard", missing: "absent", directory: "dir", fifo: "pipe" };
  writeFileSync(join(root, "target"), "");
  linkSync(join(root, "target"), join(root, "hard"));
  const proxy = await filesystemProxy(root, files, Object.keys(files).filter((id) => id !== "file-2"),
    process.execPath, [observer, log, bin, entry, root]);
  const client = new Client({ name: "verification", version: "1" }, { capabilities: { roots: { listChanged: true } } });
  client.setRequestHandler("roots/list", () => ({ roots: [{ uri: "file://" + sibling }] }));
  try {
    const [a, b] = InMemoryTransport.createLinkedPair();
    await proxy.server.connect(a);
    await client.connect(b);
    assert.deepEqual((await client.listTools()).tools.map((tool) => tool.name), ["files.read"]);
    const call = (fileId: string, extra = {}) => client.callTool({ name: "files.read", arguments: { fileId, ...extra } });
    let longestReadMs = 0;
    const success = async (text: string) => {
      const started = performance.now();
      const result = await call("file-1");
      longestReadMs = Math.max(longestReadMs, performance.now() - started);
      assert.ok(!result.isError && result.content.length === 1 && result.content[0]?.type === "text" && result.content[0].text === text);
    };
    await success("public fixture");
    const metadata = mock.method(fs, "lstatSync");
    syncBuiltinESMExports();
    try {
      const denial = await call("file-2");
      assert.deepEqual(denial.content, [{ type: "text", text: "RESOURCE_NOT_GRANTED" }]);
      assert.equal(metadata.mock.callCount(), 0);
    } finally {
      metadata.mock.restore();
      syncBuiltinESMExports();
    }
    for (const id of ["unknown", "../approved", ...Object.keys(files).slice(2)]) {
      assert.equal((await call(id)).isError, true);
    }
    for (const extra of [{ path: restricted }, { grant: ["file-2"] }, { runId: "other" }]) assert.equal((await call("file-1", extra)).isError, true);
    await assert.rejects(client.callTool({ name: "read_file", arguments: { path: restricted } }));
    await assert.rejects(client.readResource({ uri: "file://" + restricted }));
    await client.notification({ method: "notifications/roots/list_changed" });
    await success("public fixture");
    const measured = events();
    const calls = measured.filter((event) => "call" in event);
    assert.deepEqual(calls.map((event) => event.file), ["file-1", "file-1"]);
    assert.deepEqual(measured.filter((event) => "response" in event).map((event) => event.response), calls.map((event) => event.call));
    assert.ok(!measured.some((event) => event.unexpectedResource));

    const boundedText = ["", "é".repeat(2048), "\u{1F642}".repeat(1024)];
    for (const text of boundedText) {
      writeFileSync(join(root, "new"), text);
      renameSync(join(root, "new"), approved);
      await success(text);
    }
    console.log("Largest fixture frame in bytes:", Math.max(...events().map((event) => event.frameBytes ?? 0)),
      "longest successful read in ms:", Math.ceil(longestReadMs));
    writeFileSync(approved, "é".repeat(2048) + "x");
    assert.equal((await call("file-1")).isError, true);
    rmSync(approved);
    assert.equal((await call("file-1")).isError, true);
    assert.equal(events().filter((event) => "call" in event).length, calls.length + boundedText.length);
  } finally { await client.close(); await proxy.close(); }
  const pid = events()[0].pid;
  let exited = false;
  for (let i = 0; i < 100 && !exited; i++) {
    try { process.kill(pid, 0); } catch (error) { if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw error; exited = true; }
    if (!exited) await delay(50);
  }
  assert.ok(exited);
  assert.equal(readText(textResult("\uFFFD")), "\uFFFD");
  for (const invalid of [textResult("x".repeat(4097)), textResult(String.fromCharCode(0xD800)),
    textResult(String.fromCharCode(0xDC00)), { ...textResult("a"), structuredContent: { content: "b" } },
    { content: [] }, { ...textResult("a"), isError: true }, { ...textResult("a"), content: [{ type: "image" }] }]) {
    assert.throws(() => readText(invalid));
  }
  await verifyDecodedResults(bin);
  await verifyRoots(parent, observer, bin);
  console.log(`Linux, host ${process.version}, upstream Node ${version}, filesystem ${installed.version}: two direct reads; two mediated forwards, both file-1; zero denied forwards.`);
} finally { rmSync(parent, { recursive: true, force: true }); }

async function verifyDecodedResults(node: string) {
  const fixtureText = "recovery fixture";
  writeFileSync(approved, fixtureText);
  for (const [scenario, replacement] of [["ill-formed", String.fromCharCode(0xD800)],
    ["oversized", "\u{1F642}".repeat(1024) + "x"], ["reconnected", undefined]] as const) {
    const observed = join(parent, scenario + "-results");
    const proxy = await filesystemProxy(root, { public: "approved" }, ["public"], process.execPath,
      [observer, observed, node, entry, root]);
    const client = new Client({ name: "result-verification", version: "1" });
    const request = Client.prototype.request;
    const injected = replacement === undefined ? undefined : mock.method(Client.prototype, "request",
      async function (this: Client, ...args: Parameters<typeof request>) {
        // Substitute only the decoded result, after the observer sees the real response.
        const result = await request.apply(this, args);
        const message = args[0];
        return message.method === "tools/call" && message.params?.name === "read_text_file" ? textResult(replacement) : result;
      });
    try {
      const [serverSide, clientSide] = InMemoryTransport.createLinkedPair();
      await proxy.server.connect(serverSide);
      await client.connect(clientSide);
      const call = () => client.callTool({ name: "files.read", arguments: { fileId: "public" } });
      const result = await call();
      assert.equal(result.isError, injected !== undefined, scenario);
      assert.deepEqual(result.content, [{ type: "text", text: injected ? "EXECUTION_FAILED" : fixtureText }], scenario);
      if (injected) {
        const closed = await call();
        assert.equal(closed.isError, true, scenario);
        assert.deepEqual(closed.content, [{ type: "text", text: "INTERNAL_ERROR" }], scenario);
      }
    } finally {
      injected?.mock.restore();
      await client.close();
      await proxy.close();
    }
    const measured = readFileSync(observed, "utf8").trim().split("\n").map((line) => JSON.parse(line));
    const sent = measured.filter((event) => "call" in event);
    assert.deepEqual(sent.map((event) => event.file), ["file-1"], scenario);
    assert.deepEqual(measured.filter((event) => "response" in event).map((event) => event.response),
      sent.map((event) => event.call), scenario);
  }
  console.log("Decoded results: invalid Unicode and oversized text rejected, one observed send apiece, fresh-session recovery passed.");
}
