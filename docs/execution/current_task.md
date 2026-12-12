# Engineering handoff — December 12, 2026

**Strict root validation is implemented and locally verified.** The changes remain unstaged on `main` over `4441902`. The [hosted run](https://github.com/fsoaz/agentfirewall/actions/runs/48906175614) passed all four jobs for that commit only. The pending changes have no hosted CI or CodeQL result.

## Recommended next action

Review the complete working tree for an exact candidate. Start with `git status --short` and `git diff`. A tracked diff alone omits three untracked files. Preserve [src/root.ts](../../src/root.ts), [checks/filesystem/roots.ts](../../checks/filesystem/roots.ts) and the [technical baseline](../TECHNICAL_BASELINE.md). The first two are required by the build and filesystem checks respectively.

1. Obtain authorization before committing or pushing. Once a candidate is selected, run the [verification matrix](../standards/testing.md) against that revision, including the production-only tarball installation. Confirm hosted CI and CodeQL for the same revision.
2. Use an unprivileged Linux account, a link-free temporary directory, locked installs, Node 22.x plus 22.18.0, a separate Node 24 executable in `NODE24_BIN`, filesystem server 2.4.1 and Chromium. The checks need subprocess and loopback access. Audits need registry access.
3. Check [migration](../../README.md#migrating-an-existing-filesystem-policy) with external users. The [Codex CLI pilot](../ROADMAP.md#codex-cli-pilot) remains pending. Select a representative repository, feature and tests before evaluating the workflow.

## Completed work and decisions

- [Policy](../../src/policy.ts), [CLI](../../src/cli.ts) and the root validator reject explicit `..` before normalization and require searchable, link-free directories at startup. Keep `validate` offline, `doctor` discovery-only and `serve` policy changes restart-based.
- [Filesystem mapping](../../src/filesystem.ts) and [proxy](../../src/proxy.ts) recheck root identity and file eligibility synchronously after discovery at the single-use send boundary. A detected root failure overrides cancellation and permanently invalidates the run. An invalid mapped file alone is recoverable. Preserve eligible file replacements and valid ancestor changes that retain the root.
- Keep [AuthorizationGateway.invoke](../../src/core.ts) as the sole dispatch path. Match the exact tool and canonical ID before request-time filesystem probes. Separate decisions, execution and observed effects. Never retry uncertain sends. The operator controls the hierarchy during reads because the upstream opens files separately.
- Policy and proxy tests, Linux fixtures, the independent observer and the [installed CLI harness](../../checks/installed-cli.mjs) cover these changes. [Product rules](../PRODUCT.md), [architecture](../ARCHITECTURE.md) and migration guidance distinguish current behavior from the intended pilot.

## Verification and remaining risks

The [December 12 baseline](../TECHNICAL_BASELINE.md) recorded successful builds and 52/52 tests on both Node 22.23.4 and 22.18.0. Linux integration, installed CLI, browser, startup and retention checks passed on 22.23.4. Both audits reported zero vulnerabilities. The [observer](test_evidence.md#strict-root-validation) recorded two approved primary forwards and zero denied forwards. All 20 invalid-root starts launched zero configured executables. The input fingerprint matched immediately before these handoff edits, which change documentation only.

No application failure was reproduced. After invalidation the downstream connection can still return `INTERNAL_ERROR`. A fresh process captures a new identity. Verify disabled automatic relaunch and operator review before manual restart. Separately verify host restrictions on direct access to protected context from the writable workspace.

[Technical debt](../TECHNICAL_DEBT.md) includes permissive tarball inventory checks, Node 26 declarations with a Node 22 minimum, differing proxy and server versions, and bounded in-memory evidence. No standalone lint check is configured. See [open decisions](../ROADMAP.md#open-decisions) before expanding scope.
