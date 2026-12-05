import { appendFileSync, readFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { join } from "node:path";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { ProtocolError } from "@modelcontextprotocol/server";
import { labelServer } from "../../examples/upstream.ts";

const dir = process.argv[2]!;
const log = (event: string) => appendFileSync(join(dir, "events"), event + "\n");
log("pid " + process.pid);
const mode = () => readFileSync(join(dir, "mode"), "utf8");
const schema = { additionalProperties: false, required: ["id"], properties: { id: { type: "string" } }, type: "object" as const };
serveStdio(() => {
  const server = labelServer(log);
  server.setRequestHandler("tools/list", async ({ params }) => {
    log("list");
    const state = mode();
    if (state === "hang") await new Promise(() => {});
    const tool = { name: "lookup", inputSchema: schema };
    if (state === "slow-pages") {
      await delay(2800);
      return { tools: [], nextCursor: String(Number(params?.cursor ?? 0) + 1) };
    }
    if (state === "cursor") return { tools: [], nextCursor: "same" };
    if (state === "pages") return { tools: [], nextCursor: String(Number(params?.cursor ?? 0) + 1) };
    if (state === "missing") return { tools: [] };
    if (state === "drift") return { tools: [{ ...tool, inputSchema: { ...schema, additionalProperties: true } }] };
    if (state === "duplicate" && !params?.cursor) return { tools: [tool], nextCursor: "second" };
    return { tools: [tool, { ...tool, name: "unused" }] };
  });
  server.setRequestHandler("tools/call", async ({ params }) => {
    log("call " + params.name + " " + params.arguments?.id);
    switch (mode()) {
      case "slow-call":
        await delay(1300);
        return { content: [{ type: "text", text: "Ready" }] };
      case "stderr":
        for (let i = 0; i < 256; i++) process.stderr.write("x".repeat(4096));
        return { content: [{ type: "text", text: "Ready" }] };
      case "hold-call": await new Promise(() => {}); throw new Error("Unreachable");
      case "exit": process.exit(0);
      case "retry": throw new ProtocolError(-32020, "private");
      case "error": return { isError: true, content: [{ type: "text", text: "private" }] };
      case "malformed": return { content: [{ type: "text", text: "x".repeat(257) }] };
      default: return { content: [{ type: "text", text: "Ready" }] };
    }
  });
  return server;
});
