# AF-5 transport correction verification

Candidate `d4ca34b0b1444bbae2ed7509c5da5ed6297618f1` passed local verification, independent security review and hosted CI in draft PR #30. Formal beta acceptance remains blocked on independent developer onboarding and separate owner delivery approval. [Draft PR #30](https://github.com/fsoaz/agentfirewall/pull/30) · [Exact-candidate Actions run](https://github.com/fsoaz/agentfirewall/actions/runs/51330984454)

The correction discards responses and notifications with no recipient before reserving pending input bytes. It also restricts the installed CLI to legacy MCP `2025-11-25` and permits opening pings. The pinned handoff preserves the existing grant, filesystem, cancellation and cleanup contracts. [Approved scope](../../docs/execution/beta_transport_correction.md) · [Protocol 2.0 handoff](../../docs/execution/beta_transport_handoff.json)

- `npm test` passed 63 tests on Node 22.23.4 and 22.18.0. Retention, build, Linux filesystem and exact frozen installed CLI checks passed. The installed observer counted zero rejected protocol or argument probes and forwards, two granted primary forwards, and child cleanup.
- Two clean packs produced identical CLI tarballs at SHA-256 `d9e376aa4bd3b6612109c3983337d60cfa129bc3b92565d1c6e6117c18cdbbc3`. This engineering build retains the existing `0.6.0` version. The source and consumer audits reported zero advisories. The upstream fixture reported one low advisory.
- The independent security reviewer matched the exact Git diff and the observed local checks. Hosted CI passed all four jobs, browser checks and the authorized preview. CodeQL reported zero findings on an analyzed merge tree identical to the candidate tree.
- The owner confirmed that the original AF-4 ZIP remains publicly available as verification evidence. An unauthenticated GitHub download from the corrected revision matched its original ZIP bytes and checksum. [AF-4 public availability record](../AF-4/release_verification.md#public-artifact-availability)

The local evidence archive holds test results, audit summaries, package inventory, the reviewed change list, and hosted records. The engineering tarball is kept separately for controlled verification. [Execution report](execution-report.json) · [Evidence archive](verification-evidence.zip)
