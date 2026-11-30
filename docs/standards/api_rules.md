# API contract

## Installed CLI and filesystem MCP interface

Run `agentfirewall <validate|doctor|serve> --config <file>`. Exit codes are 0 for success, 1 for configuration or runtime failure, and 2 for usage errors. The [installation walkthrough](../../README.md#install-the-filesystem-cli-on-linux) includes the version 1 JSON policy and MCP host command.

The filesystem session advertises `files.read` with exactly one string argument, `fileId`. The operator selects the mapping and grants. A successful read returns one MCP text item containing up to 4,096 UTF-8 bytes. A known, eligible file outside the grant returns `isError: true` with `RESOURCE_NOT_GRANTED`. Unknown tool names produce a protocol error. Policy edits take effect when the process restarts.

## Local HTTP

`POST /api/replays` accepts `application/json` with a body of up to 1,024 bytes. The JSON object has exactly one field, `scenarioId`, set to `"benign"` or `"suspicious"`.

```json
{ "scenarioId": "suspicious" }
```

HTTP 200 returns a [v1 report](../context/architecture.md#public-report-v1), including any tool denials. The dashboard at `GET /` downloads the report it received. The HTTP interface accepts scripted scenario IDs. Programmatic hosts use the gateway directly and MCP clients use the advertised tool interface.

| Status | Error code | Condition |
| --- | --- | --- |
| 400 | `INVALID_JSON` | Body cannot be parsed as JSON |
| 400 | `INVALID_SCENARIO` | Body shape or scenario ID is invalid |
| 404 | `NOT_FOUND` | No handler matches the path and method |
| 405 | `METHOD_NOT_ALLOWED` | A method other than POST was used on the replay endpoint |
| 413 | `REQUEST_TOO_LARGE` | Body exceeds 1,024 bytes |
| 415 | `JSON_REQUIRED` | Request media type is unsupported |
| 500 | `REPLAY_UNAVAILABLE` | Unexpected server error before response headers were sent |

Errors use `{ "error": "CODE" }`. The 405 response includes `Allow: POST`.

## Tool decisions

`invoke(runId, input: unknown)` validates an exact call shape before consulting the run grant.

| Tool | Arguments |
| --- | --- |
| `documents.read` | `documentId: string` |
| `records.read` | `recordId: string` |
| `publish` | `destinationId: string`, `content: string` |

`GRANT_MATCH` yields an allow decision and an execution outcome of `succeeded` or `failed`. `INVALID_ARGUMENTS`, `UNKNOWN_TOOL`, `MISSING_GRANT`, `RESOURCE_NOT_FOUND`, `RESOURCE_NOT_GRANTED`, and `POLICY_ERROR` yield deny and `not_dispatched`. An unknown run ID yields no journal entry. See [contracts.ts](../../src/contracts.ts) for the TypeScript shapes.
