# Technical debt and operational risks

Priorities below are engineering recommendations. The observations describe repository behavior. The possible consequences have not been demonstrated as incidents. See the [roadmap](ROADMAP.md) for release evidence and product decisions.

## High priority for clarifying the filesystem guarantee

**Configured root.** The [CLI](../src/cli.ts) uses `statSync` on the root. The [mapping](../src/filesystem.ts) resolves the root before walking descendant components with `lstatSync`. The [Linux checks](../checks/filesystem/verify.ts) exercise linked descendants but do not establish a rule for a linked root or its ancestors. An operator could assume the same rejection applies to the entire configured path.

**Proposed action.** Decide the root policy and exercise it in both startup and mediated-read checks using disposable directories. Preserve the [operator-controlled tree assumption](ARCHITECTURE.md#filesystem-cli-and-mcp-proxy) because the upstream opens the file separately.

## Local dependency consistency

The [December 11 checks](execution/test_evidence.md#december-11-2026-technical-baseline) traced three invalid development dependencies to the local installation. `npm ci` restored the locked versions without manifest or lockfile edits. Repeat the locked installation after dependency changes and use `npm ls --depth=0` to check for drift.

## Medium priority for compatibility and packaging

| Verified observation | Risk | Proposed action |
| --- | --- | --- |
| The [manifest](../package.json) supports Node 22.18+ with Node 26 type declarations. The [minimum-runtime job](../.github/workflows/ci.yml) passed its install, test and build steps locally on 22.18.0. | Newer declarations can admit unavailable APIs in paths the regression suite misses. Browser, filesystem and installed CLI checks run on current 22.x. | Confirm hosted results and review the type baseline when updating Node dependencies. |
| The [build](../tsconfig.build.json) emits into `dist/`. The [package check](../checks/installed-cli.mjs) permits every file under that directory. | An incremental local build could package obsolete output. | Compare a clean tarball inventory with a rebuild after an output is retired. Check expected files explicitly. |
| The [proxy client](../src/proxy.ts) reports 0.4.0 while the [session server](../src/session.ts) and package report 0.6.0. | Operators may misidentify the running build. | Confirm whether component versions are independent. Document the convention or align and test the identifiers. |

## Monitor before refactoring

- **Storage latency.** [Filesystem checks](../src/filesystem.ts) use synchronous metadata calls on the event loop. Slow storage could delay other requests and cancellation. Measure under representative workloads before changing the ordering of checks.
- **Proxy lifecycle.** [One function](../src/proxy.ts) coordinates discovery, queueing, cancellation, the send boundary and child cleanup. If extending it, preserve the [independent forwarding and shutdown checks](../test/proxy.test.ts). A transport interruption after an attempt can leave the effect unknown.
