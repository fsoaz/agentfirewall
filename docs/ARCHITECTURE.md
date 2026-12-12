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
| [Proxy](../src/proxy.ts) | Manage the upstream child, compare discovery schemas, serialize forwarding and track attempts and responses. |
| [Filesystem](../src/filesystem.ts) | Resolve logical IDs, check mapped locations and validate returned text against the [selected contract](../src/read-contract.json). |

The installed CLI loads the operator’s policy once. Offline validation checks its structure, paths and grants. Both `doctor` and `serve` verify the configured executable, package identity, mapped files and live upstream descriptor. Diagnostics close the connection after discovery. Serving retains a run with its own grant and upstream stdio client.

Before starting the upstream, `doctor` and `serve` check every mapped location, including those outside the grant. The proxy resolves the root with `realpathSync` and checks for symlinks beneath that resolved directory. Whether to reject links in the configured root itself is [undecided](ROADMAP.md#open-decisions).

For each `files.read` request, the gateway checks the logical ID against the grant before request-time filesystem metadata checks. The session returns `RESOURCE_NOT_GRANTED` for both unknown and ungranted logical IDs. The authorized adapter verifies fresh discovery and rechecks the mapped location. If both checks pass and the call remains active, it sends one `read_text_file` request with the canonical path. It checks the text and structured result agree and returns bounded text. A failed or interrupted send can leave the upstream effect unknown. The proxy never retries it automatically.

A descriptor mismatch invalidates the session and requires reconnection. Matching schemas establish advertised compatibility only. The proxy records a response before validating its contents, so a response count alone cannot establish a successful read.

The operator controls the policy, executables, and filesystem tree during reads. File replacement between calls is supported after fresh checks. The upstream opens the path in another process. The verification observer counts MCP requests and responses at that boundary.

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
