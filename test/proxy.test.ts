import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { test, type TestContext } from "node:test";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { createProxy, proxyConfig } from "../examples/proxy-session.ts";

function fixture(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "agentfirewall-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const mode = (value: string) => writeFileSync(join(dir, "mode"), value);
  mode("ok");
  const events = () => readFileSync(join(dir, "events"), "utf8").trim().split("\n");
  const config = structuredClone(proxyConfig);
  config.args = ["checks/proxy/upstream.ts", dir];
  return { dir, mode, events, config };
}

async function exited(pid: number) {
  for (let i = 0; i < 100; i++) {
    try { process.kill(pid, 0); } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ESRCH") return;
      throw error;
    }
    await delay(50);
  }
  assert.fail("Child still running");
}

test("stdio proxy independently records three discoveries and two canonical calls", async (t) => {
  const f = fixture(t);
  const client = new Client({ name: "probe", version: "1" });
  const transport = new StdioClientTransport({ command: process.execPath, args: ["checks/proxy/server.ts", f.dir] });
  try {
    await client.connect(transport);
    assert.deepEqual((await client.listTools()).tools.map((tool) => tool.name), ["labels.read"]);
    for (const [args, expected] of [
      [{ label: "ready" }, "Ready"], [{ label: "label-2" }, "RESOURCE_NOT_GRANTED"],
      [{ label: "ready", grant: [] }, "INVALID_ARGUMENTS"], [{ label: "ready", id: "label-2" }, "INVALID_ARGUMENTS"],
      [{ label: "ready" }, "Ready"],
    ] as const) {
      const result = await client.callTool({ name: "labels.read", arguments: args });
      assert.deepEqual(result.content, [{ type: "text", text: expected }]);
    }
    await assert.rejects(client.callTool({ name: "unused", arguments: {} }));
    assert.deepEqual(f.events().slice(1), ["list", "list", "call lookup label-1", "list", "call lookup label-1"]);
  } finally {
    await client.close();
  }
  await exited(Number(f.events()[0]!.split(" ")[1]));
});

for (const state of ["missing", "duplicate", "drift", "hang", "exit", "retry", "malformed", "error"]) {
  test("proxy invalidates the session on " + state, async (t) => {
    const f = fixture(t);
    const pending = createProxy(f.config);
    f.config.args.length = 0;
    f.config.name = "unused";
    f.config.aliases.ready = "label-2";
    f.config.grant["labels.read"].length = 0;
    f.config.inputSchema.required.length = 0;
    const proxy = await pending;
    const client = new Client({ name: "probe", version: "1" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    try {
      await proxy.server.connect(a);
      await client.connect(b);
      f.mode(state);
      const call = () => client.callTool({ name: "labels.read", arguments: { label: "ready" } });
      assert.deepEqual((await call()).content, [{ type: "text", text: "EXECUTION_FAILED" }]);
      f.mode("ok");
      assert.equal((await call()).isError, true);
      const sent = ["exit", "retry", "malformed", "error"].includes(state);
      assert.equal(f.events().filter((line) => line.startsWith("call")).length, Number(sent));
      assert.deepEqual(proxy.evidence(), [sent ? ["exit", "retry"].includes(state) ? "attempted" : "response" : "blocked"]);
    } finally {
      await client.close();
      await proxy.close();
    }
    await exited(Number(f.events()[0]!.split(" ")[1]));
  });
}

test("incompatible startup contract shuts down the upstream", async (t) => {
  const f = fixture(t);
  f.mode("missing");
  await assert.rejects(createProxy(f.config), /initialization failed/);
  await exited(Number(f.events()[0]!.split(" ")[1]));
});

test("closing one real proxy session leaves the other upstream usable", async () => {
  const clients = [new Client({ name: "first", version: "1" }), new Client({ name: "second", version: "1" })];
  try {
    for (const client of clients) {
      await client.connect(new StdioClientTransport({ command: process.execPath, args: ["examples/proxy.ts"] }));
    }
    await clients[0]!.close();
    const result = await clients[1]!.callTool({ name: "labels.read", arguments: { label: "ready" } });
    assert.deepEqual(result.content, [{ type: "text", text: "Ready" }]);
  } finally {
    await Promise.all(clients.map((client) => client.close()));
  }
});
