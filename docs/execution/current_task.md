# Engineering handoff

Strict root validation and session-scoped replacement detection were committed in `70a4da8`. The documentation task starts from `35193a5` on local `main`, which pins the Linux fixture to filesystem server 2.4.3. The exact release candidate and Codex CLI pilot are pending.

## Recommended next action

1. Select an exact release candidate. Confirm the [verification matrix](../standards/testing.md), production-only tarball installation, hosted CI, and CodeQL for that revision. Run any required check whose result is missing for the selected revision.
2. Use an unprivileged Linux account, a link-free temporary directory, locked installs, Node 22.x plus 22.18.0, a separate Node 24 executable in `NODE24_BIN`, filesystem server 2.4.3 and Chromium. The checks need subprocess and loopback access. Audits need registry access.
3. Check [migration](../../README.md#migrating-an-existing-filesystem-policy) with external users. Select a representative repository, feature, and tests for the [Codex CLI pilot](../ROADMAP.md#codex-cli-pilot). Use the Critical workflow to verify host controls before exposing protected context.

## Completed work and decisions

- [Policy](../../src/policy.ts), [CLI](../../src/cli.ts) and the root validator reject explicit `..` before normalization and require searchable, link-free directories at startup. Keep `validate` offline, `doctor` discovery-only and `serve` policy changes restart-based.
- [Filesystem mapping](../../src/filesystem.ts) and [proxy](../../src/proxy.ts) recheck root identity and file eligibility synchronously after discovery at the single-use send boundary. A detected root failure overrides cancellation and permanently invalidates the run. An invalid mapped file alone is recoverable. Preserve eligible file replacements and valid ancestor changes that retain the root.
- Keep [AuthorizationGateway.invoke](../../src/core.ts) as the sole dispatch path. Match the exact tool and canonical ID before request-time filesystem probes. Separate decisions, execution and observed effects. Never retry uncertain sends. The operator controls the hierarchy during reads because the upstream opens files separately.
- Policy and proxy tests, Linux fixtures, the independent observer and the [installed CLI harness](../../checks/installed-cli.mjs) cover these changes. [Product rules](../PRODUCT.md), [architecture](../ARCHITECTURE.md) and migration guidance distinguish current behavior from the intended pilot.

## Verification and remaining risks

The [December 12 baseline](../TECHNICAL_BASELINE.md) recorded 52 passing tests on Node 22.23.4 and 22.18.0, plus Linux integration and installed CLI checks for the hardening work on top of `4441902` with filesystem server 2.4.1. The [hosted run](https://github.com/fsoaz/agentfirewall/actions/runs/48906175614) passed all four jobs for committed `4441902`. The [2.4.3 compatibility checks](test_evidence.md#filesystem-server-243-compatibility) used a temporary checkout based on `28d3ce6` with the fixture upgrade applied. Those checks included 52 passing tests on each host runtime, the production-only tarball installation, and two approved primary forwards with zero denied forwards.

[Hosted CI for `35193a5`](https://github.com/fsoaz/agentfirewall/actions/runs/49198005577) passed all four jobs. The full verification job passed `npm run test:filesystem` and `npm run test:cli` with the locked 2.4.3 fixture. The minimum runtime, secret scan, and CodeQL jobs also passed. Release candidate selection remains open.

No application failure was reproduced. After invalidation the downstream connection can still return `INTERNAL_ERROR`. A fresh process captures a new identity. Verify disabled automatic relaunch and operator review before manual restart. Separately verify host restrictions on direct access to protected context from the writable workspace.

[Technical debt](../TECHNICAL_DEBT.md) includes permissive tarball inventory checks, Node 26 declarations with a Node 22 minimum, differing proxy and server versions, and bounded in-memory evidence. No standalone lint check is configured. See [open decisions](../ROADMAP.md#open-decisions) before expanding scope.

## Engineering Squad adoption (AF-1)

- **Objective and risk.** Adopt Engineering Squad in the existing project guidance and refresh release and pilot status. The change is documentation-only and reversible, so it uses Fast.
- **Authority.** The owner approved the documentation pilot with “Approved” and authorized the resulting plan with “Implement the plan.” The scope is local documentation edits by Codex.
- **Starting context.** Local `main` of `fsoaz/agentfirewall` at `35193a50924852228b390390863816705666fcf3`. The local Engineering Squad `v1.0.0` tag resolves to `34661fc260c660f2c576df95f9426c0deb985d257aeca0f252043e2bc3240f95`.
- **Allowed paths.** `AGENTS.md`, `docs/execution/current_task.md`, and `docs/ROADMAP.md`.

| Criterion | Required check |
| --- | --- |
| AF-1-A. Document the framework pin and risk-based workflow under the existing project rules. | AF-1-V1. Resolve the local framework tag and compare the guidance with its orchestration and quality gates. |
| AF-1-B. Record committed hardening, the 2.4.3 fixture, and pending release and pilot verification. | AF-1-V2. Compare Git history, fixture manifest and lockfile, and historical evidence with both status documents. |
| AF-1-C. Keep the change within the three approved documents and resolve their changed local links. | AF-1-V3. Review the diff, run `git diff --check`, compare changed paths, and check relative paths and heading anchors. |

### Closeout

- **Result.** Local working-tree diff against `35193a50924852228b390390863816705666fcf3`, limited to `AGENTS.md`, `docs/execution/current_task.md`, and `docs/ROADMAP.md`.
- **AF-1-A / AF-1-V1 — PASS.** The local `git rev-parse 'v1.0.0^{}'` result matches the published release target from `gh release view`. Reviewed the guidance against Engineering Squad’s orchestration and quality gates.
- **AF-1-B / AF-1-V2 — PASS.** Git history confirms `70a4da8` is included in the base. The manifest and lockfile agree on 2.4.3. `gh run view 49198005577` confirms all four jobs passed at the recorded base, including the installed CLI check.
- **AF-1-C / AF-1-V3 — PASS.** `git diff --check`, changed-path review, and local Markdown link and anchor checks passed. GitHub CLI resolved the project and the new release and CI references.
- **Disposition.** Documentation checks passed. Application checks were outside this task’s documentation scope. Release candidate selection and the Codex CLI pilot remain open.
