import { Server, ProtocolError, ProtocolErrorCode } from "@modelcontextprotocol/server";
import type { AuthorizationGateway } from "./core.ts";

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
