import { fileURLToPath } from "node:url";
import { validateRoot } from "../../src/root.ts";
import { filesystemProxy as openProxy } from "../../src/filesystem.ts";
export { readText } from "../../src/filesystem.ts";
export const entry = fileURLToPath(new URL("./node_modules/@modelcontextprotocol/server-filesystem/dist/index.js", import.meta.url));
export function filesystemProxy(root: string, files: Record<string, string>, granted: string[], command: string,
  args = [entry, "--read-only", "--confine-roots", root]) {
  return openProxy(validateRoot(root), files, granted, command, args);
}
