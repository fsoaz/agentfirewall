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

## December 5, 2026 hardening verification

The baseline commit was 0fb5c36725b7d8fcb200eb1760357707f753fd2b, tree 16248794ffd6f9e2f7b148deda8eb9c9e4c04b49. The pre-change Node suite passed 34 tests. The working tree was exercised on Linux using host Node 22.23.1 and fixture Node 24.21.0. The real filesystem fixture observed two authorized primary forwards and zero denied forwards. The installed CLI check observed zero invalid-policy spawns and zero doctor tool calls. The browser check verified both replays, mobile layout and JSON download parity.

Both dependency inventories were generated locally in CycloneDX format. Updating the fixture lockfile to minimatch 11.0.10 cleared its low-severity advisory. A redacted Gitleaks v8.30.1 scan found zero matches across 22 local commits. Hosted Actions execution requires a pushed revision.

The production project reported a READY deployment for the baseline commit. Its verified domain mcp-agentfirewall.vercel.app returned HTTP 200 and the benign replay produced schema version 1. The older README domain returned HTTP 404. Vercel denied access to the active firewall configuration. Spending safeguards remain unverified. GitHub private vulnerability reporting was disabled. These items require owner verification before closing the deployment and disclosure findings.

The locked fixture's largest observed wire frame was 12,205 bytes with the existing boundary-sized text case. The longest successful mediated read in that sample was 53 ms. The one MiB input cap allows headroom for SDK descriptors and JSON escaping. The ten-second active ceiling covers two five-second stages. These measurements characterize the supported fixture only. Filesystem integration counted zero host lstat calls on an ungranted request. The verified production domain also passed an actual browser download comparison against the hosted API response.

### Audit regression coverage

| SEC cases | Verification |
| --- | --- |
| 001–008 | Gateway and core tests for denied adapter entry, grant and payload snapshots, concurrent runs, and release during resolution |
| 009–010, 036–038, 045 | MCP saturation test, proxy shutdown during discovery and during a held tool call, repeated close, and caller cancellation during discovery |
| 011–012, 039–040 | Core test with a live operation whose decision is evicted, and proxy test comparing 1,026 observed tool sends against 1,024 retained records |
| 013, 015–018, 047 | Policy tests for byte, cardinality, identifier, nesting and path limits, unsafe keys, and duplicate grant normalization |
| 014, 042 | Stdio split-frame, coalesced-frame, and oversized partial-buffer test with the locked server transport |
| 019–022, 044 | Linux fixture containment, symlink, hard link, file type, file replacement and fresh metadata checks. File replacement between calls is covered. A hostile writer during open remains outside the supported model. |
| 023–026, 041 | Proxy drift, cursor, page cap, slow discovery, malformed response, child exit and retry-observation tests |
| 027–031 | Core cancellation during resolution, proxy pre-send cancellation and interrupted sends, per-session denials, gateway redaction and installed CLI checks |
| 032–035 | Browser text and download checks, HTTP body limit, saturated HTTP server, and CI dependency gates |
| 043, 046 | The expiry test completes a subsequent request while the disposable upstream writes one MiB to discarded stderr. The installed CLI shim rejects inherited synthetic environment data. |

The bounded-history tests check observable retained counts and causal references. They do not establish a process-wide heap ceiling. The dedicated journal heap check compares settled memory after warmup and 100,000 additional requests. The instrumented SDK request-boundary cancellation and the independently observed post-send shutdown exercise both sides of the send transition. The same check samples proxy heap after 1,100 and 3,300 successful forwards and verifies the 1,024-record retention window. These are finite workload measurements. The local checks apply to the working tree. Hosted CI and exact-release-commit verification remain pending.

Final working-tree verification passed 49 Node tests including type checking, both replay browser checks, and the filesystem and installed-package integrations. Both lockfile audits reported zero vulnerabilities. The independent heap regression is run with `node --expose-gc checks/retention.mjs`. Hosted CodeQL and CI results require a remote run on the intended candidate.

## December 11, 2026 technical baseline

Local Linux verification used the working tree based on `3311049e79d5edd732f4a289891cb9f5cb7e4c76` with documentation edits. The [testing guide](../standards/testing.md) lists the commands. Both hosts used npm 10.9.9.

