import assert from "node:assert/strict";
import { test } from "node:test";
import { Client, InMemoryTransport, SUPPORTED_PROTOCOL_VERSIONS } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { createSession } from "../examples/mcp-session.ts";
import { createLabelGateway } from "../examples/label-tool.ts";

test("stdio discovers the shared label tool and enforces the grant per call", { timeout: 15000 }, async () => {
  const transport = new StdioClientTransport({ command: process.execPath, args: ["examples/mcp-server.ts"] });
  const client = new Client({ name: "verification", version: "1" });
  try {
    await client.connect(transport);
    assert.ok(SUPPORTED_PROTOCOL_VERSIONS.some((version) => version === client.getNegotiatedProtocolVersion()));
    const tools = await client.listTools();
    assert.equal(tools.tools[0]?.inputSchema.additionalProperties, false);
    for (const [args, expected] of [
      [{ label: "ready" }, "Ready"], [{ label: "label-2" }, "RESOURCE_NOT_GRANTED"],
      [{ label: "ready" }, "Ready"], [{ label: "missing" }, "RESOURCE_NOT_GRANTED"],
      [{ label: "ready", grant: [] }, "INVALID_ARGUMENTS"], [{ label: "ready", runId: "other" }, "INVALID_ARGUMENTS"],
      [{}, "INVALID_ARGUMENTS"], [{ label: 3 }, "INVALID_ARGUMENTS"],
    ] as const) {
      const result = await client.callTool({ name: "labels.read", arguments: args });
      assert.deepEqual(result.content, [{ type: "text", text: expected }]);
      assert.equal(result.isError, expected !== "Ready");
    }
    // Send a malformed envelope directly to the transport, bypassing client validation.
    const malformed = new Promise<void>((resolve, reject) => {
      const forward = transport.onmessage;
      transport.onmessage = (message) => {
        if ("id" in message && message.id === 9001) {
          if ("error" in message) resolve();
          else reject(new Error("Expected protocol error"));
        } else forward?.(message);
      };
    });
    await transport.send({ jsonrpc: "2.0", id: 9001, method: "tools/call", params: { name: "labels.read", arguments: [] } });
    await malformed;
    const missing = await client.callTool({ name: "labels.read" });
    assert.deepEqual(missing.content, [{ type: "text", text: "INVALID_ARGUMENTS" }]);
    await assert.rejects(client.callTool({ name: "unknown", arguments: {} }));
  } finally {
    await client.close();
    assert.equal(transport.pid, null);
  }
});

test("sessions route through the gateway and release their own runs on close", async (t) => {
  const entries: string[] = [];
  let fail = false;
  const gateway = createLabelGateway((id) => {
    entries.push(id);
    if (fail) throw new Error("private adapter details");
    return "Ready";
  });
  const invoke = t.mock.method(gateway, "invoke");
  const release = t.mock.method(gateway, "release");
  async function connect() {
    const { server } = createSession(gateway);
    const [a, b] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "test", version: "1" });
    await server.connect(a);
    await client.connect(b);
    t.after(() => client.close());
    return client;
  }
  const first = await connect();
  const second = await connect();
  for (const label of ["ready", "label-2", "ready"]) {
    await first.callTool({ name: "labels.read", arguments: { label } });
  }
  assert.equal(invoke.mock.callCount(), 3);
  assert.deepEqual(entries, ["label-1", "label-1"]);
  await first.callTool({ name: "labels.read", arguments: { label: "ready", grant: [] } });
  assert.equal(entries.length, 2);
  const firstRun = invoke.mock.calls[0]!.arguments[0];
  await first.close();
  assert.deepEqual(release.mock.calls[0]?.arguments, [firstRun]);
  const stale = await gateway.invoke(firstRun, { tool: "labels.read", args: { label: "ready" } });
  assert.equal(stale.execution, "not_dispatched");
  assert.equal(entries.length, 2);
  const call = () => second.callTool({ name: "labels.read", arguments: { label: "ready" } });
  assert.equal((await call()).isError, false);
  assert.notEqual(invoke.mock.calls.at(-1)?.arguments[0], firstRun);
  fail = true;
  assert.deepEqual((await call()).content, [{ type: "text", text: "EXECUTION_FAILED" }]);
});

test("a saturated session rejects before authorization and recovers its permits", async (t) => {
  const gateway = createLabelGateway();
  const original = gateway.invoke.bind(gateway);
  let entered = 0;
  let saturated!: () => void;
  let resume!: () => void;
  const ready = new Promise<void>((resolve) => { saturated = resolve; });
  const wait = new Promise<void>((resolve) => { resume = resolve; });
  t.mock.method(gateway, "invoke", async (...args: Parameters<typeof original>) => {
    if (++entered === 17) saturated();
    await wait;
    return original(...args);
  });
  const client = new Client({ name: "capacity-check", version: "1" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await createSession(gateway).server.connect(a);
  await client.connect(b);
  const call = (label: string) => client.callTool({ name: "labels.read", arguments: { label } });
  try {
    const pending = Array.from({ length: 17 }, () => call("unknown"));
    await ready;
    assert.deepEqual((await call("ready")).content, [{ type: "text", text: "SESSION_BUSY" }]);
    assert.equal(entered, 17);
    resume();
    assert.ok((await Promise.all(pending)).every((result) => result.isError));
    assert.equal((await call("ready")).isError, false);
  } finally {
    resume();
    await client.close();
  }
});

test("stdio read limits accept split frames and close on excess buffered input", async () => {
  const { PassThrough } = await import("node:stream");
  const { StdioServerTransport } = await import("@modelcontextprotocol/server/stdio");
  const input = new PassThrough();
  const output = new PassThrough();
  const transport = new StdioServerTransport(input, output, { maxBufferSize: 256 });
  const messages: unknown[] = [];
  const errors: Error[] = [];
  const closed = new Promise<void>((resolve) => { transport.onclose = resolve; });
  transport.onmessage = (message) => messages.push(message);
  transport.onerror = (error) => errors.push(error);
  await transport.start();
  try {
    const frame = '{"jsonrpc":"2.0","method":"notifications/initialized"}\n';
    input.write(frame.slice(0, 10));
    assert.equal(messages.length, 0);
    input.write(frame.slice(10) + frame);
    assert.equal(messages.length, 2);
    input.write(" ".repeat(256));
    input.write(" ");
    await closed;
    assert.ok(errors.length > 0);
    assert.equal(messages.length, 2);
  } finally {
    await transport.close();
    input.destroy();
    output.destroy();
  }
});
