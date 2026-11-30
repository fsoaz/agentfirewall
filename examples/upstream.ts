import { Server, ProtocolError, ProtocolErrorCode } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { pathToFileURL } from "node:url";

export function labelServer(observe = (_event: string) => {}) {
  const server = new Server({ name: "label-store", version: "1" }, { capabilities: { tools: {} } });
  const inputSchema = { type: "object" as const, properties: { id: { type: "string" } }, required: ["id"], additionalProperties: false };
  server.setRequestHandler("tools/list", () => {
    observe("list");
    return { tools: ["lookup", "unused"].map((name) => ({ name, inputSchema })) };
  });
  server.setRequestHandler("tools/call", ({ params }) => {
    observe("call " + params.name + " " + params.arguments?.id);
    if (params.name !== "lookup") throw new ProtocolError(ProtocolErrorCode.InvalidParams, "Unsupported");
    const value = new Map([["label-1", "Ready"], ["label-2", "Draft"]]).get(String(params.arguments?.id));
    return { isError: !value, content: [{ type: "text", text: value ?? "Missing" }] };
  });
  return server;
}
if (import.meta.url === pathToFileURL(process.argv[1]!).href) serveStdio(() => labelServer());
