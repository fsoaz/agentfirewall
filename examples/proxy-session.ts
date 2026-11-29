import { mappedProxy } from "../src/proxy.ts";
import { fileURLToPath } from "node:url";
import { hasExactKeys } from "../src/contracts.ts";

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
