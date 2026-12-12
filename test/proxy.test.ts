import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { test, type TestContext } from "node:test";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { AuthorizationGateway } from "../src/core.ts";
import { mappedProxy } from "../src/proxy.ts";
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

for (const state of ["missing", "cursor", "pages", "slow-pages", "duplicate", "drift", "hang", "exit", "retry", "malformed", "error"]) {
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
      if (state === "slow-pages") assert.equal(f.events().filter((line) => line === "list").length, 3);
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

test("forwarding history evicts old records and counts only actual protected sends", async (t) => {
  const f = fixture(t);
  const proxy = await createProxy(f.config);
  const client = new Client({ name: "retention", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  try {
    await proxy.server.connect(a);
    await client.connect(b);
    for (let i = 0; i < 1026; i++) {
      const result = await client.callTool({ name: "labels.read", arguments: { label: "ready" } });
      assert.equal(result.isError, false);
    }
    assert.equal(proxy.evidence().length, 1024);
    assert.deepEqual(proxy.evidenceSummary(), { complete: false, total: 1026, attempts: 1026, responses: 1026, dropped: 2, oldest: 3, newest: 1026 });
    assert.equal(f.events().filter((line) => line.startsWith("call")).length, 1026);
  } finally {
    await client.close();
    await proxy.close();
  }
});

for (const state of ["hang", "hold-call"]) {
  test("closing during " + state + " drains admission and preserves wire evidence", async (t) => {
    const f = fixture(t);
    const proxy = await createProxy(f.config);
    const client = new Client({ name: "close-check", version: "1" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    try {
      await proxy.server.connect(a);
      await client.connect(b);
      f.mode(state);
      const call = () => client.callTool({ name: "labels.read", arguments: { label: "ready" } });
      const pending = Array.from({ length: 17 }, call);
      const busy = await call();
      assert.deepEqual(busy.content, [{ type: "text", text: "SESSION_BUSY" }]);
      const sent = state === "hold-call";
      const observed = () => sent ? f.events().includes("call lookup label-1") : f.events().filter((line) => line === "list").length === 2;
      for (let i = 0; i < 100 && !observed(); i++) await delay(10);
      assert.ok(observed());
      await Promise.all([proxy.close(), proxy.close()]);
      assert.ok((await Promise.all(pending)).every((result) => result.isError));
      assert.equal(f.events().filter((line) => line.startsWith("call")).length, Number(sent));
      assert.deepEqual(proxy.evidence(), [sent ? "attempted" : "blocked"]);
    } finally {
      await client.close();
      await proxy.close();
    }
  });
}

test("caller cancellation during discovery leaves the protected tool unsent", async (t) => {
  const f = fixture(t);
  const proxy = await createProxy(f.config);
  const client = new Client({ name: "cancel-check", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  try {
    await proxy.server.connect(a);
    await client.connect(b);
    f.mode("hang");
    const controller = new AbortController();
    const params = { name: "labels.read", arguments: { label: "ready" } };
    const pending = client.callTool(params, { signal: controller.signal });
    const reached = () => f.events().filter((event) => event === "list").length === 2;
    for (let i = 0; i < 100 && !reached(); i++) await delay(10);
    assert.ok(reached());
    controller.abort();
    await assert.rejects(pending);
    f.mode("ok");
    const result = await client.callTool(params);
    assert.equal(result.isError, false);
    assert.deepEqual(proxy.evidence(), ["blocked", "response"]);
    assert.equal(f.events().filter((line) => line.startsWith("call")).length, 1);
  } finally {
    await client.close();
    await proxy.close();
  }
});

test("expired waiters never send and subsequent requests can use the session", async (t) => {
  const f = fixture(t);
  const proxy = await createProxy(f.config);
  const client = new Client({ name: "expiry-check", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  try {
    await proxy.server.connect(a);
    await client.connect(b);
    f.mode("slow-call");
    const call = () => client.callTool({ name: "labels.read", arguments: { label: "ready" } });
    const results = await Promise.all(Array.from({ length: 17 }, call));
    const expired = results.filter((result) => result.isError);
    assert.ok(expired.length > 0 && expired.length < 17);
    for (const result of expired) {
      assert.deepEqual(result.content, [{ type: "text", text: "QUEUE_EXPIRED" }]);
    }
    assert.equal(f.events().filter((line) => line.startsWith("call")).length, 17 - expired.length);
    f.mode("stderr");
    assert.deepEqual((await call()).content, [{ type: "text", text: "Ready" }]);
  } finally {
    await client.close();
    await proxy.close();
  }
});

test("cancellation at the SDK tool request boundary records zero wire sends", async (t) => {
  const controller = new AbortController();
  const invoke = AuthorizationGateway.prototype.invoke;
  t.mock.method(AuthorizationGateway.prototype, "invoke", function (
    this: AuthorizationGateway, run: string, input: unknown, signal?: AbortSignal,
  ) {
    return invoke.call(this, run, input, signal ? AbortSignal.any([signal, controller.signal]) : controller.signal);
  });
  const f = fixture(t);
  const proxy = await createProxy(f.config);
  const client = new Client({ name: "send-boundary", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  try {
    await proxy.server.connect(a);
    await client.connect(b);
    const request = Client.prototype.request;
    t.mock.method(Client.prototype, "request", function (this: Client, ...args: Parameters<typeof request>) {
      const message = args[0];
      if (message.method === "tools/call" && message.params?.name === "lookup") controller.abort();
      return request.apply(this, args);
    });
    const result = await client.callTool({ name: "labels.read", arguments: { label: "ready" } });
    assert.ok(controller.signal.aborted);
    assert.equal(result.isError, true);
    assert.deepEqual(proxy.evidence(), ["blocked"]);
    assert.equal(f.events().filter((line) => line.startsWith("call")).length, 0);
  } finally {
    await client.close();
    await proxy.close();
  }
});

test("protected sends consume validation before entry and recover after wrapped resource failures", async (t) => {
  const f = fixture(t);
  let checks = 0;
  let duplicate: Promise<void> | undefined;
  const connect = Client.prototype.connect;
  t.mock.method(Client.prototype, "connect", function (this: Client, ...args: Parameters<typeof connect>) {
    const transport = args[0];
    if (transport instanceof StdioClientTransport) {
      const send = transport.send.bind(transport);
      transport.send = async (message) => {
        if ("method" in message && message.method === "tools/call" && !checks) {
          const first = send(message);
          // The validator already threw synchronously, but forward's finally has not run.
          duplicate = assert.rejects(send(message), /Unexpected tool send/);
          try { await first; } catch { throw new Error("Wrapped transport failure"); }
          assert.fail("Invalid resource sent");
        }
        await send(message);
      };
    }
    return connect.apply(this, args);
  });
  const proxy = await mappedProxy(f.config, {
    tool: "labels.read", field: "label", resolve: () => "label-1", arguments: id => ({ id }),
    checkResource() { if (++checks === 1) throw new Error("Unavailable"); },
    text: () => "Ready",
  });
  const client = new Client({ name: "single-use", version: "1" });
  try {
    const [a, b] = InMemoryTransport.createLinkedPair();
    await proxy.server.connect(a);
    await client.connect(b);
    const call = () => client.callTool({ name: "labels.read", arguments: { label: "ready" } });
    assert.deepEqual((await call()).content, [{ type: "text", text: "EXECUTION_FAILED" }]);
    assert.ok(duplicate);
    await duplicate;
    assert.equal(checks, 1);
    assert.equal(f.events().filter(line => line.startsWith("call")).length, 0);
    assert.equal((await call()).isError, false);
    assert.equal(checks, 2);
    assert.deepEqual(proxy.evidence(), ["blocked", "response"]);
    assert.equal(f.events().filter(line => line.startsWith("call")).length, 1);
  } finally { await client.close(); await proxy.close(); }
});

test("a root failure overrides concurrent cancellation, drains waiters and closes admission", async (t) => {
  const f = fixture(t);
  const controller = new AbortController();
  let admitted = 0;
  let ready!: () => void;
  const queued = new Promise<void>(resolve => { ready = resolve; });
  const invoke = AuthorizationGateway.prototype.invoke;
  t.mock.method(AuthorizationGateway.prototype, "invoke", function (
    this: AuthorizationGateway, run: string, input: unknown, signal?: AbortSignal,
  ) {
    if (++admitted === 3) ready();
    return invoke.call(this, run, input, admitted === 1 ? controller.signal : signal);
  });
  const request = Client.prototype.request;
  t.mock.method(Client.prototype, "request", async function (this: Client, ...args: Parameters<typeof request>) {
    const message = args[0];
    if (message.method === "tools/call" && message.params?.name === "lookup") {
      await queued;
      try { return await request.apply(this, args); } catch { throw new Error("Wrapped cancellation"); }
    }
    return request.apply(this, args);
  });
  let invalid = false;
  const proxy = await mappedProxy(f.config, {
    tool: "labels.read", field: "label", resolve: () => "label-1", arguments: id => ({ id }),
    checkRoot() {
      if (invalid) {
        controller.abort();
        throw new Error("Invalid root");
      }
    },
    text: () => "Ready",
  });
  const client = new Client({ name: "root-failure", version: "1" });
  try {
    const [a, b] = InMemoryTransport.createLinkedPair();
    await proxy.server.connect(a);
    await client.connect(b);
    invalid = true;
    const call = () => client.callTool({ name: "labels.read", arguments: { label: "ready" } });
    const results = await Promise.all([call(), call(), call()]);
    assert.ok(controller.signal.aborted);
    for (const result of results) assert.deepEqual(result.content, [{ type: "text", text: "EXECUTION_FAILED" }]);
    invalid = false;
    assert.deepEqual((await call()).content, [{ type: "text", text: "INTERNAL_ERROR" }]);
    assert.deepEqual(proxy.evidence(), ["blocked"]);
    assert.equal(f.events().filter(line => line.startsWith("call")).length, 0);
    await exited(Number(f.events()[0]!.split(" ")[1]));
    await Promise.all([proxy.close(), proxy.close()]);
  } finally { await client.close(); await proxy.close(); }
});
