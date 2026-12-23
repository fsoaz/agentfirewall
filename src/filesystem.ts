import { lstatSync, realpathSync } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { hasExactKeys } from "./contracts.ts";
import { validateRoot, type RootSnapshot } from "./root.ts";
import { mappedProxy } from "./proxy.ts";
import contract from "./read-contract.json" with { type: "json" };

const limit = 4096;
// In Unicode mode, valid surrogate pairs are matched as single code points.
const unpairedSurrogate = /[\uD800-\uDFFF]/u;

export function readText(result: unknown) {
  if (!(hasExactKeys(result, "content", "structuredContent") ||
      hasExactKeys(result, "content", "structuredContent", "isError") && result.isError === false)
      || !Array.isArray(result.content) || result.content.length !== 1) throw new Error("Invalid file result");
  const item = result.content[0];
  if (!hasExactKeys(item, "type", "text") || item.type !== "text" || typeof item.text !== "string"
      || !hasExactKeys(result.structuredContent, "content") || result.structuredContent.content !== item.text
      || Buffer.byteLength(item.text) > limit || unpairedSurrogate.test(item.text)) throw new Error("Invalid file result");
  return item.text;
}

function contained(root: string, path: string) {
  const part = relative(root, path);
  return part !== "" && !isAbsolute(part) && part !== ".." && !part.startsWith(".." + sep);
}

export function filesystemProxy(root: RootSnapshot, files: Record<string, string>, granted: string[], command: string,
  args: string[], preflight = false) {
  const base = root.path;
  function checkRoot(): undefined { validateRoot(base, root); }
  checkRoot();
  const paths = new Map(Object.entries(files));
  for (const id of paths.keys()) {
    if (!/^[A-Za-z0-9_-]+$/.test(id)) throw new Error("Invalid logical file ID");
  }
  function location(id: string) {
    const mapped = paths.get(id);
    if (!mapped || mapped.split(sep).includes("..")) throw new Error("Invalid mapping");
    const path = resolve(base, mapped);
    if (!contained(base, path)) throw new Error("Outside fixture");
    return path;
  }
  function checked(id: string) {
    const path = location(id);
    let current = base;
    for (const part of relative(base, path).split(sep)) {
      current = join(current, part);
      if (lstatSync(current).isSymbolicLink()) throw new Error("Linked component");
    }
    const stat = lstatSync(path);
    if (!stat.isFile() || stat.nlink !== 1 || stat.size > limit || realpathSync(path) !== path) throw new Error("Unavailable file");
    return path;
  }
  if (preflight) {
    const locations = new Set(Array.from(paths.keys(), checked));
    if (locations.size !== paths.size) throw new Error("Duplicate canonical file location");
  }
  return mappedProxy({ command, args: [...args], name: "read_text_file", ...structuredClone(contract),
    grant: { "files.read": [...granted] } }, {
    tool: "files.read", field: "fileId",
    resolve(id) {
      return id.length <= 128 && paths.has(id) ? id : undefined;
    },
    arguments: (id) => ({ path: location(id) }),
    checkRoot,
    checkResource(id) { checked(id); },
    text: readText,
  });
}
