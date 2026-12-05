import assert from "node:assert/strict";
import { setImmediate, setTimeout as delay } from "node:timers/promises";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { createProxy } from "../examples/proxy-session.ts";
import { AuthorizationGateway } from "../src/core.ts";

// Measure settled host heap with full retention windows in both samples.
const gateway = new AuthorizationGateway([]);
const run = gateway.createRun({});
async function sample() {
  for (let pass = 0; pass < 3; pass++) {
    await setImmediate();
    global.gc();
  }
  return process.memoryUsage().heapUsed;
}

async function exercise(count) {
  for (let i = 0; i < count; i++) await gateway.invoke(run, {});
}

await exercise(20000);
const warm = await sample();
await exercise(100000);
const growth = await sample() - warm;
const summary = gateway.journalSummary(run);
assert.equal(summary.total, 240000);
assert.equal(summary.dropped, summary.total - 2048);
assert.equal(gateway.journal(run).length, 2048);
assert.ok(growth < 4 * 1024 * 1024, "Retained heap grew by more than 4 MiB");
console.log("Journal retention check passed; settled heap change in bytes:", growth);

const proxy = await createProxy();
const client = new Client({ name: "retention", version: "1" });
try {
  const [serverSide, clientSide] = InMemoryTransport.createLinkedPair();
  await proxy.server.connect(serverSide);
  await client.connect(clientSide);
  async function forward(count) {
    for (let i = 0; i < count; i++) {
      const result = await client.callTool({ name: "labels.read", arguments: { label: "ready" } });
      assert.equal(result.isError, false);
    }
  }
  await forward(1100);
  // Let the longest invocation timers expire before comparing settled heap.
  await delay(10100);
  const baseline = await sample();
  await forward(2200);
  await delay(10100);
  const change = await sample() - baseline;
  assert.equal(proxy.evidence().length, 1024);
  assert.equal(proxy.evidenceSummary().attempts, 3300);
  assert.equal(proxy.evidenceSummary().dropped, 2276);
  assert.ok(change < 8 * 1024 * 1024, "Settled proxy heap grew by more than 8 MiB");
  console.log("Proxy retention check passed; settled heap change in bytes:", change);
} finally {
  await client.close();
  await proxy.close();
}
