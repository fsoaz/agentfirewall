# Engineering handoff

## Verified state

Local and GitHub `main` matched at `6248bcd` after [PR #13](https://github.com/fsoaz/agentfirewall/pull/13). The [post-merge run](test_evidence.md#post-merge-verification) passed all four jobs. Both Node 22.18.0 and 22.23.5 passed 49 tests with no skips. The full Linux integrations ran on 22.23.5.

The v0.6 CLI merged in `980ec34`. The [original installation checks](test_evidence.md#v06-installed-cli) covered `c65f9dd`. The current package is private and installs from a [local tarball](../../README.md#install-the-filesystem-cli-on-linux). The earlier `v0.5.0` tag is local. No GitHub release or next milestone was listed at handoff.

## Decisions to preserve

- Keep [AuthorizationGateway.invoke](../../src/core.ts) as the only dispatch path. The host owns per-run grants. Require an exact tool and canonical resource match before adapter entry. Record authorization, execution and observed effects separately.
- Keep policy validation offline and doctor limited to prerequisite checks and discovery. Serve loads policy once per process. Changes require restart. Recheck discovery before forwarding, invalidate mismatched sessions and never retry an uncertain send.
- The [filesystem adapter](../../src/filesystem.ts) checks mapped locations at startup and rechecks granted reads. The operator controls the tree while the upstream opens paths separately. Wire counts measure MCP requests. The [dashboard](../PRODUCT.md#scripted-replay-demonstration) demonstrates synthetic replays only.

## Unresolved findings

GitHub listed no open issues or pull requests at handoff. The [proxy](../../src/proxy.ts) identifies itself as 0.4.0 while the [session](../../src/session.ts) and package use 0.6.0. Confirm whether independent versioning is intentional. No interoperability failure was demonstrated. Stale build output in tarballs and gaps between Node 26 declarations and the minimum runtime remain [risks to test](../TECHNICAL_DEBT.md#medium-priority-for-compatibility-and-packaging).

## Recommended next action

**Decide how to handle symlinks in the configured root and its ancestors.** This is a proposal awaiting a policy decision. The [CLI](../../src/cli.ts) follows links when checking the directory. The mapping resolves the root before rejecting links below it. Existing tests cover linked descendants and leave the root and ancestor cases open.

1. Ask the maintainer whether deployments rely on linked roots or ancestors. Decide separately for each whether to permit resolution or reject at startup. Document the compatibility impact before changing behavior.
2. Prepare [Linux integration prerequisites](../../README.md#verify-the-filesystem-integration-on-linux) with a Node 22.x host, a separate Node 24 executable in `NODE24_BIN`, both locked installs and disposable trees. Add cases for a real directory, linked root, linked ancestor and linked descendant.
3. Verify doctor and serve startup against the agreed policy. For accepted trees, observe granted reads and zero denied forwards. For rejected trees, verify startup fails without tool calls. Preserve offline validation and the operator-controlled tree assumption.
4. Run `npm test`, `npm run test:filesystem` and `npm run test:cli`. Record the revision, runtimes and observed counts and update the [architecture](../ARCHITECTURE.md#filesystem-cli-and-mcp-proxy) and installation guidance together.

See the [roadmap](../ROADMAP.md) for release, operational and product decisions still open.
