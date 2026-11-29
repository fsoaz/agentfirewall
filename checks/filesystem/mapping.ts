import { lstatSync, realpathSync } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { hasExactKeys } from "../../src/contracts.ts";
import { mappedProxy } from "../../examples/proxy-session.ts";
import contract from "./read-contract.json" with { type: "json" };

const limit = 4096;
export const entry = fileURLToPath(new URL("./node_modules/@modelcontextprotocol/server-filesystem/dist/index.js", import.meta.url));

export function readText(result: unknown) {
  if (!(hasExactKeys(result, "content", "structuredContent") ||
      hasExactKeys(result, "content", "structuredContent", "isError") && result.isError === false)
      || !Array.isArray(result.content) || result.content.length !== 1) throw new Error("Invalid file result");
  const item = result.content[0];
  if (!hasExactKeys(item, "type", "text") || item.type !== "text" || typeof item.text !== "string"
      || !hasExactKeys(result.structuredContent, "content") || result.structuredContent.content !== item.text
      || Buffer.byteLength(item.text) > limit) throw new Error("Invalid file result");
  return item.text;
}

function contained(root: string, path: string) {
  const part = relative(root, path);
  return part !== "" && !isAbsolute(part) && part !== ".." && !part.startsWith(".." + sep);
}

export function filesystemProxy(root: string, files: Record<string, string>, granted: string[], command: string,
  args = [entry, "--read-only", "--confine-roots", root]) {
  const base = realpathSync(root);
  const paths = new Map(Object.entries(files));
  for (const id of paths.keys()) {
    if (!/^[A-Za-z0-9_-]+$/.test(id)) throw new Error("Invalid logical file ID");
  }
  function checked(id: string) {
    const mapped = paths.get(id);
    if (!mapped || mapped.split(sep).includes("..")) throw new Error("Invalid mapping");
    const path = resolve(base, mapped);
    if (!contained(base, path)) throw new Error("Outside fixture");
    let current = base;
    for (const part of relative(base, path).split(sep)) {
      current = join(current, part);
      if (lstatSync(current).isSymbolicLink()) throw new Error("Linked component");
    }
    const stat = lstatSync(path);
    if (!stat.isFile() || stat.nlink !== 1 || stat.size > limit || realpathSync(path) !== path) throw new Error("Unavailable file");
    return path;
  }
  return mappedProxy({ command, args: [...args], name: "read_text_file", ...structuredClone(contract),
    grant: { "files.read": [...granted] } }, {
    tool: "files.read", field: "fileId",
    resolve(id) {
      if (!paths.has(id)) return undefined;
      checked(id);
      return id;
    },
    arguments: (id) => ({ path: checked(id) }),
    text: readText,
  });
}