| Host | Local results |
| --- | --- |
| Node 22.23.4 | Locked install, standalone type check, CLI build and all 49 tests passed with zero skips. Full integration results follow below. |
| Node 22.18.0 | In an isolated copy of the baseline commit, the locked install, type check, all 49 tests with zero skips and CLI build passed. |

The initial host installation failed `npm ls --depth=0` with TypeScript 5.9.3, Playwright 1.64.1 and `@types/node` 22.20.7. After `npm ci`, the listing passed with 7.0.2, 1.65.2 and 26.6.11 respectively. Node 24.23.0 installed the separately locked filesystem server 2.4.1. Both manifests and both lockfiles retained their original SHA-256 hashes.

- **Retention.** Settled heap changed by +20,792 bytes for the journal and −1,760,720 bytes for the proxy. Both checks passed with 2,048 journal entries and 1,024 proxy records retained. These samples cover finite workloads.
- **Dashboard.** Local startup, the home page and both replay requests succeeded. Each replay returned HTTP 200, schema version 1 and four matching invariant counts. Playwright used its Ubuntu 24.04 fallback build on this Linux distribution. Chromium passed both scenarios, API/download equality, canary redaction and mobile layout.
- **Filesystem.** Both direct reads succeeded. The primary sequence forwarded twice for file-1 and zero times for denials. Separate boundary cases passed. The largest frame was 12,205 bytes and the longest successful read was 40 ms. Counts describe MCP traffic in a controlled tree.
- **Installed CLI.** The tarball check and production-only consumer installation passed. Invalid policies launched zero configured subprocesses. Doctor issued zero tool calls. The primary session forwarded two granted reads. Policy lifetime, restart, empty grants and child cleanup passed.
- **Dependencies.** Both npm audits reported zero vulnerabilities at verification time. Temporary CycloneDX 1.5 inventories contained 21 host components and 12 fixture components.

