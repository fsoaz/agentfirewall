import { visit } from "jsonc-parser";
import { dirname, isAbsolute, resolve } from "node:path";
import { hasExactKeys } from "./contracts.ts";

function requireField(condition: unknown, field: string): asserts condition {
  if (!condition) throw new Error("Invalid configuration field: " + field);
}

export function parsePolicy(source: string, filename: string) {
  const objects: Set<string>[] = [];
  visit(source, {
    onObjectBegin() { objects.push(new Set()); },
    onObjectEnd() { objects.pop(); },
    onObjectProperty(key) {
      const keys = objects.at(-1)!;
      requireField(!keys.has(key) && !["__proto__", "prototype", "constructor"].includes(key), key);
      keys.add(key);
    },
    onError() { throw new Error("Invalid JSON configuration"); },
  }, { disallowComments: true, allowTrailingComma: false });
  const p: unknown = JSON.parse(source);
  requireField(hasExactKeys(p, "version", "mapping", "upstream", "root", "resources", "grants"), "policy");
  requireField(p.version === 1, "version");
  requireField(p.mapping === "filesystem.read.v1", "mapping");
  requireField(hasExactKeys(p.upstream, "node", "entry"), "upstream");
  function path(value: unknown, field: string) {
    requireField(typeof value === "string" && value.length && !value.includes("\0"), field);
    return value;
  }
  const node = path(p.upstream.node, "upstream.node");
  const entry = path(p.upstream.entry, "upstream.entry");
  requireField(isAbsolute(node) && isAbsolute(entry), "upstream paths must be absolute");
  const root = resolve(dirname(filename), path(p.root, "root"));
  requireField(p.resources && typeof p.resources === "object" && !Array.isArray(p.resources), "resources");
  const resources: Record<string, string> = Object.create(null);
  const seen = new Set<string>();
  for (const [id, value] of Object.entries(p.resources)) {
    const file = path(value, "resources." + id);
    requireField(/^[A-Za-z0-9_-]+$/.test(id) && !file.includes("\\") && !/^[A-Za-z]:/.test(file)
      && file.split("/").every((part) => part && part !== "." && part !== "..") && !seen.has(file), "resources." + id);
    seen.add(file);
    resources[id] = file;
  }
  requireField(hasExactKeys(p.grants, "files.read"), "grants");
  const grant = p.grants["files.read"];
  requireField(Array.isArray(grant) && grant.every((id) => typeof id === "string" && Object.hasOwn(resources, id)), "grants.files.read");
  return { node, entry, root, resources, grant: grant as string[] };
}
