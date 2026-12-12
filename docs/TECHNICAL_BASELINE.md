# Technical baseline — December 12, 2026

**Local result:** All configured application checks exercised below passed. No application failure was reproduced. No standalone linter is configured. Hosted validation of the pending changes remains open.

## Scope and reproduction

The baseline covers the working tree on `main` at `4441902f07d8200b38b48719f9c60f01609cc534` plus 20 modified files and two untracked files, [src/root.ts](../src/root.ts) and [checks/filesystem/roots.ts](../checks/filesystem/roots.ts). Both are required. Checking out the commit alone omits the hardening work.

The 65 input files had a combined SHA-256 fingerprint of `1ced72aec095479e59c899fbc6a94627559031c3157cd07bdcc750bbca6b05bc`. Recompute it from the repository root with this report excluded. The fingerprint identifies file contents and paths, not Git history.

```sh
git ls-files -co --exclude-standard -z -- . ':(exclude)docs/TECHNICAL_BASELINE.md' |
  LC_ALL=C sort -z | xargs -0 sha256sum | sha256sum
```

Tests used separate temporary source copies on Fedora Linux 45 x86-64, UID 1000, npm 10.9.9 and TypeScript 7.0.2. Follow the [testing guide](standards/testing.md) for the full commands. The locked installs used cached packages with `npm ci --offline --no-audit`, including the separate filesystem fixture under Node 24.23.0. Audits ran online separately. Source hashes, including both manifests and lockfiles, matched after testing.

## Fresh local results

| Check | Result |
| --- | --- |
| Dependency consistency | `npm ls --depth=0` passed for host and fixture in the original checkout and full test copy. Earlier local dependency drift did not recur. |
| Type checking and CLI build | `npm run check` and `npm run build` passed on Node 22.23.4. Node 22.18.0 passed the minimum job including type checking through `npm test` and a separate build. |
| Node regressions | `npm test` passed 52/52 on each runtime, zero failures, cancellations or skips. Includes authorization, policy, MCP, proxy, replay and HTTP cases. |
| Linux integration | `npm run test:filesystem` passed on 22.23.4 with Node 24.23.0 and filesystem server 2.4.1. See counts below. |
| Installed CLI | `npm run test:cli` built, packed and installed a production-only consumer. All 20 invalid-root starts produced zero configured launches. Doctor issued zero tool calls. The primary session forwarded two granted reads. Restart, empty grants and cleanup passed. |
| Retention | `node --expose-gc checks/retention.mjs` passed. Settled heap changes were +21,608 bytes for the journal and −2,182,368 bytes for the proxy. These are finite samples. |
| Browser and startup | `npm run test:browser` passed both replays, download parity and mobile layout with Playwright 1.65.2 and cached Chromium. A separate `npm start` smoke test returned HTTP 200 for the homepage and both scenarios. Each v1 report passed 4/4 invariants. |
| Dependency security | `npm audit --audit-level=high` and the equivalent audit with `--prefix checks/filesystem` each reported zero vulnerabilities at scan time. Temporary CycloneDX inventories contained 21 host and 12 fixture components. |
| Secret scanning | Checksum-verified Gitleaks 8.30.1 reported no leaks in local history across all refs (47 commits) or in a separate scan of the 65 input files including untracked changes. |
| Lint | No lint script, configuration or CI lint step found. `git diff --check` passed for tracked edits. This checks whitespace only. |

The [stdio observer](../checks/filesystem/observer.mjs) counted two approved forwards and zero denied forwards in the primary sequence. The recoverable session had six discoveries and three protected reads. Each of eight fatal sessions had three discoveries and only its initial control read. Root failure added zero reads even with concurrent cancellation. A fresh connection added one successful read. Unknown and ungranted calls made zero observed request-time metadata probes. These measurements cover MCP traffic and instrumented metadata calls, not OS file opens.

Initial sandbox runs blocked subprocesses, loopback requests and registry DNS. The MCP, proxy and HTTP tests, retention, Linux checks, smoke test and audits passed on retry with the necessary permissions and unchanged source. Treat the initial errors as environment restrictions.

## CI and remaining verification

The [GitHub Actions workflow](../.github/workflows/ci.yml) runs on pull requests and pushes to `main`. [Run 48906175614](https://github.com/fsoaz/agentfirewall/actions/runs/48906175614) passed all four jobs on committed `4441902` (minimum runtime, full verification, secrets and CodeQL). That result excludes the working-tree changes. [Dependabot](../.github/dependabot.yml) checks npm and Actions weekly. No release or deployment job appears in the workflow. Live Vercel health and deployment controls were not tested.

## Recommended order

1. **High priority before release.** Include both untracked files in the candidate and verify the exact revision with hosted CI, CodeQL and the installed tarball. CodeQL was unavailable locally. No release candidate was published or deployed.
2. **High priority before the [Codex CLI pilot](ROADMAP.md#codex-cli-pilot).** Verify direct-access restrictions, disabled automatic relaunch and operator-reviewed recovery. These are unverified host dependencies. A downstream connection returning `INTERNAL_ERROR` after root invalidation is existing tested behavior.
3. **Medium priority.** Check external migration from linked roots, package inventory and Node type compatibility. See [technical debt](TECHNICAL_DEBT.md) for the pre-existing risks.
4. **Low priority.** Decide whether to introduce linting. No lint result is available for comparison.

For future changes, compare equivalent runtimes and fixture versions. A newly failing build, test, denial count or cleanup assertion warrants regression investigation. A new registry advisory can also arise without a code change. The gaps above predate future comparisons and are not observed test failures.
