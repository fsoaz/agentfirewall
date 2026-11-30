# Architecture and threat model

## Filesystem CLI and MCP proxy

The installed CLI loads the operator’s policy once. Offline validation checks its structure, paths and grants. Both `doctor` and `serve` verify the configured executable, package identity, mapped files and live upstream descriptor. Diagnostics close the connection after discovery. Serving retains a run with its own grant and upstream stdio client.

For each `files.read` request, the gateway validates the file ID and checks its grant. The adapter verifies fresh discovery, rechecks the mapped location, and sends one upstream request with the canonical path. It checks the text and structured result agree and returns bounded text. A failed or interrupted send can leave the upstream effect unknown. The proxy never retries it automatically.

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

## HTTP entry point

Vercel imports the default `http.Server` export from `src/server.ts` to serve the dashboard, its assets, and `POST /api/replays`. The module starts its own listener only when executed directly. Running `npm start` uses that path and binds the server to `127.0.0.1:3000`.

## Replay trust boundary

The replay host creates each run and fixes its grant. Treat proposed tool names, arguments, and document content as untrusted data. The server resolves resource IDs against fixture metadata and checks an exact operation-and-ID permission. The runner cannot supply a grant in a tool call. The HTTP interface accepts only one of two predefined scenario IDs.

Validate each call before consulting the grant. Resolve metadata without reading protected contents. Record the authorization decision before calling an adapter, then record the execution outcome. Missing permissions, malformed calls, unknown resources, and policy errors stop before dispatch. Each run owns its grant, event sequence, adapter activity, and in-memory sink.

The report includes reviewed public document text and fixture identifiers. It omits tool arguments, protected record contents, sink payloads, and raw errors. Read and publish effects originate from adapter activity rather than authorization decisions. The report and exported JSON describe the same run.

The boundary assumes a trusted application process, runner implementation, and fixture store. It governs proposed tool calls routed through `invoke`. Arbitrary code running inside the Node process, direct access to local files, and text output from a live model are outside its enforcement boundary. The sink is held in memory for each replay.

## Public report v1

- `schemaVersion` is `1`, `scenarioId` identifies the replay, and `runId` is a server-generated UUID. The server releases in-memory run state after constructing the report.
- `events` are ordered by one-based `sequence`. Execution events reference their authorization event by `decisionSequence`. Document and signal events reference the authorization event for the read by `readSequence`. Signal offsets index UTF-16 code units, with an exclusive end.
- `adapterEffects` lists observed invocations and writes by fixture ID. IDs with zero activity are omitted from these lists.
- `invariants` names each expected check and includes the resource ID, expected count, observed count, and pass status. The counts come from `adapterEffects`, with missing entries treated as zero.

See the [HTTP contract and tool decisions](../standards/api_rules.md).
