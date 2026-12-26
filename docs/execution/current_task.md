# Project status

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
