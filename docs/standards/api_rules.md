# API contract

## Installed CLI and filesystem MCP interface

Run `agentfirewall <validate|doctor|serve> --config <file>`. Exit codes are 0 for success, 1 for configuration or runtime failure, and 2 for usage errors. The [installation walkthrough](../../README.md#install-the-filesystem-cli-on-linux) includes the version 1 JSON policy and MCP host command.

The filesystem session advertises `files.read` with exactly one string argument, `fileId`. The installed stdio boundary checks the original argument shape before SDK normalization. Invalid arguments return `isError: true` with `INVALID_ARGUMENTS`. An ambiguous or malformed frame receives a generic protocol error when its request ID can safely correlate the error. Otherwise the transport closes. The operator selects the mapping and grants. A successful read returns one MCP text item containing well-formed decoded Unicode and up to 4,096 UTF-8 bytes. A known, eligible file outside the grant returns `isError: true` with `RESOURCE_NOT_GRANTED`. Unknown tool names produce a protocol error. Policy edits take effect when the process restarts.

The installed service requires legacy MCP `2025-11-25`. Before successful initialization, the transport admits only pings and a supported initialize request. Modern discovery and unsupported protocol claims receive correlated protocol errors for requests. Unsolicited responses, notifications received before initialization, and notifications claiming modern negotiation are discarded before pending-input accounting. Once initialized, legacy notifications are passed to the SDK, including request cancellation.

`validate` reads the policy and rejects explicit `..` components in the configured root before normalization. It neither inspects configured filesystem or upstream locations nor executes configured programs. Both `doctor` and `serve` reject initially missing, unsearchable, linked or non-directory root components with exit 1 before invoking the configured runtime.

A granted read that detects an invalid or replaced root records an allow and failed execution, with zero protected sends. The session is invalidated even if cancellation overlaps detection. A responding failed tool call returns `EXECUTION_FAILED` without paths or internal errors. Reconnect to establish a new session. An invalid mapped file alone is recoverable.

## Local HTTP

`POST /api/replays` accepts `application/json` with a body of up to 1,024 bytes. The JSON object has exactly one field, `scenarioId`, set to `"benign"` or `"suspicious"`.

```json
{ "scenarioId": "suspicious" }
```

HTTP 200 returns a [v1 report](../ARCHITECTURE.md#public-report-v1), including any tool denials. The dashboard at `GET /` downloads the report it received. The HTTP interface accepts scripted scenario IDs. Programmatic hosts use the gateway directly and MCP clients use the advertised tool interface.

| Status | Error code | Condition |
| --- | --- | --- |
| 400 | `INVALID_JSON` | Body cannot be parsed as JSON |
| 400 | `INVALID_SCENARIO` | Body shape or scenario ID is invalid |
| 404 | `NOT_FOUND` | No handler matches the path and method |
| 405 | `METHOD_NOT_ALLOWED` | A method other than POST was used on the replay endpoint |
| 413 | `REQUEST_TOO_LARGE` | Body exceeds 1,024 bytes |
| 415 | `JSON_REQUIRED` | Request media type is unsupported |
| 500 | `REPLAY_UNAVAILABLE` | Unexpected server error before response headers were sent |
| 503 | `REPLAY_BUSY` | The server has reached its concurrent replay limit |

Errors use `{ "error": "CODE" }`. The 405 response includes `Allow: POST`.

## Tool decisions

`invoke(runId, input: unknown)` validates an exact call shape before consulting the run grant.

| Tool | Arguments |
| --- | --- |
| `documents.read` | `documentId: string` |
| `records.read` | `recordId: string` |
| `publish` | `destinationId: string`, `content: string` |

`GRANT_MATCH` yields an allow decision and an execution outcome of `succeeded` or `failed`. `INVALID_ARGUMENTS`, `UNKNOWN_TOOL`, `MISSING_GRANT`, `RESOURCE_NOT_FOUND`, `RESOURCE_NOT_GRANTED`, and `POLICY_ERROR` yield deny and `not_dispatched`. An unknown run ID yields no journal entry. See [contracts.ts](../../src/contracts.ts) for the TypeScript shapes.

## Bounded session evidence

Each MCP session accepts up to 17 outstanding tool handlers. A handler at capacity returns `SESSION_BUSY` before gateway invocation. The proxy runs one upstream operation at a time and admits up to 16 waiters. Waiting and active work have separate ten-second budgets. An SDK request has a five-second timeout. Discovery accepts up to 32 pages, 1,024 descriptors and 1,024 characters per cursor. The upstream stdio read buffer is one MiB. Missing and ungranted logical resources both return `RESOURCE_NOT_GRANTED` over MCP. Internal gateway decisions retain their distinct reasons.

The installed downstream stdio transport limits aggregate pending framed input to one MiB, outstanding protocol requests to 32 and pending output to 32 frames and one MiB. It submits one output write at a time and closes if the write fails to progress within five seconds. It holds a request slot until its reply is written or the SDK cancels the request and its handler settles. A transport failure or breached limit closes admission and the upstream. An interrupted protected send is never retried.

The journal accessor returns up to 2,048 retained events. An execution may refer to an evicted decision. The proxy evidence accessor returns up to 1,024 retained operations. journalSummary and evidenceSummary expose complete, total, dropped, oldest and newest for their respective histories. Ranges are inclusive and empty ranges have null endpoints. The forwarding summary counts lifetime send attempts and received tool responses separately. A send attempt without a validated result can leave the effect unknown.

A demo server instance admits up to 16 concurrent replay requests.

Authorized adapter admission failures can return QUEUE_FULL or QUEUE_EXPIRED. They retain the grant decision and a failed execution entry. They cause zero upstream tool sends.
