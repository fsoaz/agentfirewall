# Roadmap

## Implemented

The [milestone history](context/roadmap.md) covers the scripted dashboard, embeddable gateway, local MCP sessions, proxy, Linux filesystem integration and v0.6 CLI. The [product guide](PRODUCT.md) describes supported behavior. The repository does not identify an approved next release, deadline or feature set.

The [December 11 baseline](execution/test_evidence.md#december-11-2026-technical-baseline) records the full local Linux checks and a separate Node 22.18.0 install, regression run and CLI build. [Hosted CI](execution/test_evidence.md#hosted-ci-verification) passed the minimum-runtime, full verification and security jobs on `540bf58`. The [post-merge run](execution/test_evidence.md#post-merge-verification) also passed on `6248bcd`, including production-only CLI installation and Linux filesystem checks.

## Outstanding verification

- **Release evidence.** No release candidate has been selected in the repository. When one is chosen, match its exact revision to the runtime versions, hosted checks and installed tarball results. Repeat verification for any changed candidate.
- **Hosted demo and disclosure.** Vercel firewall and spending controls remain unverified. GitHub private vulnerability reporting was still disabled at the `6248bcd` handoff. Follow the [private contact instructions](../SECURITY.md) and confirm any changes with the owner.

## Proposed improvements

The following are suggestions for prioritization. No delivery dates or owners have been assigned.

1. Decide whether symlinks are permitted in the configured root and its ancestors before changing behavior. The [engineering handoff](execution/current_task.md#recommended-next-action) lists prerequisites and acceptance checks. Track version metadata and package inventory risks in [technical debt](TECHNICAL_DEBT.md).
2. Evaluate the existing CLI with an external developer and a representative MCP host. Record installation friction, discovery compatibility and observed allowed and denied forwarding before choosing another integration.

## Open decisions

- Who is the primary user, and should the next milestone focus on the CLI, source embedding or another integration?
- Which hosts and platforms should receive explicit compatibility testing?
- Should a configured root or its ancestors be allowed to contain symlinks?
- Are restart-based policy changes and in-memory evidence sufficient for the intended use?
- Should the dashboard remain a scripted demonstration? Remote access, identity and tenant isolation have no agreed design.
