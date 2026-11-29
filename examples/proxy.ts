import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { createProxy } from "./proxy-session.ts";

serveStdio(async () => (await createProxy()).server, { onerror: () => console.error("Proxy transport error") });
