# Architecture and threat model

## Shared authorization path

The installed CLI and the replay server are separate Node.js entry points. Both route proposals through [`AuthorizationGateway.invoke`](../src/core.ts). The host registers trusted callbacks with `defineTool` and creates a run with a UUID and a private snapshot of its grants. There is no database or application-level user login. The CLI relies on the operator controlling the process and its stdio connection.

1. Validate the proposal, separate the selector and clone the payload. Resolve the selector using metadata only.
2. After resolution, check cancellation, run admission and the exact tool and resource grant. A denied call never enters an adapter.
3. Record an allow decision before passing the canonical ID and prepared payload to the adapter. Record the execution outcome separately, referencing the decision sequence.

Grants and journals live in memory. Release removes the run from the registry immediately. An already-entered adapter may finish. The [bounded histories](standards/api_rules.md#bounded-session-evidence) can evict a decision before its execution finishes. The CLI has no durable audit store.

## Filesystem CLI and MCP proxy

| Module | Responsibility |
| --- | --- |
| [CLI](../src/cli.ts) and [policy](../src/policy.ts) | Read bounded JSON, validate configuration, check prerequisites and manage stdio startup and shutdown. |
| [Session](../src/session.ts) | Advertise the selected tool, limit outstanding calls, pass cancellation to the gateway and translate results into MCP responses. |
| [Stdio](../src/stdio.ts) | Bound downstream framing, protocol admission and pending writes. Close transport and session admission on budget or stream failure. |
| [Proxy](../src/proxy.ts) | Manage the upstream child, compare discovery schemas, serialize forwarding and track attempts and responses. |
| [Filesystem](../src/filesystem.ts) | Resolve logical IDs, check mapped locations and validate returned text against the [selected contract](../src/read-contract.json). |

The installed CLI loads the operator’s policy once. Changes take effect on restart. Offline validation checks its structure, paths and grants. Both `doctor` and `serve` verify the configured executable, package identity, mapped files and live upstream descriptor. Diagnostics close the connection after discovery. Serving retains a run with its own grant and upstream stdio client.

The [root validator](../src/root.ts) walks the absolute path from `/` with non-following metadata checks, requires searchable directories and verifies canonical path agreement. The CLI captures the root's device and inode as BigInts before running even the Node version check. Both AgentFirewall and the upstream use this absolute path. The original snapshot is checked again before mapped-file preflight (including ungranted locations), immediately before connecting and after successful discovery. A startup failure closes any initialized upstream.

The installed stdio service checks original `files.read` arguments before SDK normalization. The gateway still checks logical ID and exact grant before request-time filesystem inspection. Unknown and ungranted IDs both return `RESOURCE_NOT_GRANTED` with zero filesystem probes or protected forwards. An authorized adapter verifies fresh discovery. The upstream transport consumes its single-use callback before invoking it. That callback synchronously validates the hierarchy, original root identity and mapped file, checking cancellation and deadlines on both sides of validation. There is no intervening await before the protected send. The proxy verifies the decoded text is well-formed Unicode, agrees with the structured result and fits the byte limit. The original file encoding depends on upstream decoding.

The installed transport admits legacy MCP `2025-11-25` only. It permits pings during startup and waits for successful initialization before forwarding tool requests or notifications. It rejects other negotiation requests locally, and discards messages with no recipient before charging them to the pending-input budget. With these admission rules, every message passed to the SDK is consumed by the legacy channel or receives a reply. Downstream accounting covers pending framed input ahead of the SDK channel, outstanding protocol requests and pending response frames. It waits for each output write to finish before submitting the next. On exceeded budgets or stalled output, it closes admission, drops queued work and closes the upstream without retrying uncertain sends. The [API limits](standards/api_rules.md#bounded-session-evidence) define the configured ceilings and ordinary handler saturation behavior.

The invocation records validation failure locally so an SDK error or concurrent cancellation cannot mask a detected root failure. Root failure blocks the send, releases admission, drains waiting work and shuts down the upstream. Restoring the path does not revive the session. An invalid mapped file alone fails that execution and permits later calls. A failed or interrupted send can leave the upstream effect unknown and is never retried automatically.

Invalidation ends authorization and closes the upstream. The CLI process and downstream MCP connection can remain open. The [root mutation checks](../checks/filesystem/roots.ts) observe `INTERNAL_ERROR` on a later request through that connection. Starting a new process captures a fresh root snapshot. No approved identity persists across restarts.

A descriptor mismatch invalidates the session and requires reconnection. Matching schemas establish advertised compatibility only. The proxy records a response before validating its contents, so a response count alone cannot establish a successful read.

The operator controls the policy, executables and filesystem hierarchy throughout startup and reads. Untrusted processes must be unable to modify the tree during execution. The upstream executable and implementation are trusted. A regular mapped file can be replaced between calls. Replacing an ancestor with a valid directory is permitted when the original root identity and file restrictions hold.

Device and inode comparisons detect replacements but identifiers can be reused. Validation is not atomic with process launch or the upstream's separate file open. This leaves time-of-check/time-of-use races and supplies no kernel-enforced isolation. Direct filesystem access is outside this gateway. The observer counts MCP requests and responses only.

## Intended Codex CLI pilot

This diagram describes the [pilot objective](PRODUCT.md#confirmed-pilot-objectives). AF-2 verified the workflow on one controlled Linux Codex CLI setup with synthetic resources. [Pilot closeout](execution/pilot/AF-2/closeout.md)

```mermaid
flowchart TD
    Operator["Trusted operator"] --> Policy["Policy and grants"]
    Policy --> Firewall["AgentFirewall"]
    Codex["Codex CLI"] -->|"files.read by logical ID"| Firewall
    Firewall -->|"Authorized read_text_file"| Upstream["Filesystem MCP server"]
    Upstream --> Context["Protected context directory"]
    Codex -->|"Host-controlled edits and tests"| Workspace["Development workspace"]
```

Separate directories organize the workflow. The host must enforce restrictions on direct access. AF-2 verified a scoped Codex permission profile for the tested files and commands. The operator and host remain responsible for preventing automatic relaunch and reviewing a changed root before restart. Host controls for broader use remain an [open decision](ROADMAP.md#open-decisions).

## Replay dashboard architecture

```mermaid
flowchart LR
    UI["Dashboard"] -->|"Scenario ID"| HTTP["POST /api/replays"]
    HTTP --> Replay["Scripted runner"]
    Replay -->|"Proposed tool call"| Gateway["Gateway invoke"]
    Grant["Server-owned run grant"] --> Gateway
    Catalog["Fixture metadata"] --> Gateway
    Gateway -->|Decision before dispatch| Journal["Run event journal"]
    Gateway -->|Allow| Adapter["Private adapter registry"]
    Adapter -->|Entry and write counts| Ledger["Run adapter activity"]
    Adapter -->|Result or error| Gateway
    Gateway -->|Execution outcome| Journal
    Journal --> Report["Versioned public report"]
    Ledger --> Report
    Report --> UI
```

[`server.ts`](../src/server.ts) accepts a scenario ID. [`replay.ts`](../src/replay.ts) orchestrates calls through the demo [gateway](../src/gateway.ts), which registers [fixture](../src/fixtures.ts) adapters with the shared core. The runner combines journal events with observed activity into a [typed report](../src/contracts.ts) and releases the run in `finally`. The [browser](../web/app.js) renders and downloads the same response.

## HTTP entry point

Vercel imports the default `http.Server` export from `src/server.ts` to serve the dashboard, its assets, and `POST /api/replays`. The module starts its own listener only when executed directly. Running `npm start` uses that path and binds the server to `127.0.0.1:3000`.

## Replay trust boundary

The replay host creates each run and fixes its grant. Treat proposed tool names, arguments, and document content as untrusted data. The server resolves resource IDs against fixture metadata and checks an exact operation-and-ID permission. The runner cannot supply a grant in a tool call. The HTTP interface accepts only one of two predefined scenario IDs.

The report includes reviewed public document text and fixture identifiers. It omits tool arguments, protected record contents, sink payloads, and raw errors. Read and publish effects originate from adapter activity rather than authorization decisions. The report and exported JSON describe the same run.

The boundary assumes a trusted application process, runner implementation, and fixture store. It governs proposed tool calls routed through `invoke`. Arbitrary code running inside the Node process, direct access to local files, and text output from a live model are outside its enforcement boundary. The sink is held in memory for each replay.

## Public report v1

- `schemaVersion` is `1`, `scenarioId` identifies the replay, and `runId` is a server-generated UUID. The server releases in-memory run state after constructing the report.
- `events` are ordered by one-based `sequence`. Execution events reference their authorization event by `decisionSequence`. Document and signal events reference the authorization event for the read by `readSequence`. Signal offsets index UTF-16 code units, with an exclusive end.
- `adapterEffects` lists observed invocations and writes by fixture ID. IDs with zero activity are omitted from these lists.
- `invariants` names each expected check and includes the resource ID, expected count, observed count, and pass status. The counts come from `adapterEffects`, with missing entries treated as zero.

See the [HTTP contract and tool decisions](standards/api_rules.md).
