# AgentFirewall beta candidate verification

**Disposition.** Verified engineering candidate for independent Linux onboarding. The release decision is **no-go** while outside onboarding and separate owner delivery approval remain open. No beta release was published and no production deployment was performed.

The recorded candidate is `c9628f2ee38ef53d4b066e937740398b412c5c73`. Its tree is `971db2be14e49b5b54955a671ecd2d310662f6a2`. The package identifies as `0.6.0`. Its CLI tarball SHA-256 is `598240b7382f7d21be7d4d37684685bcc9a6222536d05bc3ddb3ddbad0cd68ff`. Verify the ZIPs with the adjacent `SHA256SUMS`. [Draft PR #30](https://github.com/fsoaz/agentfirewall/pull/30) · [Follow-up transport correction](../../docs/execution/beta_transport_correction.md)

## Public artifact availability

The AF-4 verification ZIP was committed to the public AgentFirewall repository in authorized evidence commit `35fab3e`, associated with draft PR #30. It is publicly downloadable through GitHub regardless of the pull request's draft status.

The owner confirmed that the ZIP may remain available as verification evidence. It remains an unreleased verification candidate. Formal beta delivery, release endorsement and production-readiness claims require separate approval and evidence. Independent external onboarding and explicit owner approval for formal beta delivery remain outstanding.

A later removal from the branch tip cannot establish withdrawal of copies that were already accessible.

## Changes

The installed CLI checks `files.read` arguments before SDK normalization, enforces downstream stdio admission and write budgets, and closes the upstream on transport failure. It requires well-formed decoded Unicode in successful filesystem results. The exact canonical grant, pre-send filesystem checks, release semantics and uncertain-send behavior retain their existing contracts. Package verification now accepts a frozen consumer bundle and exercises the installed CLI against it. [Change history and baseline](../../docs/execution/beta_assessment.md) · [Plan, backlog and decisions](../../docs/execution/beta_plan.md) · [Migration notes](../../docs/execution/beta_release_notes.md)

## Release gates

| Gate | Candidate outcome |
| --- | --- |
| Deterministic fail-closed authorization | **Pass.** Core and installed regression checks verified exact grants, wire-shape rejection and stable redacted denials. Controlled wire tests observed zero denied adapter entries and a later successful canonical call. |
| No known authorization bypass within the documented threat model | **Pass for reviewed scope.** Independent revision-bound review found no known authorization bypass or unresolved high or critical finding. |
| Canonical resource binding and zero denied protected execution | **Pass.** The installed observer counted two primary approved forwards to the same canonical file and zero rejected-argument probes or forwards. The Linux integration confirmed zero denied forwards and tested root and mapped-file mutations. Counts measure MCP requests and responses. |
| Isolation and permission integrity | **Pass.** Regression tests cover separate runs, policy snapshot and restart, grant reversal, empty grants, cancellation and release. |
| Bounded runtime resources | **Pass for the installed scope.** Controlled stdio checks covered aggregate input, 32 request slots, 32 output frames, output bytes, one active write, timeout and cancellation. The installed process closed at the input limit and reaped its child. The settled journal and proxy retention checks also passed. |
| Regression, integration and negative tests | **Pass.** `npm test` passed 62 tests on Node 22.23.4 and 22.18.0. The minimum build, filesystem and installed CLI checks passed. The browser checks passed with report parity, downloads and mobile layout. |
| Hosted CI and scanning | **Pass.** Four hosted jobs passed. The PR merge commit `ae7c83dcfe3bea00a2c15dca09dd24328a9ec112` has the exact candidate tree. CodeQL reported zero results, errors and warnings for that tree. The hosted secret scan passed. The authorized Vercel preview check succeeded. [GitHub Actions](https://github.com/fsoaz/agentfirewall/actions/runs/51240212740) |
| Reproducible artifact and installation | **Pass.** Two fresh source trees built byte-identical CLI tarballs. Two fresh locked production consumers each installed 17 packages and had identical normalized inventories. The exact locked installed CLI check passed. Source and locked consumer audits found zero advisories. The separate upstream audit reported one low-severity Hono AWS Lambda adapter advisory. [Reproduction commands](../../docs/standards/testing.md#reproduce-the-release-bundle) · [Advisory](https://github.com/advisories/GHSA-fchq-xxfc-3c5m) |
| Independent developer onboarding | **Open.** A maintainer followed the frozen bundle's guide in a fresh synthetic installation. The owner confirmed that an outside tester is unavailable. The older alpha issue is separate from this candidate. [Older alpha issue](https://github.com/fsoaz/agentfirewall/issues/27) |
| Documented environments and limitations | **Pass.** Verified installed configuration is unprivileged Linux x86-64, the SDK 2.5.0 legacy client at MCP `2025-11-25`, and filesystem upstream 2.5.0. Local installed checks used Node 22.23.4 and upstream Node 24.23.0. Hosted checks added Node 22.24.0 and upstream Node 24.24.0. Broader host combinations, modern negotiation and external migration are unverified. |
| Independent reviews and human delivery | **Reviews completed with release no-go.** A reviewer separate from implementation passed the exact source and artifact. A fresh independent reviewer assessed release readiness with hosted evidence. Outside onboarding and owner delivery approval remain open. |

## Operating limitations

The operator controls the policy, executable and filesystem tree throughout startup and reads. The separate upstream process opens files, so successful checks establish the MCP forwarding boundary. They leave OS file-open races and restrictions on direct access to the host and operator. Root invalidation requires reviewed manual restart and reconnection. Audit history is bounded and in memory. Returned Unicode is validated after upstream decoding. The dashboard remains a scripted synthetic demonstration. [Threat model](../../docs/ARCHITECTURE.md)

GitHub Dependabot alerts and private vulnerability reporting were observed disabled during baseline assessment. Existing PR scans and the documented private disclosure route remain available. Continuous monitoring and repository settings stay in backlog item AF-4-H. [Risk register](../../docs/execution/beta_assessment.md#risk-register) · [Disclosure route](../../SECURITY.md)

## Review records

The approved specification and Critical handoff are pinned at `df410a5f0f7edfecd006399a00298f7868bf1c68` and `e77ef65aabbce18317acd0df8987cf5f4927d6e3`. The paired execution report records open gates against the same result. Logs, inventories, advisory reports, hosted job metadata and source tree identity are retained in the accompanying evidence archive. [Protocol execution report](execution-report.json) · [Critical handoff](../../docs/execution/beta_handoff.json)

## Evidence archive closeout

The owner authorized the evidence commit and push to `fs/agentfirewall-beta` in draft PR #30. The scope is `artifacts/AF-4/`. The archive records the source candidate and the checks observed before this evidence commit. Attaching evidence to the PR preserves the original candidate SHA and tarball digest.

The closeout uses the pinned Engineering Squad v1.0.2 Fast record for reversible evidence-only work. Check archive integrity and internal hashes, scan archive contents for secrets, validate the original protocol pair, and verify that the commit adds only the AF-4 files. The beta gate disposition remains open as recorded above.
