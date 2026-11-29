import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { createProxy, proxyConfig } from "../../examples/proxy-session.ts";
serveStdio(async () => (await createProxy({ ...proxyConfig, args: ["checks/proxy/upstream.ts", process.argv[2]!] })).server);
