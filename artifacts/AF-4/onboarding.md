# AgentFirewall Linux candidate onboarding

Use the frozen bundle for candidate `c9628f2ee38ef53d4b066e937740398b412c5c73`. The tested local configuration used unprivileged Linux x86-64, Node 22.23.4, npm 10.9.9, a separate Node 24.23.0 and the locked filesystem server 2.5.0. The installed SDK 2.5.0 client negotiated legacy MCP revision `2025-11-25`.

## Install and verify

Confirm the ZIP digest against the delivery record. Extract to a searchable, link-free directory and change into it. Export `NODE24_BIN` as the absolute path of the verified separate Node executable.

```sh
sha256sum -c SHA256SUMS
npm ci --omit=dev --ignore-scripts --no-audit --no-fund
"$NODE24_BIN" "$(realpath "$(command -v npm)")" ci --prefix upstream
node --version
npm --version
"$NODE24_BIN" --version
```

Use a new directory and these synthetic fixtures. Run both diagnostics before making any tool calls.

```sh
mkdir -p fixture/docs
printf 'approved fixture\n' > fixture/docs/approved.txt
printf 'ungranted fixture\n' > fixture/docs/ungranted.txt
node --input-type=module <<'NODE'
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
const policy = {
  version: 1,
  mapping: "filesystem.read.v1",
  root: "docs",
  upstream: {
    node: process.env.NODE24_BIN,
    entry: resolve("upstream/node_modules/@modelcontextprotocol/server-filesystem/dist/index.js"),
  },
  resources: { approved: "approved.txt", ungranted: "ungranted.txt" },
  grants: { "files.read": ["approved"] },
};
writeFileSync("fixture/firewall.json", JSON.stringify(policy));
NODE
./node_modules/.bin/agentfirewall validate --config fixture/firewall.json
./node_modules/.bin/agentfirewall doctor --config fixture/firewall.json
```

Use the locked SDK client to check discovery, one granted read, one denied read and session shutdown.

```sh
node --input-type=module <<'NODE'
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
const host = new Client({ name: "candidate-onboarding", version: "1" });
const transport = new StdioClientTransport({
  command: resolve("node_modules/.bin/agentfirewall"),
  args: ["serve", "--config", resolve("fixture/firewall.json")],
});
try {
  await host.connect(transport);
  assert.equal(host.getNegotiatedProtocolVersion(), "2025-11-25");
  assert.deepEqual((await host.listTools()).tools.map(({ name }) => name), ["files.read"]);
  const call = (fileId) => host.callTool({ name: "files.read", arguments: { fileId } });
  const allowed = await call("approved");
  assert.equal(allowed.isError, false);
  assert.deepEqual(allowed.content, [{ type: "text", text: "approved fixture\n" }]);
  const denied = await call("ungranted");
  assert.equal(denied.isError, true);
  assert.deepEqual(denied.content, [{ type: "text", text: "RESOURCE_NOT_GRANTED" }]);
} finally {
  await host.close();
}
assert.equal(transport.pid, null);
console.log("Discovery, granted read, denied read, and client process shutdown passed.");
NODE
```

## Migrate from Developer Alpha

Keep the alpha consumer and policy available for rollback. Install the bundle in a separate directory. In a copy of the policy, set `upstream.node` to the Node 24 executable and `upstream.entry` to the locked 2.5.0 installation. Preserve logical IDs and intended grants. The root and each ancestor must be searchable and link-free. Remove explicit parent traversal from the root setting before validating the policy. Run diagnostics before updating the host command. If the root is invalidated, review the root, ownership and policy before manually restarting the service.

## Record the independent result

Record the candidate and artifact digests, the Linux environment and runtime versions, the discovered tool and MCP revision, diagnostics, outcomes of the synthetic reads, shutdown, and any setup or migration help required. Share the results without local paths, raw transport logs, tool arguments or document contents. Record whether the run was completed independently.
