// Test-only wire observer. Pipes carry the original bytes; readers only count messages.
import { spawn } from "node:child_process";
import { appendFileSync, renameSync } from "node:fs";
import { createInterface } from "node:readline";
import { join } from "node:path";

const [log, bin, entry, root, mutation] = process.argv.slice(2);
const child = spawn(bin, [entry, "--read-only", "--confine-roots", root], { stdio: ["pipe", "pipe", "ignore"] });
const record = (event) => appendFileSync(log, JSON.stringify(event) + "\n");
record({ pid: child.pid });
const calls = new Set();
createInterface({ input: process.stdin }).on("line", (line) => {
  record({ frameBytes: Buffer.byteLength(line) + 1 });
  const msg = JSON.parse(line);
  if (msg.method === "tools/list") {
    record({ discovery: msg.id });
    if (mutation === "discovery") renameSync(root, root + "-saved");
  }
  if (msg.method === "tools/call") {
    calls.add(msg.id);
    const args = msg.params.arguments;
    const approved = msg.params.name === "read_text_file" && Object.keys(args).length === 1 && args.path === join(root, "approved");
    record({ call: msg.id, file: approved ? "file-1" : "unexpected" });
  } else if (msg.method === "resources/read" || msg.method === "notifications/roots/list_changed") record({ unexpectedResource: true });
});
createInterface({ input: child.stdout }).on("line", (line) => {
  record({ frameBytes: Buffer.byteLength(line) + 1 });
  const msg = JSON.parse(line);
  if (calls.delete(msg.id)) record({ response: msg.id });
});
process.stdin.pipe(child.stdin);
child.stdout.pipe(process.stdout);
child.stdin.on("error", () => {});
process.on("SIGTERM", () => child.kill("SIGTERM"));
child.on("exit", (code) => { process.stdin.destroy(); process.exitCode = code ?? 1; });
