# Technical debt and operational risks

Priorities below are engineering recommendations. The observations describe repository behavior. The possible consequences have not been demonstrated as incidents. See the [roadmap](ROADMAP.md) for release evidence and product decisions.

## Pilot risks

[AF-2](execution/pilot/AF-2/closeout.md) verified direct-access restrictions and operator-reviewed recovery in one controlled Linux host configuration. The risks below apply when assessing a broader rollout.

| Priority | Observed boundary | Risk and proposed verification |
| --- | --- | --- |
| High | The [CLI](../src/cli.ts) captures root identity on each startup. | An automatic relaunch could accept a replacement before operator review. Recheck restart behavior and manual recovery for any new host configuration. |
| High | The [gateway](ARCHITECTURE.md#intended-codex-cli-pilot) mediates only calls routed through it. | Other host tools could read protected context directly. Verify access restrictions for each new host configuration independently of MCP denials. |
| Medium | The [root checks](../checks/filesystem/roots.ts) observe a downstream connection returning `INTERNAL_ERROR` after invalidation. | The host may retain an unusable tool. Check how operators recognize and recover from this state before changing process exit behavior. |
| Medium | [Bounded histories](standards/api_rules.md#bounded-session-evidence) can evict entries and are lost at process exit. | A later review may lack the original decision. Establish evidence and retention needs before considering persistent storage. |

## Filesystem compatibility

Linked roots and ancestors are rejected, and explicit parent traversal fails offline validation. The [migration guide](../README.md#migrating-an-existing-filesystem-policy) describes the breaking change. External installations have not been inventoried. Verify real deployment paths before release. The [threat model](ARCHITECTURE.md#filesystem-cli-and-mcp-proxy) still requires operator control during startup and reads.

## Local dependency consistency

The [December 11 checks](execution/test_evidence.md#december-11-2026-technical-baseline) traced three invalid development dependencies to the local installation. `npm ci` restored the locked versions without manifest or lockfile edits. Repeat the locked installation after dependency changes and use `npm ls --depth=0` to check for drift.

## Medium priority for compatibility and packaging

| Verified observation | Risk | Proposed action |
| --- | --- | --- |
| The [manifest](../package.json) supports Node 22.18+ with Node 26 type declarations. The [local and hosted checks](execution/test_evidence.md#hosted-ci-verification) passed on 22.18.0. | Newer declarations can admit unavailable APIs in paths the regression suite misses. Browser, filesystem and installed CLI checks run on current 22.x. | Review the type baseline when updating Node dependencies. |
| The [CLI tarball](../package.json) explicitly lists compiled files, and the [installed check](../checks/installed-cli.mjs) asserts the full inventory with a synthetic leftover present. | A retired output can still ship from a previously built tree if its entry remains on the package list. | Update the package list and installed check together when emitted files change. Verify the result from a clean checkout. |

## Low priority for version metadata

The [proxy client](../src/proxy.ts) reports 0.4.0 while the [session server](../src/session.ts) and package report 0.6.0. Operators may misidentify the running build. Confirm whether component versions are independent. Document the convention or align and test the identifiers.

## Monitor before refactoring

- **Storage latency.** [Filesystem checks](../src/filesystem.ts) use synchronous metadata calls on the event loop. Slow storage could delay other requests and cancellation. Measure under representative workloads before changing the ordering of checks.
- **Proxy lifecycle.** [One function](../src/proxy.ts) coordinates discovery, queueing, cancellation, the send boundary and child cleanup. If extending it, preserve the [independent forwarding and shutdown checks](../test/proxy.test.ts). A transport interruption after an attempt can leave the effect unknown.
