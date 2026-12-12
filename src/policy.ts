import { visit } from "jsonc-parser";
import { dirname, isAbsolute, resolve } from "node:path";
import { hasExactKeys } from "./contracts.ts";

function requireField(condition: unknown, field: string): asserts condition {
  if (!condition) throw new Error("Invalid configuration field: " + field);
}

export const maxPolicyBytes = 256 * 1024;

export function parsePolicy(source: string, filename: string) {
  requireField(Buffer.byteLength(source) <= maxPolicyBytes, "size");
  let depth = 0;
  function enter() { requireField(++depth <= 8, "nesting"); }
  const objects: Set<string>[] = [];
  visit(source, {
    onArrayBegin: enter,
    onArrayEnd() { depth--; },
    onObjectBegin() { enter(); objects.push(new Set()); },
    onObjectEnd() { objects.pop(); depth--; },
    onObjectProperty(key) {
      const keys = objects.at(-1)!;
      requireField(!keys.has(key) && !["__proto__", "prototype", "constructor"].includes(key), "property");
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
  const configuredRoot = path(p.root, "root");
  requireField(!configuredRoot.split("/").includes(".."), "root");
  const root = resolve(dirname(filename), configuredRoot);
  requireField(p.resources && typeof p.resources === "object" && !Array.isArray(p.resources), "resources");
  const resources: Record<string, string> = Object.create(null);
  const seen = new Set<string>();
  requireField(Object.keys(p.resources).length <= 1024, "resources");
  for (const [id, value] of Object.entries(p.resources)) {
    const file = path(value, "resources");
    requireField(/^[A-Za-z0-9_-]{1,128}$/.test(id) && !file.includes("\\") && !/^[A-Za-z]:/.test(file)
      && file.split("/").every((part) => part && part !== "." && part !== "..") && !seen.has(file), "resources");
    seen.add(file);
    resources[id] = file;
  }
  requireField(hasExactKeys(p.grants, "files.read"), "grants");
  const grant = p.grants["files.read"];
  requireField(Array.isArray(grant) && grant.length <= 1024 && grant.every((id) => typeof id === "string" && Object.hasOwn(resources, id)), "grants.files.read");
  return { node, entry, root, resources, grant: [...new Set(grant as string[])] };
}
