import assert from "node:assert/strict";
import fs, { chmodSync, mkdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { join } from "node:path";
import { mock } from "node:test";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { AuthorizationGateway } from "../../src/core.ts";
import { entry, filesystemProxy } from "./mapping.ts";

export async function verifyRoots(parent: string, observer: string, bin: string) {
  assert.notEqual(process.getuid!(), 0, "Run permission checks as an unprivileged account");
  for (const scenario of ["recoverable", "root-link", "ancestor-link", "replaced", "removed",
    "root-access", "ancestor-access", "late-change", "cancel-and-change"]) {
    const base = join(parent, scenario);
    const ancestor = join(base, "ancestor");
    const root = join(ancestor, "docs");
    const file = join(root, "approved");
    const saved = join(base, "saved");
    const log = join(base, "events");
    mkdirSync(root, { recursive: true });
    writeFileSync(file, "original");
    writeFileSync(join(root, "restricted"), "restricted");
    const proxy = await filesystemProxy(root, { allowed: "approved", denied: "restricted" }, ["allowed"],
      process.execPath, [observer, log, bin, entry, root]);
    const client = new Client({ name: "root-check", version: "1" });
    const events = () => readFileSync(log, "utf8").trim().split("\n").map(line => JSON.parse(line));
    const discoveries = () => events().filter(e => "discovery" in e).length;
    const sends = () => events().filter(e => "call" in e).map(e => e.file);
    const identity = (path: string) => {
      const { dev, ino } = fs.lstatSync(path, { bigint: true });
      return [dev, ino];
    };
    let controller = new AbortController();
    const outcomes: string[] = [];
    const invoke = AuthorizationGateway.prototype.invoke;
    mock.method(AuthorizationGateway.prototype, "invoke", async function (
      this: AuthorizationGateway, run: string, input: unknown, signal?: AbortSignal,
    ) {
      const result = await invoke.call(this, run, input, signal ? AbortSignal.any([signal, controller.signal]) : controller.signal);
      outcomes.push(result.decision.reasonCode + "/" + result.execution);
      return result;
    });
    let restore = () => {};
    try {
      const [a, b] = InMemoryTransport.createLinkedPair();
      await proxy.server.connect(a);
      await client.connect(b);
      assert.equal(discoveries(), 1);
      const access = mock.method(fs, "accessSync");
      const stat = mock.method(fs, "statSync");
      const realpath = mock.method(fs, "realpathSync");
      const lstat = mock.method(fs, "lstatSync");
      const probes = () => [access, stat, realpath, lstat].reduce((sum, fn) => sum + fn.mock.callCount(), 0);
      syncBuiltinESMExports();
      async function check(fileId: string, expected: string, outcome: string, allowed: boolean, success = false) {
        const before = probes();
        const listed = discoveries();
        const count = sends().length;
        const result = await client.callTool({ name: "files.read", arguments: { fileId } });
        assert.equal(result.isError, !success, scenario);
        assert.deepEqual(result.content, [{ type: "text", text: expected }], scenario);
        assert.deepEqual(outcomes.splice(0), [outcome], scenario);
        assert.equal(probes() > before, allowed, scenario);
        assert.equal(discoveries() - listed, Number(allowed), scenario);
        assert.deepEqual(sends().slice(count), success ? ["file-1"] : [], scenario);
      }
      const read = (text: string) => check("allowed", text, "GRANT_MATCH/succeeded", true, true);
      const fail = () => check("allowed", "EXECUTION_FAILED", "GRANT_MATCH/failed", true);
      await read("original");
      if (scenario === "recoverable") {
        const oldParent = identity(ancestor);
        const oldRoot = identity(root);
        renameSync(ancestor, saved);
        mkdirSync(ancestor);
        renameSync(join(saved, "docs"), root);
        assert.notDeepEqual(identity(ancestor), oldParent);
        assert.deepEqual(identity(root), oldRoot);
        await read("original");
        renameSync(file, join(root, "previous"));
        symlinkSync("previous", file);
        await fail();
        rmSync(file);
        writeFileSync(file, "replacement");
        // Abort during final file validation without a root failure.
        const original = fs.lstatSync;
        const cancel = mock.method(fs, "lstatSync", function (...args: Parameters<typeof original>) {
          if (args[0] === file) controller.abort();
          return original(...args);
        });
        syncBuiltinESMExports();
        await fail();
        assert.ok(controller.signal.aborted);
        cancel.mock.restore();
        syncBuiltinESMExports();
        controller = new AbortController();
        await read("replacement");
        assert.deepEqual(proxy.evidence(), ["response", "response", "blocked", "blocked", "response"]);
      } else {
        const target = scenario.startsWith("ancestor") ? ancestor : root;
        const mutate = () => {
          if (scenario.endsWith("access")) {
            chmodSync(target, 0);
            restore = () => chmodSync(target, 0o700);
          } else {
            renameSync(target, saved);
            restore = () => {
              rmSync(target, { recursive: true, force: true });
              renameSync(saved, target);
            };
            if (scenario.endsWith("link")) symlinkSync(saved, target);
            if (scenario === "replaced") {
              mkdirSync(root);
              writeFileSync(file, "different");
              assert.notDeepEqual(identity(root), identity(saved));
            }
          }
        };
        if (scenario === "late-change") {
          const request = Client.prototype.request;
          mock.method(Client.prototype, "request", function (this: Client, ...args: Parameters<typeof request>) {
            const message = args[0];
            if (message.method === "tools/call" && message.params?.name === "read_text_file") mutate();
            return request.apply(this, args);
          });
        } else mutate();
        await check("denied", "RESOURCE_NOT_GRANTED", "RESOURCE_NOT_GRANTED/not_dispatched", false);
        await check("unknown", "RESOURCE_NOT_GRANTED", "RESOURCE_NOT_FOUND/not_dispatched", false);
        if (scenario === "cancel-and-change") {
          const original = fs.lstatSync;
          mock.method(fs, "lstatSync", function (...args: Parameters<typeof original>) {
            if (args[0] === root) controller.abort();
            return original(...args);
          });
          syncBuiltinESMExports();
        }
        await fail();
        assert.equal(controller.signal.aborted, scenario === "cancel-and-change");
        assert.deepEqual(proxy.evidence(), ["response", "blocked"]);
        assert.equal(proxy.evidenceSummary().attempts, 1);
        restore();
        restore = () => {};
        // A fresh request must not inherit the cancelled signal.
        mock.restoreAll();
        syncBuiltinESMExports();
        const after = await client.callTool({ name: "files.read", arguments: { fileId: "allowed" } });
        assert.deepEqual(after.content, [{ type: "text", text: "INTERNAL_ERROR" }]);
        assert.equal(after.isError, true);
        assert.equal(discoveries(), 3);
        assert.deepEqual(sends(), ["file-1"]);
        assert.throws(() => process.kill(events()[0].pid, 0), { code: "ESRCH" });
      }
    } finally {
      mock.restoreAll();
      syncBuiltinESMExports();
      restore();
      await client.close();
      await proxy.close();
    }
    console.log(scenario, "discoveries", discoveries(), "protected reads", sends().length);
    if (scenario === "replaced") {
      renameSync(root, saved);
      mkdirSync(root);
      writeFileSync(file, "new root");
      assert.notDeepEqual(identity(root), identity(saved));
      const fresh = await filesystemProxy(root, { allowed: "approved" }, ["allowed"], process.execPath,
        [observer, log, bin, entry, root]);
      const next = new Client({ name: "reconnect", version: "1" });
      try {
        const [a, b] = InMemoryTransport.createLinkedPair();
        await fresh.server.connect(a);
        await next.connect(b);
        const response = await next.callTool({ name: "files.read", arguments: { fileId: "allowed" } });
        assert.deepEqual(response.content, [{ type: "text", text: "new root" }]);
        assert.deepEqual(sends(), ["file-1", "file-1"]);
        assert.equal(discoveries(), 5);
      } finally { await next.close(); await fresh.close(); }
    }
  }
}
