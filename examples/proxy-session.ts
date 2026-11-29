import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { AuthorizationGateway, defineTool } from "../src/core.ts";
import { hasExactKeys } from "../src/contracts.ts";
import { createSession } from "./mcp-session.ts";

export const proxyConfig = {
  command: process.execPath,
  args: [fileURLToPath(new URL("./upstream.ts", import.meta.url))],
  name: "lookup",
  inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"], additionalProperties: false },
  outputSchema: undefined,
  maxTextBytes: 256,
  aliases: { ready: "label-1", "label-1": "label-1", "label-2": "label-2" },
  grant: { "labels.read": ["label-1"] },
};
type Forwarding = "blocked" | "attempted" | "response";
const timeout = 5000;

export async function createProxy(configuration = proxyConfig) {
  const config = structuredClone(configuration);
  const aliases = new Map<string, string>(Object.entries(config.aliases));
  return mappedProxy(config, {
    tool: "labels.read", field: "label",
    resolve: (selector) => aliases.get(selector),
    arguments: (id) => ({ id }),
    text(result) {
      if (!(hasExactKeys(result, "content") || hasExactKeys(result, "content", "isError") && result.isError === false)
          || !Array.isArray(result.content) || result.content.length !== 1) throw new Error();
      const item = result.content[0];
      if (!hasExactKeys(item, "type", "text") || item.type !== "text" || typeof item.text !== "string"
          || !item.text.length || Buffer.byteLength(item.text) > config.maxTextBytes) throw new Error();
      return item.text;
    },
  });
}

interface Mapping {
  tool: string;
  field: string;
  resolve(selector: string): string | undefined;
  arguments(id: string): Record<string, string>;
  text(result: unknown): string;
}

export async function mappedProxy(configuration: {
  command: string; args: string[]; name: string; inputSchema: unknown; outputSchema: unknown;
  grant: Readonly<Record<string, readonly string[]>>;
}, definition: Mapping) {
  const config = structuredClone(configuration);
  const mapping = { ...definition };
  const client = new Client({ name: "agentfirewall-proxy", version: "0.4.0" });
  const transport = new StdioClientTransport({ command: config.command, args: config.args, stderr: "ignore" });
  const evidence: Forwarding[] = [];
  let active = true;
  let closing: Promise<void> | undefined;
  let release = () => {};
  function close() {
    if (active) {
      active = false;
      release();
      closing = new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("Upstream shutdown timed out")), timeout);
        client.close().finally(() => transport.close()).then(resolve, reject).finally(() => clearTimeout(timer));
      });
    }
    return closing;
  }
  client.onclose = () => { void close()?.catch(() => console.error("Proxy shutdown failed")); };
  async function verify() {
    const signal = AbortSignal.timeout(timeout);
    const cursors = new Set<string>();
    let cursor: string | undefined;
    let matches = 0;
    do {
      const page = await client.request({ method: "tools/list", params: { cursor } }, { signal, timeout });
      for (const tool of page.tools) {
        if (tool.name !== config.name) continue;
        matches++;
        if (!isDeepStrictEqual(tool.inputSchema, config.inputSchema) || !isDeepStrictEqual(tool.outputSchema, config.outputSchema)) {
          throw new Error("Contract mismatch");
        }
      }
      cursor = page.nextCursor;
      if (cursor !== undefined) {
        if (cursors.has(cursor)) throw new Error("Repeated cursor");
        cursors.add(cursor);
      }
    } while (cursor !== undefined);
    if (matches !== 1) throw new Error("Selected tool unavailable");
  }

  let tail = Promise.resolve();
  async function forward(id: string) {
    const index = evidence.push("blocked") - 1;
    try {
      if (!active) throw new Error();
      await verify();
      if (!active) throw new Error();
      const args = mapping.arguments(id);
      evidence[index] = "attempted";
      const result: unknown = await client.request({ method: "tools/call", params: { name: config.name, arguments: args } }, { timeout });
      evidence[index] = "response";
      return mapping.text(result);
    } catch {
      await close();
      throw new Error("Forwarding failed");
    }
  }

  try {
    await client.connect(transport, { timeout, signal: AbortSignal.timeout(timeout) });
    await verify();
    if (!active) throw new Error();
    const gateway = new AuthorizationGateway([defineTool({
      name: mapping.tool,
      validate(args) {
        if (!hasExactKeys(args, mapping.field)) return undefined;
        const selector = args[mapping.field];
        if (typeof selector === "string") return { selector, payload: null };
      },
      resolve: mapping.resolve,
      execute(_run, id) {
        const operation = tail.then(() => forward(id));
        tail = operation.then(() => {}, () => {});
        return operation;
      },
    })]);
    const session = createSession(gateway, config.grant, mapping.tool, mapping.field);
    release = session.release;
    session.server.onclose = () => { void close()?.catch(() => console.error("Proxy shutdown failed")); };
    return { server: session.server, close, evidence: () => [...evidence] };
  } catch {
    await close();
    throw new Error("Proxy initialization failed");
  }
}
