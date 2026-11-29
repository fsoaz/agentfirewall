import { Server, ProtocolError, ProtocolErrorCode } from "@modelcontextprotocol/server";
import { createLabelGateway, labelGrant } from "./label-tool.ts";

function content(text: string, isError = false) {
  return { content: [{ type: "text" as const, text }], isError };
}

export function createSession(gateway = createLabelGateway(), grant: Readonly<Record<string, readonly string[]>> = labelGrant, tool = "labels.read", field = "label") {
  const server = new Server({ name: "agentfirewall", version: "0.3.0" }, { capabilities: { tools: {} } });
  const run = gateway.createRun(grant);
  const release = () => gateway.release(run);
  server.onclose = release;
  server.setRequestHandler("tools/list", () => ({ tools: [{
    name: tool,
    inputSchema: { type: "object", properties: { [field]: { type: "string" } }, required: [field], additionalProperties: false },
  }] }));
  server.setRequestHandler("tools/call", async (request) => {
    const { name, arguments: args } = request.params;
    if (name !== tool) throw new ProtocolError(ProtocolErrorCode.InvalidParams, "Unknown tool");
    try {
      const result = await gateway.invoke(run, { tool: name, args });
      if (result.execution === "succeeded") return content(result.value);
      if (result.execution === "failed") return content("EXECUTION_FAILED", true);
      const reason = result.decision.reasonCode;
      return content(["INVALID_ARGUMENTS", "RESOURCE_NOT_GRANTED", "RESOURCE_NOT_FOUND"].includes(reason) ? reason : "INTERNAL_ERROR", true);
    } catch {
      return content("INTERNAL_ERROR", true);
    }
  });
  return { server, release };
}