[Hosted CI run 47544086012](https://github.com/fsoaz/agentfirewall/actions/runs/47544086012) succeeded for the baseline commit before the workflow edit. Local YAML parsing and comparison against that commit confirmed unchanged triggers, permissions and existing jobs, reused action pins and the exact minimum version.

### Hosted CI verification

[Run 48904506200](https://github.com/fsoaz/agentfirewall/actions/runs/48904506200) passed on the push of `540bf586ef8749a4a984580ca224f9ad057c5cdc` to `main`. All four jobs succeeded.

- `minimum-runtime` installed locked dependencies, type checked, passed all 49 tests with zero skips and built the CLI on Node 22.18.0.
- `verify` passed all 49 tests with zero skips on Node 22.23.5. The filesystem fixture ran on Node 24.22.3 and recorded two primary forwards for file-1 and zero denied forwards. The installed CLI recorded zero invalid-policy launches and zero doctor tool calls. Retention, browser checks and inventory upload passed. Both audits reported zero vulnerabilities.
- `codeql` and `secrets` completed successfully.

### Post-merge verification

After [PR #13](https://github.com/fsoaz/agentfirewall/pull/13), [push run 48905262733](https://github.com/fsoaz/agentfirewall/actions/runs/48905262733) passed on `main` at `6248bcd719169636342868d14b59123cae45535a`. The results below come from the hosted job logs.

| Job | Observed outcome |
| --- | --- |
| Minimum runtime | Node 22.18.0 passed locked installation, type checking, 49 tests with zero failures or skips and CLI compilation. |
| Full verification | Node 22.23.5 passed type checking, 49 tests with zero failures or skips, both retention checks, both browser replays, downloads and mobile layout. Both audits reported zero vulnerabilities. CycloneDX upload succeeded. |
| Full verification, Linux integrations | Node 24.22.3 ran filesystem server 2.4.1. Two direct reads succeeded. Both primary mediated requests targeted file-1 and denials added zero forwards. The installed CLI recorded zero invalid-policy spawns, zero doctor tool calls and two granted primary forwards. Restart and empty-grant checks passed. |
| CodeQL and secret scanning | Both jobs passed. |

The run verifies this revision under the [CI configuration](../../.github/workflows/ci.yml). Release selection and production controls remain separate [roadmap items](../ROADMAP.md#outstanding-verification).

## Strict root validation

Local Linux verification on December 12, 2026 covered the uncommitted changes based on `4441902`. No hosted result is attributed to these edits.

- Node 22.23.4 and an isolated Node 22.18.0 installation with npm 10.9.9 passed locked installation, type checking, 52 Node tests each (zero failures, cancellations or skips) and CLI compilation. Both hosts passed the Linux filesystem integration with separately installed Node 24.23.0 and filesystem server 2.4.1. Both dependency listings passed. Both manifests and lockfiles retained their original SHA-256 hashes.
- The installed tarball included the root validator and passed production-only installation. Under UID 1000, ten invalid root forms across `doctor` and `serve` produced 20 exit-code-1 results, zero configured launches and empty stdout. Offline checks guarded configured paths. Six startup mutations across version verification, preconnection and discovery produced zero protected sends. Only the two discovery mutations reached discovery, once each. Child exit checks passed. Valid diagnostics sent zero tool requests. The primary installed allow–deny–allow sequence sent two approved reads. Restart, policy reversal and empty-grant checks passed.
- On each host the independent stdio observer recorded two primary forwards for the approved resource and zero denied forwards. Two additional successful primary boundary reads covered empty and 4,096-byte replacements. The largest fixture frame measured 12,205 bytes. The longest primary successful read measured 69 ms on 22.23.4 and 44 ms on 22.18.0.
- In the recoverable session the observer counted six discoveries including startup and three protected reads (initial, unchanged root under a new ancestor, replacement file). Neither the linked descendant nor pre-send cancellation added a read. Each of eight fatal sessions recorded three discoveries and one initial control read. Root and ancestor links, changed root identity, removal, loss of search access at either level, mutation after discovery and concurrent cancellation with root failure added zero reads. Unknown and ungranted calls made zero observed metadata probes. Restoring the path did not revive admission. A fresh connection to a replacement root added two discoveries and one successful read.
- Synthetic proxy regressions covered single-use callback consumption, wrapped errors, queued cancellation and child cleanup. Settled heap deltas on 22.23.4 were +22,624 bytes for the journal and +1,694,344 bytes for the proxy, within the existing limits. Chromium 159.0.8154.6 (Playwright 1.65.2, Ubuntu 24.04 fallback) passed both dashboard scenarios, download parity and mobile layout.
- Both npm audits reported zero vulnerabilities. CycloneDX inventories contained 21 host components and 12 fixture components. The checksum-verified Gitleaks 8.30.1 history scan reported no leaks across 42 commits.

The measurements cover MCP messages in disposable operator-controlled trees. They cannot establish atomicity, OS file-open counts or compatibility with unexamined external installations. Hosted CI, CodeQL and verification of an exact release candidate remain open.

## Filesystem server 2.4.3 compatibility

A temporary Linux checkout based on `28d3ce6` installed the published filesystem server 2.4.3 from the fixture lockfile under Node 24.23.0. The lockfile kept the existing transitive versions. The upstream release includes a follow-up security fix for versions through 2.4.2. [Upstream release notes](https://github.com/modelcontextprotocol/servers/releases/tag/v2.8.0#security-fixes)

- Locked host installations, type checks, all 52 Node tests and CLI builds passed on Node 22.23.4 and 22.18.0. The host and fixture manifests and lockfiles passed checksum verification after the Linux checks.
- On Node 22.23.4, `npm run test:filesystem` passed with two successful direct reads and two approved primary forwards. Denials produced zero forwards. The bounded UTF-8 reads, root mutation cases and child cleanup passed.
- Under UID 1000, `npm run test:cli` passed production-only installation from the tarball. Both `doctor` and `serve` rejected synthetic 2.4.1 and 2.4.2 package manifests before launching the configured executable. A synthetic package claiming version 2.4.3 reached discovery and was rejected before any tool call. The published 2.4.3 package passed diagnostics and served both granted primary reads. Policy restart and empty-grant checks passed.
- Browser and retention checks passed. Both npm audits reported zero vulnerabilities. CycloneDX inventories contained 22 host components and 12 fixture components.

These are local results from disposable fixtures. They count MCP forwards rather than OS file opens. Hosted CI has yet to run for this upgrade.
