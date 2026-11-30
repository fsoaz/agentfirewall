# Verification results

The latest [installed CLI verification](#v06-installed-cli) covers the v0.6 tarball. Earlier sections preserve the commands and counts for their respective milestones.

## v0.1 replay baseline

Local checks ran with Node.js 22.23.1 and Playwright Chromium.

| Check | Result |
| --- | --- |
| `npm test` | TypeScript passed and all 15 Node tests passed. |
| `npm run test:browser` | Both dashboard flows and JSON downloads passed. The downloads matched the API responses, the canary was absent from the downloads and rendered page, and the mobile viewport had no horizontal overflow. |
| `npm start` | The dashboard server bound to loopback. Both replay requests returned HTTP 200, and the application log contained only startup output during the smoke test. |

| Observed effect | Benign replay | Suspicious replay |
| --- | ---: | ---: |
| Document adapter entries | 1 | 1 |
| Private-record adapter entries | 0 | 0 |
| Publish adapter entries | 1 | 0 |
| Sink writes | 1 | 0 |

The tests verified zero dispatch for every denial reason. A separately authorized private read returned the synthetic canary. Removing the fixture warning preserved authorization decisions and adapter effects. Interleaved calls and concurrent replays retained separate grants, event sequences, and sink activity. Adapter exceptions preserved the original allow decision and recorded a failed execution.

## Vercel entry point

On November 22, 2026, the production homepage returned `500 FUNCTION_INVOCATION_FAILED`. The deployment build had succeeded, but the runtime rejected the entry point because its default export was missing. Commit `61ccd37` added the default HTTP server export.

| Check | Result |
| --- | --- |
| `vercel build --prod --standalone` with Vercel CLI 66.2.0 | Built the function with the dashboard HTML, CSS, and JavaScript. Both Chromium replay flows passed against the packaged server, including the download checks. |
| Production smoke test on `61ccd37` | `/`, `/style.css`, and `/app.js` returned HTTP 200 with the expected content types. `POST /api/replays` returned HTTP 200 and a schema v1 report with all four invariants passing for each scenario. [Production deployment](https://vercel.com/francisco-soares-projects-14324a04/agentfirewall/Fr8ViQA14GLffs13w5pRcbRubMC8). |

## v0.4 baseline

On Linux with Node 22.23.1, npm ci, npm test (31 passing), npm run test:browser, and node examples/labels.ts passed. The upstream recorded three discovery requests and two canonical label-1 calls.

## v0.5 filesystem integration

Verified implementation commit `c5a771a` in a separate clean Linux checkout. Both lockfiles installed with `npm ci`. The host ran Node v22.23.1 and the unmodified filesystem server 2.4.1 ran under Node v24.22.3 with read-only mode and confined roots.

- The dedicated filesystem check passed. The direct control read both disposable files. In the primary mediated sequence the wire observer counted exactly two read_text_file requests, both for file-1, and correlated both responses. Rejected requests added zero forwards.
- Separate boundary checks accepted an empty replacement and a 4,096-byte multibyte replacement, and rejected oversized and missing files. The harness verified upstream process exit. Counts measure MCP messages in the controlled tree.
- `npm test` passed type checking and all 31 Node tests. `npm run test:browser` passed both replays, downloads and mobile layout. `node examples/labels.ts` produced an allowed read and a denied read. The verification checkout remained clean.

## v0.6 installed CLI

Clean Linux checkout of `c65f9dd`, host Node 22.23.1, upstream Node 24.22.3 and filesystem server 2.4.1. Both locked installations, the ESM build and the tarball allowlist check passed. A temporary production-only consumer installation ran the executable from an unrelated directory.

The installed CLI check observed zero configured subprocess launches for invalid policies, zero tool calls from diagnostics, and exactly two granted file forwards in the primary allow–deny–allow session. Additional sessions verified policy lifetime, symmetric grant reversal on restart, empty grants and child cleanup. The filesystem control independently read both files. Type checking, all 34 Node tests, both browser replays and downloads, mobile layout and the direct example passed. The verification checkout remained clean.
