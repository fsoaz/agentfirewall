# Roadmap

## Implemented

The [milestone history](context/roadmap.md) covers the scripted dashboard, embeddable gateway, local MCP sessions, proxy, Linux filesystem integration and v0.6 CLI. The [product guide](PRODUCT.md) describes supported behavior. Strict root validation and session-scoped replacement detection were committed in `70a4da8`. The locked Linux fixture uses filesystem server 2.4.3. [Root validation evidence](execution/test_evidence.md#strict-root-validation) · [2.4.3 compatibility evidence](execution/test_evidence.md#filesystem-server-243-compatibility)

The [December 12 technical baseline](TECHNICAL_BASELINE.md) records local results for the hardening work on top of `4441902` with filesystem server 2.4.1. [Hosted CI on `35193a5`](https://github.com/fsoaz/agentfirewall/actions/runs/49198005577) passed all four jobs, including the Linux filesystem and installed CLI checks with the 2.4.3 fixture.

**Next engineering action:** Select an exact release candidate and [verify it](execution/current_task.md#recommended-next-action), including hosted CI and the installed tarball. The Codex CLI pilot remains pending.

## Codex CLI pilot

The confirmed next objective is to evaluate the [onboarding and implementation workflow](PRODUCT.md#confirmed-pilot-objectives) on Linux. No pilot result or release date has been established.

1. Select a representative repository, feature and tests. Verify Codex CLI discovery and invocation of `files.read`.
2. Test direct-access restrictions separately from MCP denials using a protected tree and a separate writable workspace. Verify automatic relaunch is disabled and exercise [operator-reviewed recovery](../README.md#planned-codex-cli-pilot).
3. Evaluate the completed feature and test results. Correlate granted and denied requests with authorization outcomes and independent upstream observations. Count discovery separately from protected reads and keep sensitive contents out of evidence.

## Outstanding verification

- **Release evidence.** Select an exact candidate and verify its installed tarball, runtime matrix and hosted CI, including CodeQL. Repeat verification for any changed candidate.
- **External compatibility.** Verify [strict root migration](../README.md#migrating-an-existing-filesystem-policy) against real Linux installations. Existing repository examples use direct paths. External deployment compatibility remains unverified.
- **Hosted demo and disclosure.** Vercel firewall and spending controls remain unverified. GitHub private vulnerability reporting was still disabled at the `6248bcd` handoff. Follow the [private contact instructions](../SECURITY.md) and confirm any changes with the owner.

## Proposed improvements

The following are suggestions for prioritization. No delivery dates or owners have been assigned.

1. Observe an external developer installing the CLI and use the results to simplify setup before selecting another integration.
2. Evaluate stricter package inventory checks and runtime type compatibility using the [technical debt assessment](TECHNICAL_DEBT.md).

## Open decisions

| Priority | Decisions still needed |
| --- | --- |
| High | Which information may enter the protected tree, and how may Codex use returned text? |
| High | Which access guarantees must extend beyond MCP, and how will the host restrict direct access? |
| High | Who assigns task permissions, and how should the workflow respond to an ordinary denial? |
| Medium | Which repository and feature represent the pilot? Will the 4,096-byte limit accommodate the required documents? |
| Medium | Are restart-based policy changes and in-memory evidence sufficient, or do operators need live revocation or longer retention? |
| Medium | How should the CLI be distributed and released beyond local tarballs? |
| Lower | Which additional hosts and platforms warrant support? Should the dashboard remain a scripted demonstration? Remote access, identity and tenant isolation have no agreed design. |
