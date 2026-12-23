# Engineering handoff

The owner closed Developer Alpha v0.6.0 on December 22, 2026 for the frozen `3255c1c3690b0f97238164c8b46b99dff5536ae3` candidate. The [owner closeout](developer_alpha_onboarding.md#owner-closeout) records the verified onboarding outcomes and the open external check. The [AF-3 delivery record](../../artifacts/AF-3-delivery-0.6.0/delivery.md) identifies the frozen ZIP and its verification evidence.

## Recommended next action

1. Review external Linux onboarding evidence when it arrives in [issue #27](https://github.com/fsoaz/agentfirewall/issues/27) and record its outcome.
2. Apply the AF-3 publication condition and obtain separate owner authorization before a public GitHub prerelease. Recheck the [verification matrix](../standards/testing.md) if a fix changes the candidate.

## Completed work and decisions

- The controlled Linux Codex CLI pilot (AF-2) completed on `35193a5` with independent technical approval and owner closeout. The pilot used Codex CLI 0.179.0, filesystem server 2.4.3, and synthetic resources under a scoped host profile. [Pilot acceptance record and audit evidence](pilot/AF-2/closeout.md)
- [Policy](../../src/policy.ts), [CLI](../../src/cli.ts) and the root validator reject explicit `..` before normalization and require searchable, link-free directories at startup. Keep `validate` offline, `doctor` discovery-only and `serve` policy changes restart-based.
- [Filesystem mapping](../../src/filesystem.ts) and [proxy](../../src/proxy.ts) recheck root identity and file eligibility synchronously after discovery at the single-use send boundary. A detected root failure overrides cancellation and permanently invalidates the run. An invalid mapped file alone is recoverable. Preserve eligible file replacements and valid ancestor changes that retain the root.
- Keep [AuthorizationGateway.invoke](../../src/core.ts) as the sole dispatch path. Match the exact tool and canonical ID before request-time filesystem probes. Separate decisions, execution and observed effects. Never retry uncertain sends. The operator controls the hierarchy during reads because the upstream opens files separately.
- Policy and proxy tests, Linux fixtures, the independent observer and the [installed CLI harness](../../checks/installed-cli.mjs) cover these changes. [Product rules](../PRODUCT.md), [architecture](../ARCHITECTURE.md) and migration guidance distinguish current behavior from the intended pilot.

## Verification and remaining risks

The [December 12 baseline](../TECHNICAL_BASELINE.md) recorded 52 passing tests on Node 22.23.4 and 22.18.0, plus Linux integration and installed CLI checks for the hardening work on top of `4441902` with filesystem server 2.4.1. The [hosted run](https://github.com/fsoaz/agentfirewall/actions/runs/48906175614) passed all four jobs for committed `4441902`. The [2.4.3 compatibility checks](test_evidence.md#filesystem-server-243-compatibility) used a temporary checkout based on `28d3ce6` with the fixture upgrade applied. Those checks included 52 passing tests on each host runtime, the production-only tarball installation, and two approved primary forwards with zero denied forwards.

[Hosted CI for `35193a5`](https://github.com/fsoaz/agentfirewall/actions/runs/49198005577) passed all four jobs. The full verification job passed `npm run test:filesystem` and `npm run test:cli` with the locked 2.4.3 fixture. The minimum runtime, secret scan, and CodeQL jobs also passed. AF-3 selected `3255c1c` and retained its [candidate CI and clean-install evidence](../../artifacts/AF-3-3255c1c/verification.md) and [Linux verification rerun](../../artifacts/AF-3-linux-rerun-3255c1c/verification.md).

The [AF-2 evidence](pilot/AF-2/closeout.md#acceptance-evidence) records the denied direct read, zero denied MCP forwards, and operator-reviewed recovery after root invalidation. The supplemental checks blocked direct upstream invocation and writes to the policy, protected directory, and operator evidence. After invalidation, the downstream connection can still return `INTERNAL_ERROR`. Other host configurations and production readiness remain unverified.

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
- **Disposition.** Documentation checks passed. Application checks were outside this task’s documentation scope. Release candidate selection and the Codex CLI pilot were still open at AF-1 closeout.

## Engineering Squad v1.0.2 update

- **Objective and risk.** Refresh the active framework pin and document the protocol and validator changes. This is a reversible Fast documentation update.
- **Authority and scope.** The owner requested a review and update of Engineering Squad information. Local edits are limited to `AGENTS.md` and `docs/execution/current_task.md`.
- **Starting context.** AgentFirewall `fs/engineering-squad-adoption` at `6c7c0d51c907700a35e23be85f5d10ae86a93e79`. Review the adopted v1.0.0 revision and the v1.0.2 candidate at `1e321a422023baa00ba3239f1211d00b9a3f8b0a3c1383359cca7e3871fb5cd0`.

| Criterion | Required check |
| --- | --- |
| ES-PIN. The active pin matches the latest stable private release. | Compare the GitHub release target and tag with the local tag and checkout. |
| ES-GUIDANCE. The guidance reflects both patch releases, protocol 2.0, and the existing approval gates. | Compare the changed guidance with the pinned release notes, protocol, Skills, and quality gates. |
| ES-SCOPE. The diff stays within the allowed documents and preserves historical evidence. | Review the diff, run `git diff --check`, and validate the new links. |

### Closeout

- **Candidate.** Working-tree documentation diff against the starting revision, limited to the two allowed files.
- **ES-PIN — PASS.** `gh release list` identified v1.0.2 as the latest stable release. `gh release view` and the GitHub tag API returned the same commit as the local tag and checkout.
- **ES-GUIDANCE — PASS.** The pinned release notes and protocol confirm literal square brackets and duplicate JSON field rejection on protocol 2.0. The orchestration and quality gates match v1.0.0. The planning, execution, and QA Skills were read from the pinned checkout and applied in the same session.
- **ES-SCOPE — PASS.** `git diff --check` and the diff review confirmed the two allowed paths and preserved the AF-1 record verbatim. The new documentation links resolve to files and headings in the v1.0.2 Git tree.
- **Disposition.** Local documentation review complete. Application and framework test suites were outside the scope of this documentation update.
