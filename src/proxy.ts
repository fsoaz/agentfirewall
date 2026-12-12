import { hasExactKeys } from "./contracts.ts";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { setTimeout as delay } from "node:timers/promises";
import { isDeepStrictEqual } from "node:util";
import { AdmissionError, AuthorizationGateway, defineTool } from "./core.ts";
import { toolSession } from "./session.ts";

type Forwarding = "blocked" | "attempted" | "response";
const timeout = 5000;

interface Mapping {
  tool: string;
  field: string;
  resolve(selector: string): string | undefined;
  arguments(id: string): Record<string, string>;
  // Explicit undefined keeps asynchronous validators out of the send boundary.
  checkRoot?(): undefined;
  checkResource?(id: string): undefined;
  text(result: unknown): string;
}

export async function mappedProxy(configuration: {
  command: string; args: string[]; name: string; inputSchema: unknown; outputSchema: unknown;
  grant: Readonly<Record<string, readonly string[]>>;
}, definition: Mapping) {
  const config = structuredClone(configuration);
  const mapping = { ...definition };
  const client = new Client({ name: "agentfirewall-proxy", version: "0.4.0" });
  const transport = new StdioClientTransport({ command: config.command, args: config.args, stderr: "ignore",
    env: { PATH: "/usr/bin:/bin", HOME: "/", SHELL: "/bin/sh", TERM: "dumb", USER: "", LOGNAME: "" },
    maxBufferSize: 1024 * 1024 });
  const evidence: { state: Forwarding }[] = [];
  let total = 0;
  let attempts = 0;
  let responses = 0;
  let beforeToolSend: (() => void) | undefined;
  const send = transport.send.bind(transport);
  transport.send = async (message) => {
    if ("method" in message && message.method === "tools/call") {
      const consume = beforeToolSend;
      beforeToolSend = undefined;
      if (!consume) throw new Error("Unexpected tool send");
      consume();
    }
    await send(message);
  };
  const shutdown = new AbortController();
  let active = true;
  let closing: Promise<void> | undefined;
  let release = () => {};
  function close() {
    if (active) {
      active = false;
      release();
      shutdown.abort();
      const childPid = transport.pid;
      closing = new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("Upstream shutdown timed out")), timeout);
        client.close().finally(() => transport.close()).then(async () => {
          if (!childPid) return;
          const deadline = performance.now() + timeout;
          while (performance.now() < deadline) {
            try { process.kill(childPid, 0); } catch (error) {
              if ((error as NodeJS.ErrnoException).code === "ESRCH") return;
              throw error;
            }
            await delay(25);
          }
          throw new Error("Child exit unconfirmed");
        }).then(resolve, reject).finally(() => clearTimeout(timer));
      });
    }
    return closing;
  }
  client.onclose = () => { void close()?.catch(() => console.error("Proxy shutdown failed")); };
  async function verify(parent = shutdown.signal) {
    const signal = AbortSignal.any([parent, AbortSignal.timeout(timeout)]);
    const cursors = new Set<string>();
    let cursor: string | undefined;
    let matches = 0;
    let descriptors = 0;
    do {
      const page = await client.request({ method: "tools/list", params: { cursor } }, { signal, timeout });
      descriptors += page.tools.length;
      if (descriptors > 1024) throw new Error("Discovery limit");
      for (const tool of page.tools) {
        if (tool.name !== config.name) continue;
        matches++;
        if (!isDeepStrictEqual(tool.inputSchema, config.inputSchema) || !isDeepStrictEqual(tool.outputSchema, config.outputSchema)) {
          throw new Error("Contract mismatch");
        }
      }
      cursor = page.nextCursor;
      if (cursor !== undefined) {
        if (cursor.length > 1024 || cursors.size >= 31 || cursors.has(cursor)) throw new Error("Repeated cursor");
        cursors.add(cursor);
      }
    } while (cursor !== undefined);
    if (matches !== 1) throw new Error("Selected tool unavailable");
  }

  class MappingUnavailable extends Error {}
  let busy = false;
  const waiters = new Set<() => void>();
  async function enqueue(id: string, caller?: AbortSignal) {
    const signals = caller ? [caller, shutdown.signal] : [shutdown.signal];
    const signal = AbortSignal.any(signals);
    signal.throwIfAborted();
    if (busy) {
      if (waiters.size >= 16) throw new AdmissionError("QUEUE_FULL");
      const expires = performance.now() + 10000;
      const waiting = AbortSignal.any([signal, AbortSignal.timeout(10000)]);
      await new Promise<void>((resolve, reject) => {
        function start() {
          waiting.removeEventListener("abort", cancel);
          waiters.delete(start);
          if (performance.now() >= expires) {
            reject(new AdmissionError("QUEUE_EXPIRED"));
            wakeNext();
          } else resolve();
        }
        function cancel() {
          waiters.delete(start);
          reject(signal.aborted ? new Error("Queue interrupted") : new AdmissionError("QUEUE_EXPIRED"));
        }
        waiters.add(start);
        waiting.addEventListener("abort", cancel, { once: true });
      });
    }
    busy = true;
    try {
      signal.throwIfAborted();
      return await forward(id, AbortSignal.any([signal, AbortSignal.timeout(10000)]));
    } finally {
      wakeNext();
    }
  }
  function wakeNext() {
    const next = waiters.values().next().value;
    if (next) next();
    else busy = false;
  }
  async function forward(id: string, signal: AbortSignal) {
    const deadline = performance.now() + 10000;
    const record: { state: Forwarding } = { state: "blocked" };
    if (evidence.length === 1024) evidence.shift();
    evidence.push(record);
    total++;
    // The SDK can reject with cancellation instead of the transport error.
    let validationFailure: "root" | "resource" | undefined;
    function assertSendActive() {
      signal.throwIfAborted();
      if (!active || performance.now() >= deadline) throw new Error("Invocation expired");
    }
    try {
      if (!active) throw new Error();
      await verify(signal);
      if (!active) throw new Error();
      let args;
      try { args = mapping.arguments(id); } catch { throw new MappingUnavailable(); }
      signal.throwIfAborted();
      beforeToolSend = () => {
        assertSendActive();
        try { mapping.checkRoot?.(); } catch {
          validationFailure = "root";
          throw new Error("Session unavailable");
        }
        try { mapping.checkResource?.(id); } catch {
          validationFailure = "resource";
          throw new MappingUnavailable();
        }
        assertSendActive();
        record.state = "attempted";
        attempts++;
      };
      const result: unknown = await client.request({ method: "tools/call", params: { name: config.name, arguments: args } }, { timeout, signal });
      record.state = "response";
      responses++;
      return mapping.text(result);
    } catch (error) {
      if (validationFailure !== "root") {
        if (validationFailure === "resource" || error instanceof MappingUnavailable) throw error;
        if (signal.aborted && record.state === "blocked") throw error;
      }
      await close();
      throw new Error("Forwarding failed");
    } finally {
      beforeToolSend = undefined;
    }
  }

  try {
    mapping.checkRoot?.();
    await client.connect(transport, { timeout, signal: AbortSignal.timeout(timeout) });
    await verify();
    mapping.checkRoot?.();
    if (!active) throw new Error();
    const gateway = new AuthorizationGateway([defineTool({
      name: mapping.tool,
      validate(args) {
        if (!hasExactKeys(args, mapping.field)) return undefined;
        const selector = args[mapping.field];
        if (typeof selector === "string") return { selector, payload: null };
      },
      resolve: mapping.resolve,
      execute(_run, id, _payload, signal) {
        return enqueue(id, signal);
      },
    })]);
    const session = toolSession(gateway, config.grant, mapping.tool, mapping.field);
    release = session.release;
    session.server.onclose = () => { void close()?.catch(() => console.error("Proxy shutdown failed")); };
    return { server: session.server, close, evidence: () => evidence.map((record) => record.state),
      evidenceSummary: () => ({ complete: total === evidence.length, total, attempts, responses, dropped: total - evidence.length,
        oldest: total ? total - evidence.length + 1 : null, newest: total || null }) };
  } catch {
    await close();
    throw new Error("Proxy initialization failed");
  }
}
