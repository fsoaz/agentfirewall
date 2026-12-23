# Roadmap

## Implemented

The [milestone history](context/roadmap.md) covers the scripted dashboard, embeddable gateway, local MCP sessions, proxy, Linux filesystem integration and v0.6 CLI. The [product guide](PRODUCT.md) describes supported behavior. Strict root validation and session-scoped replacement detection were committed in `70a4da8`. The locked Linux fixture uses filesystem server 2.5.0. [Root validation evidence](execution/test_evidence.md#strict-root-validation) · [2.4.3 compatibility evidence](execution/test_evidence.md#filesystem-server-243-compatibility)

The [December 12 technical baseline](TECHNICAL_BASELINE.md) records local results for the hardening work on top of `4441902` with filesystem server 2.4.1. [Hosted CI on `35193a5`](https://github.com/fsoaz/agentfirewall/actions/runs/49198005577) passed all four jobs, including the Linux filesystem and installed CLI checks with the 2.4.3 fixture.

## Codex CLI pilot

The first controlled Linux Codex CLI pilot (AF-2) completed on December 18, 2026 at `35193a5`. Codex implemented and tested a fixture feature using approved MCP context. The review confirmed zero denied forwards, the tested host isolation controls, and operator-reviewed recovery. The acceptance applies to the disposable Linux setup with synthetic resources. [Pilot closeout](execution/pilot/AF-2/closeout.md) · [Pilot objectives](PRODUCT.md#confirmed-pilot-objectives)

## Developer Alpha

The owner closed Developer Alpha v0.6.0 on December 22, 2026 after completing Linux onboarding on the frozen `3255c1c` candidate. The external Linux onboarding check remains open in issue #27. [Owner closeout](execution/developer_alpha_onboarding.md#owner-closeout) · [GitHub issue #27](https://github.com/fsoaz/agentfirewall/issues/27)

## Outstanding verification

- **Public prerelease.** The AF-3 delivery record defers publication until external onboarding is validated. Publication requires separate owner authorization. Repeat candidate-specific verification for any changed package. [AF-3 delivery record](../artifacts/AF-3-delivery-0.6.0/delivery.md)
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
| Medium | Which external onboarding workflow should be evaluated next? Will the 4,096-byte limit accommodate its documents? |
| Medium | Are restart-based policy changes and in-memory evidence sufficient, or do operators need live revocation or longer retention? |
| Medium | How should the CLI be distributed and released beyond local tarballs? |
| Lower | Which additional hosts and platforms warrant support? Should the dashboard remain a scripted demonstration? Remote access, identity and tenant isolation have no agreed design. |
