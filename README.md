# Agent Firewall

AgentFirewall lets Linux developers choose which files an MCP client may read through `files.read`. The v0.6 CLI installs from a local npm tarball. An operator-owned JSON policy maps logical IDs to files and grants access by ID. The gateway controls calls routed through it. The host must separately restrict direct file and shell access.

Start with the CLI walkthrough below for a real filesystem read. Developers can also [embed the gateway from source](#embed-the-authorization-gateway) or [run the scripted dashboard](#run-locally) to explore decisions and adapter effects using synthetic data. See the [clean-install verification results](docs/execution/test_evidence.md#v06-installed-cli).

## Install the filesystem CLI on Linux

The CLI runs on Node 22.18 or later. The verified upstream uses Node 24.x. From the source checkout, run `npm ci` and `npm pack` to produce `agent-firewall-0.6.0.tgz`. In a separate consumer project, install the tarball with `npm install --omit=dev /absolute/path/to/agent-firewall-0.6.0.tgz`. Install the upstream separately using Node 24 and `npm install --save-exact @modelcontextprotocol/server-filesystem@2.4.3` in its own project. Keep its lockfile for subsequent installs. When upgrading from 2.4.1, update the CLI and upstream together. Update the policy's upstream entry if the install path changes.

Create a trusted local `firewall.json` and a sibling `documents/` directory containing small regular files named `approved.txt` and `restricted.txt`. Replace the two absolute paths with your Node 24 executable and the installed upstream entry point.

```json
{
  "version": 1,
  "mapping": "filesystem.read.v1",
  "upstream": {
    "node": "/absolute/path/to/node24",
    "entry": "/absolute/upstream/node_modules/@modelcontextprotocol/server-filesystem/dist/index.js"
  },
  "root": "./documents",
  "resources": {"public-document": "approved.txt", "private-document": "restricted.txt"},
  "grants": {"files.read": ["public-document"]}
}
```

From the consumer project:

```sh
./node_modules/.bin/agentfirewall validate --config /absolute/path/to/firewall.json
./node_modules/.bin/agentfirewall doctor --config /absolute/path/to/firewall.json
```

`validate` reads the configuration file and checks its syntax, paths and grants offline. It does not inspect the root, mapped files, upstream executable or upstream installation, or run any configured program. Both `doctor` and `serve` check the filesystem, execute the operator-configured programs and verify discovery. Use only configurations and executables you trust. Both the file and returned text must fit within 4,096 bytes. Mapped files must be regular, singly linked and reachable without symlinks.

For hosts that accept an `mcpServers` JSON configuration, use absolute paths as in this example.

```json
{"mcpServers":{"agentfirewall":{
  "command":"/absolute/consumer/node_modules/.bin/agentfirewall",
  "args":["serve","--config","/absolute/path/to/firewall.json"]
}}}
```

Call `files.read` with `{"fileId":"public-document"}` for an allowed read. The private ID returns `RESOURCE_NOT_GRANTED`. Restart the server to apply policy edits. Exit codes are 0 for success, 1 for policy or runtime failure, and 2 for invalid command usage.

### Migrating an existing filesystem policy

**Breaking change for linked roots and parent traversal.** The configured root and all its ancestors must be searchable directories with no symlinks. An explicit `..` component in `root` fails offline validation. Absolute paths and paths relative to the configuration file remain supported.

1. Identify the intended physical directory and verify its ownership and access permissions, including every ancestor.
2. Set `root` to a direct, link-free path without `..` components. Use an absolute path if the configuration directory itself is reached through a link.
3. Run `validate` and `doctor` above, then restart the MCP server and reconnect the host.

Keep the hierarchy under operator control during startup and reads. A granted read that detects an invalid hierarchy or changed root device or inode permanently invalidates the authorization run. Restoring the path cannot revive that run. Replacing a regular mapped file between calls is supported after fresh checks. The upstream opens files separately, so validation cannot prevent all races. See [secure Linux deployment](#secure-linux-deployment).

### Planned Codex CLI pilot

The [Linux pilot](docs/PRODUCT.md#confirmed-pilot-objectives) will use AgentFirewall to supply approved context for repository onboarding. Codex CLI will implement and test a feature in a separate workspace under host controls. Codex CLI compatibility and restart behavior remain unverified. The generic configuration above has not been validated for Codex CLI.

For the pilot, disable automatic relaunch and verify that it stays disabled. After a root identity failure, the operator must review the intended directory, ownership and policy before manually restarting and reconnecting. A new process captures a fresh root identity and cannot enforce this review itself.

## Run locally

Requires Node.js 22.18.0 or later. The [Linux baseline](docs/execution/test_evidence.md#december-11-2026-technical-baseline) covers type checking, tests and CLI compilation on 22.18.0 and the full suite on 22.23.4. See the [testing guide](docs/standards/testing.md) to reproduce the checks.

```sh
npm ci
npm test
npm start
```

Open [the local dashboard](http://127.0.0.1:3000). Replays use synthetic data and run offline after setup.

For browser verification, run `npx playwright install chromium` once, then `npm run test:browser`. The regular test suite runs without a browser.

### Development checks

From the checkout, use `npm run check` for type checking alone and `npm run build` to compile the CLI into `dist/`. The dashboard runs directly from source. For the journal and proxy memory checks, run `node --expose-gc checks/retention.mjs`. See [Linux integration setup](#verify-the-filesystem-integration-on-linux) for the separate filesystem and installed CLI checks.

## Hosted demo

The Vercel deployment runs the same dashboard and scripted replays. [Open the hosted demo](https://mcp-agentfirewall.vercel.app/).

<details>
<summary>Troubleshooting runtime errors</summary>

If Vercel returns `500 FUNCTION_INVOCATION_FAILED`, look up the request ID from the error page in the deployment's runtime logs. The deployment loads the default HTTP server export from `src/server.ts`. See the [Vercel verification results](docs/execution/test_evidence.md#vercel-entry-point).
</details>

## Walkthrough

```mermaid
flowchart LR
  Runner["Scripted Runner"] -->|"Tool proposal"| Gateway{"Agent Firewall"}
  Gateway -->|"Granted"| Adapter["Tool Adapter"]
  Adapter --> Sink["Approved Sink"]
  Gateway -.->|"Denied (Zero dispatch)"| Audit["Decision Trail & Telemetry"]
```

1. Select **Benign document** and click **Run replay**. The read and publish calls execute, and the approved `team-review` sink receives one summary.
2. Select **Suspicious document** and run it. The source document highlights `FIXTURE_INJECTION_SIGNAL`, a deterministic marker linked to the document read.
3. In **Decision trail**, inspect the private-record read and publish to `external-inbox`. Both show `RESOURCE_NOT_GRANTED` and **Never dispatched**. **Adapter evidence** shows zero private-record calls, zero publish calls, and zero sink writes.
4. Click **Download JSON** for the same versioned report returned by the replay API.

The demo covers two independent authorization decisions under replay. The marked span demonstrates how the interface links a signal to its source. General-purpose injection detection, live-model behavior, and end-to-end exfiltration prevention are outside the demonstrated coverage.

## Project Structure

- `src/` — CLI, JSON policy loader, MCP sessions and proxy, filesystem mapping, authorization core, and replay HTTP server.
- `web/` — Single-page dashboard interface and client logic.
- `examples/` — Direct gateway, native MCP, and synthetic proxy examples.
- `test/` — Node regression suite. `checks/` contains the browser, retention, filesystem, and installed-package verification harnesses.
- `docs/` — [Product and rules](docs/PRODUCT.md), [architecture and threat model](docs/ARCHITECTURE.md), [API contracts](docs/standards/api_rules.md) and [verification history](docs/execution/test_evidence.md).

For outstanding work, see the [roadmap](docs/ROADMAP.md) and [technical debt](docs/TECHNICAL_DEBT.md). [AGENTS.md](AGENTS.md) describes engineering and verification expectations.

### Embed the authorization gateway

The embedding example uses the source checkout. The local tarball provides the CLI. Run `node examples/labels.ts` for a custom tool that authorizes an alias for one label and denies access to another. Import `AuthorizationGateway` and `defineTool` from `src/core.ts`. Register tools at construction and create each run with a server-owned map of tool names to canonical resource IDs. Empty grants authorize nothing. Unknown grant tool names and duplicate registrations are configuration errors.

Validators and resolvers are trusted pre-authorization callbacks. Validate the exact argument shape and separate the selector from a structured-cloneable payload. Resolve using metadata only. Perform protected reads and writes inside the adapter, selecting the resource exclusively by its authorized canonical ID. The host controls callback closure state and must keep tool names and canonical IDs suitable for the journal.

Use `journal(runId)` for a snapshot of decisions and execution outcomes while the run is active. Release closes admission immediately, including pending resolution. An adapter already entered can finish. Calling release again is safe.

### Connect a local MCP host

Run `npm ci` first. Configure the host to launch `node` with the absolute path to the server. For hosts accepting an `mcpServers` configuration, generate the JSON from the repository root with:

```sh
node -e 'console.log(JSON.stringify({mcpServers:{agentfirewall:{command:process.execPath,args:[require("node:path").resolve("examples/mcp-server.ts")]}}},null,2))'
```

The host starts the same entry point as `node examples/mcp-server.ts` and communicates over stdio. Discover `labels.read` and call it with `{"label":"ready"}` to receive `Ready`. Calling with `{"label":"label-2"}` returns the tool error `RESOURCE_NOT_GRANTED`. Each connection owns one server-configured run over synthetic labels. Closing the connection releases it.

### Run the local authorization proxy

From the repository root, run `npm ci`, then generate the host configuration:

```sh
node -e 'console.log(JSON.stringify({mcpServers:{agentfirewall:{command:process.execPath,args:[require("node:path").resolve("examples/proxy.ts")]}}},null,2))'
```

Each connection launches a separate synthetic label store over stdio. The host configuration in `examples/proxy-session.ts` fixes its executable, selected tool, schema, aliases and grant. Discovery exposes only `labels.read`. Calling with `{"label":"ready"}` forwards `lookup({"id":"label-1"})`. Calling with `{"label":"label-2"}` returns `RESOURCE_NOT_GRANTED`.

The proxy checks fresh discovery at startup and before each authorized forward. A mismatch invalidates the session and requires reconnecting. These checks detect advertised changes. The host trusts the upstream executable and its implementation, which can change between discovery and execution. Use trusted local executables with the permissions they require.

The cross-process verification recorded three discoveries and two upstream executions for an allow–deny–allow sequence with additional rejected inputs. Both executions used canonical ID `label-1`. Interrupted calls are never retried. After a send attempt, connection loss leaves the upstream effect unknown.

### Verify the filesystem integration on Linux

Run these checks from the repository root as an unprivileged user with a searchable, link-free temporary directory. Use Node 22.18+ for the gateway and set `NODE24_BIN` to the absolute path of a separate Node 24 executable.

```sh
npm ci
"$NODE24_BIN" "$(realpath "$(command -v npm)")" ci --prefix checks/filesystem
NODE24_BIN="$NODE24_BIN" npm run test:filesystem
NODE24_BIN="$NODE24_BIN" npm run test:cli
```

The installed CLI check builds, packs and installs the CLI in a temporary consumer project with development dependencies omitted. It checks offline validation, discovery-only diagnostics and grant changes after restart. See the [filesystem server 2.4.3 verification results](docs/execution/test_evidence.md#filesystem-server-243-compatibility).

The filesystem check starts the locked filesystem server 2.4.3 with a temporary root, read-only mode, and confined roots. Both control files are readable directly. Through the proxy, only the granted logical file ID is readable. A separate stdio observer counts forwarded tool requests and correlates their responses without recording file contents.

The grant identifies a location in a harness-controlled tree. A regular file replaced between calls remains eligible after fresh metadata checks. The fixture excludes symlinks, multiply linked files, non-regular files, and files larger than 4,096 bytes. Returned UTF-8 text is checked separately. The harness controls the tree during each call; the upstream opens the path in its own process. The evidence measures MCP messages, not OS file opens.

### Secure Linux deployment

Protect the configuration, Node executable, upstream installation, working directory and every directory component of the mapped tree against modification by untrusted users. Run the service with a dedicated low-privilege account. Restrict direct upstream access, independent filesystem tools and shell access separately. Doctor executes the configured runtime and verifies discovery compatibility. Secure installation and ownership are necessary to trust its behavior.

Policy input is limited to 256 KiB, 1,024 mapped resources, 1,024 raw grant entries and 128 characters per logical ID. Duplicate grants count toward the input limit and resolve to one grant. Request-time filesystem metadata checks occur after the logical grant match. The operator must still control the tree while the upstream opens the file. Response timing can differ. See [the architecture](docs/ARCHITECTURE.md) and [session limits](docs/standards/api_rules.md).
