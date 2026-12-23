import assert from "node:assert/strict";
import { PassThrough, Writable } from "node:stream";
import { test } from "node:test";
import { deserializeMessage, Server, serializeMessage } from "@modelcontextprotocol/server";
import type { JSONRPCMessage } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { BoundedStdioTransport } from "../src/stdio.ts";

const oneMiB = 1024 * 1024;
const initialize = (id: number) => ({ jsonrpc: "2.0", id, method: "initialize", params: {
  protocolVersion: "2025-11-25", clientInfo: { name: "test", version: "1" }, capabilities: {},
} } as const);
const ping = (id: number) => ({ jsonrpc: "2.0", id, method: "ping" } as const);
const response = (id: number) => ({ jsonrpc: "2.0", id, result: {} } as const);
const notification = (text: string) => ({ jsonrpc: "2.0", method: "notifications/message", params: { text } } as const);
const decode = (frame: Buffer) => ({ message: deserializeMessage(frame.toString()) });

function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => { resolve = done; });
  return { promise, resolve };
}

function controlledTransport() {
  const input = new PassThrough();
  const writes: { message: JSONRPCMessage; finish: (error?: Error | null) => void }[] = [];
  const output = new Writable({
    highWaterMark: 1,
    write(chunk, _encoding, finish) { writes.push({ message: deserializeMessage(chunk.toString()), finish }); },
  });
  const shutdowns: boolean[] = [];
  const transport = new BoundedStdioTransport(input, output, (failed) => { shutdowns.push(failed); }, decode);
  const requests: JSONRPCMessage[] = [];
  const errors: string[] = [];
  transport.onerror = (error) => errors.push(error.message);
  transport.onmessage = (message) => requests.push(message);
  const read = (message: JSONRPCMessage) => input.write(serializeMessage(message));
  async function initializeLegacy() {
    read(initialize(0));
    assert.deepEqual(requests.splice(0), [initialize(0)]);
    const sent = transport.send({ ...response(0), result: { protocolVersion: "2025-11-25" } });
    writes.shift()!.finish();
    await sent;
  }
  return { input, output, transport, requests, writes, shutdowns, errors, read, initializeLegacy };
}

test("stdio frames split UTF-8 input and counts queued frames in the input byte budget", async () => {
  const f = controlledTransport();
  await f.transport.start();
  await f.initializeLegacy();
  const twoFrames = Buffer.from(serializeMessage(notification("🦊")) + serializeMessage(ping(1)));
  const split = twoFrames.indexOf(Buffer.from("🦊")) + 1;
  f.input.write(twoFrames.subarray(0, split));
  assert.deepEqual(f.requests, []);
  f.input.write(twoFrames.subarray(split));
  assert.deepEqual(f.requests, [notification("🦊"), ping(1)]);
  f.read(response(8));
  assert.deepEqual(f.requests, [notification("🦊"), ping(1)]);
  const overhead = Buffer.byteLength(serializeMessage(notification("")));
  f.read(notification("a".repeat(oneMiB - overhead - twoFrames.length)));
  assert.equal(f.requests.length, 3);
  f.read(ping(2));
  assert.equal(f.requests.length, 3);
  await f.transport.close();
  assert.deepEqual(f.shutdowns, [true]);
  assert.deepEqual(f.errors, ["MCP transport error"]);
});

test("request slots stay reserved until their output write completes", async () => {
  const f = controlledTransport();
  await f.transport.start();
  await f.initializeLegacy();
  for (let id = 0; id < 32; id++) f.read(ping(id));
  assert.equal(f.requests.length, 32);
  const first = f.transport.send(response(0));
  assert.deepEqual(f.writes.map(({ message }) => message), [response(0)]);
  f.writes[0]!.finish();
  await first;
  f.read(ping(32));
  assert.equal(f.requests.length, 33);
  const pending = assert.rejects(f.transport.send(response(1)), /transport closed/);
  f.read(ping(33));
  await pending;
  await f.transport.close();
  assert.equal(f.requests.length, 33);
  assert.deepEqual(f.shutdowns, [true]);
});

test("stdio discards messages without a consumer and permits subsequent legacy initialization", async () => {
  const f = controlledTransport();
  await f.transport.start();
  f.read(notification("before initialization"));
  f.read(response(23));
  assert.deepEqual(f.requests, []);
  assert.deepEqual(f.writes, []);
  await f.initializeLegacy();
  f.read(response(24));
  f.read(ping(25));
  assert.deepEqual(f.requests, [ping(25)]);
  await f.transport.close();
  assert.deepEqual(f.shutdowns, [false]);
});

