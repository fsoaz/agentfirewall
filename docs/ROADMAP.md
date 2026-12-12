# Roadmap

## Implemented

The [milestone history](context/roadmap.md) covers the scripted dashboard, embeddable gateway, local MCP sessions, proxy, Linux filesystem integration and v0.6 CLI. The [product guide](PRODUCT.md) describes supported behavior. The repository does not identify an approved next release, deadline or feature set.

The [December 11 baseline](execution/test_evidence.md#december-11-2026-technical-baseline) records the full local Linux checks and a separate Node 22.18.0 install, regression run and CLI build.

## Outstanding verification

- **Minimum runtime in CI.** Confirm the new Node 22.18.0 job alongside the existing verification and security jobs on the next authorized pull request or push to main.

- **Release evidence.** The [installed-package results](execution/test_evidence.md#v06-installed-cli) identify a particular implementation commit. Later hardening results describe a working tree. For a release candidate, record its commit, runtime versions, [CI](../.github/workflows/ci.yml) results and installed tarball checks together. Distinguish local checks from hosted results.
- **Hosted demo and disclosure.** The [previous review](execution/test_evidence.md) left Vercel firewall and spending controls unverified and reported disabled private vulnerability reporting. Confirm the current settings with the owner before describing them as active. Keep [reporting instructions](../SECURITY.md) consistent with the available channel.

## Proposed improvements

The following are suggestions for prioritization. No delivery dates or owners have been assigned.

1. Resolve the filesystem root policy and add tests for the chosen behavior. Review [technical debt](TECHNICAL_DEBT.md) for the supporting evidence and other maintenance work.
2. Evaluate the existing CLI with an external developer and a representative MCP host. Record installation friction, discovery compatibility and observed allowed and denied forwarding before choosing another integration.

## Open decisions

- Who is the primary user, and should the next milestone focus on the CLI, source embedding or another integration?
- Which hosts and platforms should receive explicit compatibility testing?
- Should a configured root or its ancestors be allowed to contain symlinks?
- Are restart-based policy changes and in-memory evidence sufficient for the intended use?
- Should the dashboard remain a scripted demonstration? Remote access, identity and tenant isolation have no agreed design.
