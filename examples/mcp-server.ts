import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { createSession } from "./mcp-session.ts";

serveStdio(() => createSession().server, { onerror: () => console.error("MCP transport error") });