test("stdio output preserves order with one write under backpressure", async () => {
  const f = controlledTransport();
  await f.transport.start();
  const first = f.transport.send(response(1));
  const second = f.transport.send(response(2));
  assert.equal(f.output.writableNeedDrain, true);
  assert.deepEqual(f.writes.map(({ message }) => message), [response(1)]);
  f.writes[0]!.finish();
  await first;
  assert.deepEqual(f.writes.map(({ message }) => message), [response(1), response(2)]);
  f.writes[1]!.finish();
  await second;
  await f.transport.close();
  assert.deepEqual(f.shutdowns, [false]);
});

test("stdio closes when response production exceeds either output budget", async () => {
  for (const byBytes of [false, true]) {
    const f = controlledTransport();
    await f.transport.start();
    const item = notification(byBytes ? "é".repeat(256 * 1024) : "ready");
    const allowed = byBytes ? 1 : 32;
    const pending = Array.from({ length: allowed }, () => assert.rejects(f.transport.send(item), /transport closed/));
    assert.equal(f.writes.length, 1);
    await assert.rejects(f.transport.send(item), /transport closed/);
    await Promise.all(pending);
    await f.transport.close();
    assert.equal(f.writes.length, 1);
    assert.deepEqual(f.shutdowns, [true]);
  }
});

test("stdio closes at five seconds without a write completion", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const f = controlledTransport();
  await f.transport.start();
  const first = f.transport.send(response(1));
  const pending = assert.rejects(f.transport.send(response(2)), /transport closed/);
  t.mock.timers.tick(4999);
  assert.deepEqual(f.shutdowns, []);
  f.writes[0]!.finish();
  await first;
  t.mock.timers.tick(4999);
  assert.deepEqual(f.shutdowns, []);
  t.mock.timers.tick(1);
  await pending;
  await f.transport.close();
  f.read(ping(2));
  assert.deepEqual(f.requests, []);
  assert.deepEqual(f.shutdowns, [true]);
  assert.equal(f.output.destroyed, true);
});

test("an output error closes once and rejects queued writes", async () => {
  const f = controlledTransport();
  await f.transport.start();
  const pending = [1, 2].map((id) => assert.rejects(f.transport.send(response(id)), /transport closed/));
  f.writes[0]!.finish(new Error("private stream failure"));
  await Promise.all(pending);
  await f.transport.close();
  assert.equal(f.writes.length, 1);
  assert.deepEqual(f.shutdowns, [true]);
  assert.deepEqual(f.errors, ["MCP transport error"]);
});

test("downstream EOF stops admission and shuts down once", async () => {
  const f = controlledTransport();
  await f.transport.start();
  const ended = new Promise<void>((resolve) => f.input.once("end", resolve));
  f.input.end();
  await ended;
  await Promise.all([f.transport.close(), f.transport.close()]);
  await assert.rejects(f.transport.send(response(1)), /transport closed/);
  assert.deepEqual(f.shutdowns, [false]);
});

test("SDK channel delivery preserves cancellation and allows a later request", { timeout: 5000 }, async () => {
  const input = new PassThrough();
  const output = new PassThrough();
  const transport = new BoundedStdioTransport(input, output, () => {}, decode);
  const server = transport.observeDelivery(new Server({ name: "test", version: "1" }, { capabilities: {} }));
  const received = gate();
  const cancelled = gate();
  const unwind = gate();
  const trailing = gate();
  let running = 0;
  server.setRequestHandler("ping", (_, { mcpReq }) => {
    if (mcpReq.id === 33) trailing.resolve();
    if (++running === 32) received.resolve();
    return new Promise((resolve) => {
      mcpReq.signal.addEventListener("abort", async () => {
        if (mcpReq.id === 1) {
          cancelled.resolve();
          await unwind.promise;
        }
        running--;
        resolve({});
      }, { once: true });
    });
  });
  const initialized = new Promise<void>((resolve, reject) => {
    output.once("data", (chunk) => {
      const message = deserializeMessage(chunk.toString());
      if ("result" in message) resolve();
      else reject(new Error("Initialization failed"));
    });
  });
  const handle = serveStdio(() => server, { transport });
  try {
    input.write(serializeMessage(initialize(0)));
    await initialized;
    await new Promise<void>((resolve) => setImmediate(resolve));
    for (let id = 1; id <= 32; id++) input.write(serializeMessage(ping(id)));
    await received.promise;
    input.write(serializeMessage({ jsonrpc: "2.0", method: "notifications/cancelled", params: { requestId: 1 } }));
    await cancelled.promise;
    assert.equal(running, 32);
    unwind.resolve();
    await new Promise<void>((resolve) => setImmediate(resolve));
    input.write(serializeMessage(ping(33)));
    await trailing.promise;
    assert.equal(running, 32);
  } finally {
    unwind.resolve();
    await transport.close();
    await handle.close();
    input.destroy();
    output.destroy();
  }
  assert.equal(running, 0);
});
