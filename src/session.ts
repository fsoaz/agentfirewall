import { Server, ProtocolError, ProtocolErrorCode, parseJSONRPCMessage } from "@modelcontextprotocol/server";
import { visit } from "jsonc-parser";
import type { AuthorizationGateway } from "./core.ts";
import { hasExactKeys } from "./contracts.ts";
import type { Frame } from "./stdio.ts";

const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

function jsonObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function invalidFrame(value: unknown, correlationSafe: boolean): Frame {
  if (correlationSafe && jsonObject(value) && value.jsonrpc === "2.0" && typeof value.method === "string"
      && (typeof value.id === "string" || typeof value.id === "number" && Number.isSafeInteger(value.id))) {
    return { reply: { jsonrpc: "2.0", id: value.id, error: { code: ProtocolErrorCode.InvalidRequest, message: "Invalid MCP request" } } };
  }
  throw new Error("Invalid MCP frame");
}

export function decodeFilesystemFrame(frame: Buffer): Frame {
  const source = utf8.decode(frame);
  const value: unknown = JSON.parse(source);
  const objects: Set<string>[] = [];
  let depth = 0;
  let duplicate = false;
  let correlationSafe = true;
  visit(source, {
    onArrayBegin() { depth++; },
    onArrayEnd() { depth--; },
    onObjectBegin() { depth++; objects.push(new Set()); },
    onObjectEnd() { depth--; objects.pop(); },
    onObjectProperty(key) {
      const keys = objects.at(-1)!;
      if (keys.has(key)) {
        duplicate = true;
        if (depth === 1 && (key === "id" || key === "method" || key === "jsonrpc")) correlationSafe = false;
      }
      keys.add(key);
    },
    onError() { throw new Error("Invalid MCP frame"); },
  }, { disallowComments: true, allowTrailingComma: false });
  if (duplicate) return invalidFrame(value, correlationSafe);
  if (jsonObject(value) && value.method === "tools/call" && jsonObject(value.params) && value.params.name === "files.read") {
    const args = value.params.arguments;
    if (!hasExactKeys(args, "fileId") || typeof args.fileId !== "string") {
      // Preserve the gateway's stable denial while preventing normalization from accepting the wire shape.
      value.params.arguments = {};
    }
  }
  try {
    return { message: parseJSONRPCMessage(value) };
  } catch {
    return invalidFrame(value, true);
  }
}

function content(text: string, isError = false) {
  return { content: [{ type: "text" as const, text }], isError };
}

export function toolSession(gateway: AuthorizationGateway<string>, grant: Readonly<Record<string, readonly string[]>>, tool = "labels.read", field = "label") {
  const server = new Server({ name: "agentfirewall", version: "0.6.0" }, { capabilities: { tools: {} } });
  const run = gateway.createRun(grant);
  const release = () => gateway.release(run);
  server.onclose = release;
  server.setRequestHandler("tools/list", () => ({ tools: [{
    name: tool,
    inputSchema: { type: "object", properties: { [field]: { type: "string" } }, required: [field], additionalProperties: false },
  }] }));
  let outstanding = 0;
  server.setRequestHandler("tools/call", async (request, ctx) => {
    const { name, arguments: args } = request.params;
    if (name !== tool) throw new ProtocolError(ProtocolErrorCode.InvalidParams, "Unknown tool");
    if (outstanding >= 17) return content("SESSION_BUSY", true);
    outstanding++;
    try {
      const result = await gateway.invoke(run, { tool: name, args }, ctx.mcpReq.signal);
      if (result.execution === "succeeded") return content(result.value);
      if (result.execution === "failed") return content(result.admission ?? "EXECUTION_FAILED", true);
      const reason = result.decision.reasonCode;
      if (reason === "RESOURCE_NOT_FOUND") return content("RESOURCE_NOT_GRANTED", true);
      return content(["INVALID_ARGUMENTS", "RESOURCE_NOT_GRANTED"].includes(reason) ? reason : "INTERNAL_ERROR", true);
    } catch {
      return content("INTERNAL_ERROR", true);
    } finally {
      outstanding--;
    }
  });
  return { server, release };
}
