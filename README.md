# AgentFirewall

**Per-run, host-owned authorization for MCP tool calls—including a Linux CLI that mediates selective `files.read` access and an embeddable TypeScript gateway.**

![Version 0.6.0](https://img.shields.io/badge/version-0.6.0-blue)
![Node.js >=22.18.0](https://img.shields.io/badge/node-%3E%3D22.18.0-339933)
![TypeScript 7.0.2](https://img.shields.io/badge/typescript-7.0.2-3178C6)
![MCP SDK 2.5.0](https://img.shields.io/badge/MCP_SDK-2.5.0-6E56CF)
![License Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-lightgrey)

AgentFirewall separates untrusted tool proposals and arguments from trusted, host-owned grants. Every call routed through the gateway is validated, resolved against metadata only, and matched against an exact tool-and-canonical-resource grant before any adapter can execute. Denied calls produce zero adapter dispatches.

The v0.6 CLI installs from a local npm tarball on Linux to mediate `files.read` in front of `@modelcontextprotocol/server-filesystem@2.5.0`. It is **not** a general-purpose sandbox, OS-level confinement layer, or prompt-injection detector—the host must separately restrict direct file and shell access.

---

## Table of Contents

- [Overview](#overview)
- [Features and Scope Boundaries](#features-and-scope-boundaries)
- [Demo](#demo)
  - [Walkthrough](#walkthrough)
- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Prerequisites](#prerequisites)
- [Install the filesystem CLI on Linux](#install-the-filesystem-cli-on-linux)
- [Configuration](#configuration)
  - [Migrating an existing filesystem policy](#migrating-an-existing-filesystem-policy)
- [Usage](#usage)
  - [Codex CLI pilot](#codex-cli-pilot)
  - [Embed the authorization gateway](#embed-the-authorization-gateway)
  - [Connect a local MCP host](#connect-a-local-mcp-host)
  - [Run the local authorization proxy](#run-the-local-authorization-proxy)
  - [Run locally](#run-locally)
- [Testing and Verification](#testing-and-verification)
  - [Verify the filesystem integration on Linux](#verify-the-filesystem-integration-on-linux)
- [Project Structure](#project-structure)
- [Security and Deployment](#security-and-deployment)
  - [Secure Linux deployment](#secure-linux-deployment)
- [Contributing](#contributing)
- [License](#license)

---

## Overview

When an agent invokes MCP tools, tool arguments and document contents are untrusted input. AgentFirewall puts a deterministic authorization boundary between a tool caller and its backing adapter:

1. **Validate** exact argument shapes and separate the selector from a structured-cloneable payload.
2. **Resolve** logical IDs to canonical resource IDs using metadata only—never performing protected reads during validation or resolution.
3. **Authorize** an exact `(tool, canonicalResourceId)` match against a host-owned, per-run grant snapshot.
4. **Record** the authorization decision before adapter entry and the execution outcome separately from observed adapter activity.

There are three ways to use or explore the repository:

| Mode | Entry Point | Purpose | Data Source |
| --- | --- | --- | --- |
| **Installed Linux CLI** | `agentfirewall` (`dist/cli.js`) | Mediate `files.read` in front of `@modelcontextprotocol/server-filesystem@2.5.0` | Operator-controlled local files (`<= 4,096` bytes) |
| **Embeddable Gateway & Examples** | `src/core.ts`, `examples/*.ts` | Embed `AuthorizationGateway` or run local MCP / synthetic proxy examples | Synthetic labels |
| **Scripted Replay Dashboard** | `npm start` or [hosted demo](https://mcp-agentfirewall.vercel.app/) | Inspect allow/deny decisions, provenance markers, and adapter effects | Offline synthetic replays |

See [clean-install verification results](docs/execution/test_evidence.md#v06-installed-cli) for measured v0.6 CLI checks and [docs/PRODUCT.md](docs/PRODUCT.md) for confirmed product rules.

---

## Features and Scope Boundaries
### Codex CLI pilot

The controlled Linux pilot used AgentFirewall to supply approved context to Codex CLI, which implemented and tested a feature in a separate workspace. Its acceptance covers the tested host profile, synthetic resources, and operator-reviewed restart. The example above uses generic MCP configuration. [Pilot closeout](docs/execution/pilot/AF-2/closeout.md)

### Implemented

- **Linux filesystem CLI (`v0.6.0`):** Installable from a local npm tarball with `validate`, `doctor`, and `serve` subcommands over stdio.
- **Offline policy validation:** `validate` reads the bounded JSON policy file (`<= 256 KiB`), checks strict JSON syntax, rejects explicit `..` root components before normalization, and validates resource mappings and grants without touching configured roots, files, or executables.
- **Strict root and file verification:** Walks from `/` through the configured root requiring searchable, symlink-free directories; captures root device and inode as `BigInt`s at startup; rejects symlinks, multiply linked files, non-regular files, and files or returned UTF-8 text exceeding `4,096` bytes.
- **Session-scoped root invalidation:** A granted read detecting an invalid hierarchy or changed root device/inode permanently closes admission (even under concurrent cancellation), drains waiters, and closes the upstream. Mapped-file failures alone leave the session usable.
- **Canonical MCP proxy:** Advertises only `files.read` (or configured tool), checks fresh upstream discovery at startup and before each authorized forward, validates agreement between returned text and structured output, never automatically retries interrupted sends, and cleans up child processes on failure.
- **Embeddable authorization core:** `AuthorizationGateway` and `defineTool` with per-run isolation, immediate release semantics, bounded in-memory journals, and separate authorization/execution records.
- **Scripted replay dashboard and API:** Local `node:http` server (with a Vercel-compatible default export) serving `web/` and `POST /api/replays`, returning schema v1 reports matching downloaded JSON.

### Out of Scope / Not Implemented

- General-purpose sandboxing, arbitrary-code confinement, or enforcement over direct filesystem/shell access.
- Atomic, race-free filesystem isolation (the upstream opens paths in a separate process; MCP wire counts are not OS-level file-open evidence).
- General-purpose prompt-injection detection or live-model evaluation.
- Live policy reloading (restart the process to apply edits) or durable audit log storage (evidence lives in bounded in-memory buffers).
- Remote multi-tenant access, identity, or public npm package distribution.

See [docs/ROADMAP.md](docs/ROADMAP.md) for open decisions and proposed improvements.

---

## Demo

Explore the scripted replay dashboard online: **[mcp-agentfirewall.vercel.app](https://mcp-agentfirewall.vercel.app/)**.

No screenshots or GIFs are committed in this repository; run the dashboard [locally](#run-locally) or open the hosted link above to inspect live replays.

<details>
<summary>Troubleshooting hosted demo runtime errors</summary>

If Vercel returns `500 FUNCTION_INVOCATION_FAILED`, look up the request ID from the error page in the deployment's runtime logs. The deployment loads the default `http.Server` export from [`src/server.ts`](src/server.ts). See the [Vercel verification results](docs/execution/test_evidence.md#vercel-entry-point).

</details>

### Walkthrough

```mermaid
flowchart LR
  Runner["Scripted Runner"] -->|"Tool proposal"| Gateway{"AgentFirewall"}
  Gateway -->|"Granted"| Adapter["Tool Adapter"]
  Adapter --> Sink["Approved Sink"]
  Gateway -.->|"Denied (Zero dispatch)"| Audit["Decision Trail & Telemetry"]
```

1. Select **Benign document** and click **Run replay**. The read and publish calls execute, and the approved `team-review` sink receives one summary.
2. Select **Suspicious document** and run it. The source document highlights `FIXTURE_INJECTION_SIGNAL`, a deterministic marker linked to the document read.
3. In **Decision trail**, inspect the private-record read and publish to `external-inbox`. Both show `RESOURCE_NOT_GRANTED` and **Never dispatched**. **Adapter evidence** shows zero private-record calls, zero publish calls, and zero sink writes.
4. Click **Download JSON** for the same versioned report returned by `POST /api/replays`.

The demo covers two independent authorization decisions under replay. The marked span demonstrates how the interface links a signal to its source. General-purpose injection detection, live-model behavior, and end-to-end exfiltration prevention are outside the demonstrated coverage.

---

## Tech Stack

| Layer | Technology | Version / Notes |
| --- | --- | --- |
| **Host runtime** | Node.js | `>=22.18.0` (verified on `22.18.0` and `22.23.x`; see [CI](.github/workflows/ci.yml)) |
| **Upstream runtime** | Node.js | `24.x` (separate Linux executable for the verified filesystem server) |
| **Language & build** | TypeScript | `7.0.2` (strict ESM, `NodeNext`, `erasableSyntaxOnly`, `tsc -p tsconfig.build.json`) |
| **MCP SDK** | `@modelcontextprotocol/client` / `server` | `2.5.0` |
| **Verified upstream** | `@modelcontextprotocol/server-filesystem` | `2.5.0` (separate lockfile under `checks/filesystem/`) |
| **Policy parser** | `jsonc-parser` | `3.3.1` (configured with comments and trailing commas disallowed) |
| **Web dashboard** | HTML, CSS, ES modules (`web/`) | Served via `node:http` (loopback listener + Vercel default export) |
| **Testing & QA** | `node:test`, Playwright Chromium | Playwright `1.66.0`, `@types/node` `^26.6.12` |
| **CI & supply chain** | GitHub Actions | `verify`, `minimum-runtime` (`22.18.0`), Gitleaks `8.30.1`, CodeQL, `npm audit`, CycloneDX SBOM |

---

## Architecture

### Filesystem CLI and MCP Proxy Flow

```mermaid
flowchart LR
  Host["MCP Host"] -->|"files.read (logical fileId)"| Session["MCP Session (src/session.ts)"]
  Policy["Operator Policy (src/policy.ts)"] -.->|"Loaded once at startup"| Session
  Session --> Gateway{"AuthorizationGateway.invoke"}
  Gateway -->|"Denied (0 probes, 0 sends)"| Denied["RESOURCE_NOT_GRANTED"]
  Gateway -->|"Granted"| Adapter["Filesystem Adapter (src/filesystem.ts)"]
  Adapter -->|"Root + file check & fresh discovery"| Proxy["MCP Proxy (src/proxy.ts)"]
  Proxy -->|"read_text_file (canonical path)"| Upstream["server-filesystem 2.5.0 (Node 24)"]
  Upstream --> Root["Operator-Controlled Root"]
```

For each `files.read`, the gateway matches the logical ID against the run's grant **before** any request-time filesystem probe. On an authorized call, the proxy verifies fresh upstream discovery, consumes a single-use send callback, and synchronously rechecks the root hierarchy, original `(dev, ino)` snapshot, and mapped file immediately before sending—with cancellation and deadline checks on both sides.

### Core Module Responsibilities

| Module | Responsibility |
| --- | --- |
| [`src/cli.ts`](src/cli.ts) | `validate`, `doctor`, and `serve` entry point; bounds policy reads, verifies upstream package `2.5.0` and Node `24.x`, manages stdio lifecycle and shutdown. |
| [`src/policy.ts`](src/policy.ts) | Strict JSON policy parser (`jsonc-parser`), key/depth/prototype checks, path and resource limits, grant deduplication. |
| [`src/root.ts`](src/root.ts) | Walks from `/` through the root requiring searchable, link-free directories and matching original `(dev, ino)` `BigInt` snapshots. |
| [`src/filesystem.ts`](src/filesystem.ts) | Logical-ID mapping, containment/symlink/link-count/type/size checks, and bounded UTF-8 text + structured result validation against [`src/read-contract.json`](src/read-contract.json). |
| [`src/proxy.ts`](src/proxy.ts) | Upstream child lifecycle, minimal sanitized child environment, schema comparison against discovery, serialized queueing, single-use send boundary, and forwarding evidence. |
| [`src/session.ts`](src/session.ts) | Exposes only the configured MCP tool, enforces outstanding call capacity (`17`), passes cancellation signals, and maps outcomes to MCP responses. |
| [`src/core.ts`](src/core.ts) | Reusable `AuthorizationGateway`, `defineTool`, and `AdmissionError`; sole tool-dispatch entry point with per-run grants, journals, and release semantics. |
| [`src/contracts.ts`](src/contracts.ts) | Shared TypeScript types for tool calls, decisions, reasons, execution outcomes, replay reports, and `hasExactKeys`. |
| [`src/gateway.ts`](src/gateway.ts) | Demo replay gateway wiring synthetic fixture tools and observed adapter activity ledger onto `AuthorizationGateway`. |
| [`src/fixtures.ts`](src/fixtures.ts) | Synthetic benign/suspicious documents, deterministic marker span, canary record, and in-memory fixture store. |
| [`src/replay.ts`](src/replay.ts) | Scripted replay runner producing schema v1 `ReplayReport` objects and releasing runs in `finally`. |
| [`src/server.ts`](src/server.ts) | `node:http` server serving `web/` assets and `POST /api/replays`; exports default `http.Server` for Vercel and binds `127.0.0.1:3000` when run directly. |

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the full threat model, replay architecture diagram, and public report v1 contract.

---

## Prerequisites

| Workflow | Requirements |
| --- | --- |
| **Source, gateway, dashboard** | Node.js `>=22.18.0` and `npm` |
| **Installed Linux filesystem CLI** | Linux, Node.js `>=22.18.0` for AgentFirewall, and a separate Node.js `24.x` executable for `@modelcontextprotocol/server-filesystem@2.5.0` |
| **Linux integration checks** | Unprivileged Linux user (`UID != 0`), searchable link-free temporary directory, `NODE24_BIN` set to an absolute Node 24 path |
| **Browser checks** | Playwright Chromium (`npx playwright install chromium`) |

---

## Install the filesystem CLI on Linux

The CLI runs on Node 22.18 or later. The verified upstream uses Node 24.x.

1. **Build and pack the CLI tarball** from the source checkout:

   ```sh
   npm ci
   npm pack
   ```

   This produces `agent-firewall-0.6.0.tgz` (the `prepack` script runs `npm run build` into `dist/`).

2. **Install the tarball in a separate consumer project** (production dependencies only):

   ```sh
   npm install --omit=dev /absolute/path/to/agent-firewall-0.6.0.tgz
   ```

3. **Install the upstream separately using Node 24** in its own project:

   ```sh
   npm install --save-exact @modelcontextprotocol/server-filesystem@2.5.0
   ```

   Keep its lockfile for subsequent installs. When upgrading from `2.4.1`, update the CLI and upstream together, and update the policy's `upstream.entry` if the install path changes.

4. **Create a trusted policy and test files.** Place a local `firewall.json` next to a `documents/` directory containing small regular files named `approved.txt` and `restricted.txt`. Replace the two absolute paths with your Node 24 executable and installed upstream entry point:

   ```json
   {
     "version": 1,
     "mapping": "filesystem.read.v1",
     "upstream": {
       "node": "/absolute/path/to/node24",
       "entry": "/absolute/upstream/node_modules/@modelcontextprotocol/server-filesystem/dist/index.js"
     },
     "root": "./documents",
     "resources": {
       "public-document": "approved.txt",
       "private-document": "restricted.txt"
     },
     "grants": {
       "files.read": ["public-document"]
     }
   }
   ```

5. **Validate and diagnose** from the consumer project:

   ```sh
   ./node_modules/.bin/agentfirewall validate --config /absolute/path/to/firewall.json
   ./node_modules/.bin/agentfirewall doctor --config /absolute/path/to/firewall.json
   ```

   `validate` reads the configuration file and checks its syntax, paths, and grants offline—it does not inspect the root, mapped files, upstream executable, or upstream installation, or run any configured program. Both `doctor` and `serve` check the filesystem, execute the operator-configured programs, and verify discovery. Use only configurations and executables you trust. Both the file and returned text must fit within `4,096` bytes; mapped files must be regular, singly linked, and reachable without symlinks.

6. **Configure an MCP host.** For hosts accepting an `mcpServers` JSON configuration, use absolute paths:

   ```json
   {
     "mcpServers": {
       "agentfirewall": {
         "command": "/absolute/consumer/node_modules/.bin/agentfirewall",
         "args": ["serve", "--config", "/absolute/path/to/firewall.json"]
       }
     }
   }
   ```

   Use a host that initializes the stdio session with legacy MCP revision `2025-11-25`. Call `files.read` with `{"fileId":"public-document"}` for an allowed read. Requesting `private-document` (or an unknown ID) returns `RESOURCE_NOT_GRANTED`. Restart the server to apply policy edits.

### CLI Subcommands and Exit Codes

| Command | Behavior |
| --- | --- |
| `agentfirewall validate --config <file>` | Offline check of JSON structure, path rules, resource mappings, and grants. Launches no programs and probes no roots/files. |
| `agentfirewall doctor --config <file>` | Checks root/hierarchy, upstream manifest (`2.5.0`), Node `24.x`, mapped files, and live discovery. Never invokes upstream tools. |
| `agentfirewall serve --config <file>` | Performs startup checks, loads policy once, and serves `files.read` over stdio. Closes on input EOF, `SIGINT`/`SIGTERM`, or transport failure. |

Exit codes: `0` for success, `1` for policy or runtime failure, and `2` for invalid command usage.

---

## Configuration

### Policy Limits and Bounds

Enforced by [`src/policy.ts`](src/policy.ts), [`src/filesystem.ts`](src/filesystem.ts), [`src/proxy.ts`](src/proxy.ts), [`src/session.ts`](src/session.ts), and documented in [docs/standards/api_rules.md](docs/standards/api_rules.md):

| Setting | Limit / Rule |
| --- | --- |
| Policy JSON size & syntax | `<= 256 KiB`, strict JSON (no comments, trailing commas, duplicate keys, or `__proto__`/`prototype`/`constructor`), max nesting depth `8` |
| `upstream.node` / `upstream.entry` | Absolute paths without null bytes; runtime must be Node `24.x` and `@modelcontextprotocol/server-filesystem@2.5.0` |
| `root` | Absolute or relative to config file; explicit `..` components rejected offline; all components from `/` must be searchable, link-free directories |
| `resources` | `<= 1,024` entries; logical IDs match `^[A-Za-z0-9_-]{1,128}$`; unique relative file paths without `\`, drive prefixes, `.`, or `..` |
| `grants["files.read"]` | `<= 1,024` raw entries (duplicates count toward the limit and deduplicate to one grant); every ID must exist in `resources` |
| File & returned text | Regular, singly linked and symlink-free file up to `4,096` bytes. Returned text must be well-formed Unicode, fit in `4,096` UTF-8 bytes and agree with `structuredContent.content`. |
| Downstream stdio | `1 MiB` aggregate framed input awaiting dispatch, `32` outstanding protocol requests, `32` pending output frames and `1 MiB` pending output. One write at a time with a `5 s` no-progress deadline. |
| Tool handlers & proxy | `17` outstanding tool handlers (`SESSION_BUSY`), `1` active upstream operation and `16` waiters, `5 s` SDK and separate `10 s` wait and active budgets, `1 MiB` upstream stdio read buffer. |
| In-memory evidence | `2,048` retained journal events, `1,024` retained proxy operations |

### Environment Variables

- **CLI and dashboard server:** Require **no** runtime environment variables. Policy is supplied solely via `--config <file>`. `cli.ts` clears the environment when checking `upstream.node --version`, and `src/proxy.ts` passes a minimal fixed environment (`PATH`, `HOME`, `SHELL`, `TERM`, `USER`, `LOGNAME`) to the upstream child.
- **Linux verification harnesses only:** `NODE24_BIN` must be set to the absolute path of a Node 24 executable when running `npm run test:filesystem` or `npm run test:cli`.

### Migrating an existing filesystem policy

> [!WARNING]
> **Breaking change for linked roots and parent traversal.** The configured root and all its ancestors must be searchable directories with no symlinks. An explicit `..` component in `root` fails offline validation. Absolute paths and paths relative to the configuration file remain supported.

1. Identify the intended physical directory and verify its ownership and access permissions, including every ancestor.
2. Set `root` to a direct, link-free path without `..` components. Use an absolute path if the configuration directory itself is reached through a link.
3. Run `validate` and `doctor` above, then restart the MCP server and reconnect the host.

Keep the hierarchy under operator control during startup and reads. A granted read that detects an invalid hierarchy or changed root device or inode permanently invalidates the authorization run; restoring the path cannot revive that run. Replacing a regular mapped file between calls is supported after fresh checks. Because the upstream opens files separately, validation cannot prevent all races—see [secure Linux deployment](#secure-linux-deployment).

---

## Usage

### Codex CLI pilot

The controlled Linux pilot ([AF-2 closeout](docs/execution/pilot/AF-2/closeout.md)) used AgentFirewall to supply approved context to Codex CLI, which implemented and tested a feature in a separate workspace. Its acceptance covers the tested host profile, synthetic resources, and operator-reviewed restart. The generic `mcpServers` snippet above is not Codex-specific.

For the pilot, disable automatic relaunch and verify that it stays disabled. After a root identity failure, the operator must review the intended directory, ownership, and policy before manually restarting and reconnecting. A new process captures a fresh root identity and cannot enforce this review itself.

### Embed the authorization gateway

The embedding example runs from the source checkout (the local tarball packages the CLI). Run:

```sh
node examples/labels.ts
```

This defines a custom tool that authorizes an alias for one label and denies access to another. Import `AuthorizationGateway` and `defineTool` from [`src/core.ts`](src/core.ts):

- Register tools at construction; duplicate registrations and unknown grant tool names throw configuration errors.
- Create each run with a host-owned map of tool names to canonical resource IDs. Empty grants authorize nothing.
- Keep validators and resolvers as trusted pre-authorization callbacks: validate exact argument shapes, separate the selector from a structured-cloneable payload, and resolve using metadata only.
- Perform protected reads and writes exclusively inside the adapter, selecting the resource only by its authorized canonical ID. Keep tool names and canonical IDs suitable for the journal.
- Use `journal(runId)` for a snapshot of decisions and execution outcomes while the run is active. Calling `release(runId)` closes admission immediately (including pending resolution); an already-entered adapter may finish. Calling release again is safe.

### Connect a local MCP host

From the repository root after `npm ci`, generate an `mcpServers` configuration pointing to [`examples/mcp-server.ts`](examples/mcp-server.ts):

```sh
node -e 'console.log(JSON.stringify({mcpServers:{agentfirewall:{command:process.execPath,args:[require("node:path").resolve("examples/mcp-server.ts")]}}},null,2))'
```

The host launches the same stdio entry point as `node examples/mcp-server.ts`. Discover `labels.read` and call it with `{"label":"ready"}` to receive `Ready`. Calling with `{"label":"label-2"}` returns the tool error `RESOURCE_NOT_GRANTED`. Each connection owns one server-configured run over synthetic labels; closing the connection releases it.

### Run the local authorization proxy

From the repository root after `npm ci`, generate an `mcpServers` configuration pointing to [`examples/proxy.ts`](examples/proxy.ts):

```sh
node -e 'console.log(JSON.stringify({mcpServers:{agentfirewall:{command:process.execPath,args:[require("node:path").resolve("examples/proxy.ts")]}}},null,2))'
```

Each connection launches a separate synthetic label store over stdio. [`examples/proxy-session.ts`](examples/proxy-session.ts) fixes its executable, selected tool, schema, aliases, and grant. Discovery exposes only `labels.read`: calling with `{"label":"ready"}` forwards `lookup({"id":"label-1"})`, and calling with `{"label":"label-2"}` returns `RESOURCE_NOT_GRANTED`.

The proxy checks fresh discovery at startup and before each authorized forward. A mismatch invalidates the session and requires reconnecting. Matching descriptors prove advertised compatibility only—the host trusts the upstream executable and implementation. Cross-process verification recorded three discoveries and two upstream executions (both for canonical ID `label-1`) for an allow–deny–allow sequence with additional rejected inputs. Interrupted calls are never retried; after a send attempt, connection loss leaves the upstream effect unknown.

### Run locally

Requires Node.js `>=22.18.0`. The [December 11, 2026 baseline](docs/execution/test_evidence.md#december-11-2026-technical-baseline) covers type checking, tests, and CLI compilation on `22.18.0` and the full suite on `22.23.4`.

```sh
npm ci
npm test
npm start
```

Open `http://127.0.0.1:3000`. Replays use synthetic data and run offline after setup.

You can also call the local replay API directly (`POST /api/replays`, max `1,024`-byte JSON body, up to `16` concurrent replays; full contract in [docs/standards/api_rules.md](docs/standards/api_rules.md#local-http)):

```sh
curl -sS -X POST http://127.0.0.1:3000/api/replays \
  -H 'Content-Type: application/json' \
  -d '{"scenarioId":"suspicious"}'
```

---

## Testing and Verification

| Command | Purpose |
| --- | --- |
| `npm run check` | TypeScript type check without emission (`tsc --noEmit`) |
| `npm test` | Type check followed by the Node regression suite (`node --test`) |
| `npm run build` | Compile the CLI into `dist/` (`tsc -p tsconfig.build.json`) |
| `npm pack` | Run `prepack` build and create `agent-firewall-0.6.0.tgz` |
| `node --expose-gc checks/retention.mjs` | Journal and proxy memory retention checks |
| `npx playwright install chromium && npm run test:browser` | Dashboard replay flows, API/download parity, redaction, and mobile layout |
| `NODE24_BIN=... npm run test:filesystem` | Linux integration against locked `@modelcontextprotocol/server-filesystem@2.5.0` |
| `NODE24_BIN=... npm run test:cli` | Build, pack, production-only install, and CLI lifecycle verification |
| `npm audit --audit-level=high` | Dependency audit (mirrors CI gate; run with `--prefix checks/filesystem` for fixture) |

See [docs/standards/testing.md](docs/standards/testing.md) for the full Linux verification and `minimum-runtime` (`22.18.0`) procedures, and [`.github/workflows/ci.yml`](.github/workflows/ci.yml) for the CI pipeline.

### Verify the filesystem integration on Linux

Run these checks from the repository root as an unprivileged user (`UID != 0`) with a searchable, link-free temporary directory. Use Node `22.18+` for the gateway and set `NODE24_BIN` to the absolute path of a separate Node 24 executable:

```sh
npm ci
"$NODE24_BIN" "$(realpath "$(command -v npm)")" ci --prefix checks/filesystem
NODE24_BIN="$NODE24_BIN" npm run test:filesystem
NODE24_BIN="$NODE24_BIN" npm run test:cli
```

- **`test:cli`** builds, packs, and installs the CLI into a temporary consumer project with `--omit=dev`. It verifies offline validation (zero subprocess launches), discovery-only diagnostics, policy edits across restart, empty grants, and child cleanup.
- **`test:filesystem`** starts the locked filesystem server `2.5.0` with a temporary root, read-only mode, and confined roots. Both control files are readable directly; through the proxy, only the granted logical file ID is readable. A separate stdio observer counts forwarded tool requests and correlates responses without recording file contents.
- **Measured boundary:** The grant identifies a location in a harness-controlled tree. Replacing a regular file between calls remains eligible after fresh metadata checks. The fixture excludes symlinks, multiply linked files, non-regular files, and files over `4,096` bytes; returned UTF-8 text is checked separately. Because the upstream opens the path in its own process, these checks measure MCP messages—not OS file opens.

See the [filesystem server 2.4.3 verification results](docs/execution/test_evidence.md#filesystem-server-243-compatibility).

---

## Project Structure

```text
.
├── .github/
│   ├── dependabot.yml        # Automated dependency updates
│   └── workflows/ci.yml      # CI: verify, minimum-runtime (22.18.0), secrets, CodeQL
├── src/                      # Core runtime, CLI, proxy, policy, replay server
│   ├── cli.ts                # agentfirewall CLI (validate, doctor, serve)
│   ├── core.ts               # AuthorizationGateway, defineTool, AdmissionError
│   ├── contracts.ts          # Shared types, reasons, report schema, hasExactKeys
│   ├── policy.ts             # Strict JSON policy loader and bounds
│   ├── root.ts               # Searchable, link-free root walk and (dev, ino) checks
│   ├── filesystem.ts         # Logical-to-path mapping and bounded text validation
│   ├── read-contract.json    # Pinned upstream read_text_file input/output schemas
│   ├── proxy.ts              # MCP proxy, discovery comparison, queueing, send guard
│   ├── session.ts            # MCP server wrapper, capacity limit, error mapping
│   ├── gateway.ts            # Demo replay gateway with adapter activity ledger
│   ├── fixtures.ts           # Synthetic documents, canary record, fixture store
│   ├── replay.ts             # Scripted replay runner producing schema v1 reports
│   └── server.ts             # HTTP server (loopback listener + Vercel default export)
├── web/                      # Single-page dashboard (index.html, app.js, style.css)
├── examples/                 # Direct gateway, native MCP, and synthetic proxy examples
├── test/                     # Node regression tests (*.test.ts)
├── checks/                   # Verification harnesses
│   ├── browser.mjs           # Playwright dashboard, download parity, mobile checks
│   ├── installed-cli.mjs     # Tarball pack, production-only install, CLI lifecycle
│   ├── retention.mjs         # Journal and proxy memory retention checks
│   ├── proxy/                # Synthetic proxy harness helpers
│   └── filesystem/           # Separate lockfile for server-filesystem 2.5.0 & observer
├── docs/                     # Product rules, architecture, API contracts, evidence
│   ├── PRODUCT.md            # Supported behavior and confirmed authorization rules
│   ├── ARCHITECTURE.md       # Threat model, diagrams, and report v1 spec
│   ├── ROADMAP.md            # Implemented milestones, open decisions, proposals
│   ├── TECHNICAL_DEBT.md     # Tracked operational risks and maintenance notes
│   ├── TECHNICAL_BASELINE.md # Baseline verification snapshot
│   ├── standards/            # api_rules.md, conventions.md, testing.md
│   └── execution/            # test_evidence.md, pilot/AF-2/, task logs
├── artifacts/                # Retained AF-3 verification and local 0.6.0 delivery records
├── AGENTS.md                 # Repository security invariants and workflow guidelines
├── SECURITY.md               # Vulnerability reporting instructions
├── LICENSE                   # Apache License 2.0
├── package.json              # Package metadata, scripts, dependencies, bin entry
├── tsconfig.json             # Strict TypeScript checking configuration
└── tsconfig.build.json       # CLI build configuration (emits dist/)
```

> **Delivery status note:** `artifacts/AF-3-delivery-0.6.0/delivery.md` records the local owner handoff for `0.6.0`; external onboarding validation is pending and any public GitHub prerelease is deferred until that validation completes.

---

## Security and Deployment

### Secure Linux deployment

- Protect the policy file, Node executables, upstream installation, working directory, and every directory component of the mapped tree against modification by untrusted users.
- Run the service under a dedicated low-privilege account.
- Restrict direct upstream access, independent filesystem tools, and shell access separately—AgentFirewall only mediates calls routed through it.
- `doctor` executes the configured runtime and verifies discovery compatibility; secure installation and ownership are required to trust its behavior.
- Request-time filesystem metadata checks occur after the logical grant match, so response timing can differ between denied and granted IDs. The operator must still control the tree while the upstream opens the file.

For vulnerability reporting and dependency exception policy, see [SECURITY.md](SECURITY.md) (note that GitHub private vulnerability reporting was disabled when checked on December 5, 2026; request a private contact method from the maintainer before sharing sensitive details). For full threat-model boundaries and session limits, see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/standards/api_rules.md](docs/standards/api_rules.md).

---

## Contributing

This repository does not currently ship a separate `CONTRIBUTING.md`. Before proposing changes, read:

- [AGENTS.md](AGENTS.md) — non-negotiable security invariants, engineering workflow, and verification matrix.
- [docs/standards/conventions.md](docs/standards/conventions.md) — code, contract, and documentation conventions.
- [docs/standards/testing.md](docs/standards/testing.md) — required verification commands per changed boundary.

---

## License

Licensed under the [Apache License, Version 2.0](LICENSE).

*(Note: `package.json` does not currently declare a `"license"` field, and the appendix copyright boilerplate in `LICENSE` retains placeholder brackets `[yyyy] [name of copyright owner]`.)*
