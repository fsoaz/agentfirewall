# AgentFirewall beta assessment and evidence

## Starting maturity

The starting revision was `99a01c6f8d5a6408c75e94c7b9af5dc8b7e1a190`. Developer Alpha v0.6.0 was closed on an older candidate, `3255c1c`, after owner onboarding. The starting revision changed the packaged file inventory, toolchain and Linux filesystem fixture. A fresh review classified the starting revision as Developer Alpha. It found no confirmed cross-grant read and found gaps in installed wire validation, downstream transport bounds and validation of decoded text. The independent baseline review recommended **no-go for beta**. [Alpha closeout](developer_alpha_onboarding.md#owner-closeout) · [Beta backlog and decisions](beta_plan.md)

## Fresh baseline verification

The principal used unprivileged Fedora 45 x86-64, UID 1000, current Node 22.23.4 and npm 10.9.9. Separate clean source trees came from `git archive` of the baseline commit. The minimum job used Node 22.18.0. The separately locked upstream used Node 24.23.0 and filesystem server 2.5.0. The existing workspace fixture had drifted to 2.4.3, so verification used fresh locked installs. An initial offline installation lacked exact cached tarballs. Installation from the registry completed without lock changes. Process and browser checks initially hit sandbox restrictions. The rerun used disposable resources with process and loopback access. The browser rerun downloaded Playwright's required Chromium v1259, using its Ubuntu fallback build on Fedora.

| Evidence | Observed baseline result |
| --- | --- |
| `npm test` on 22.23.4 | 52 pass, 0 fail, 0 skip. |
| `npm ci`, `npm test` and `npm run build` on 22.18.0 | 52 pass, 0 fail, 0 skip. Build passed. |
| `node --expose-gc checks/retention.mjs` | Pass. Settled heap change was 20,976 bytes for the journal and −1,286,856 for the proxy. This check exercises settled retention through an in-memory transport. |
| `npm run test:browser` | Pass. Both replays, report downloads, and mobile layout. |
| `npm run test:filesystem` | Pass. Two direct reads, two granted primary mediated forwards to the same canonical fixture and zero denied forwards. Root scenarios completed with separate discovery and upstream counts. |
| `npm run test:cli` | Pass. Zero invalid-policy process launches, zero upstream tool calls during doctor, twenty invalid root starts without a configured launch, two granted primary forwards, and policy restart and empty-grant checks. |
| Two clean `npm pack` runs | Byte identical. Tarball SHA-256 `b24589697b69bebe89b1b392b847a9bb6f160bee0990d1eb378a086df23a11f6`. Both pack runs used Node 22.23.4 and npm 10.9.9. |
| Two `npm ci --omit=dev --ignore-scripts` runs with frozen consumer lock plus production audit | Both installed 17 packages with identical normalized dependency inventories. The production SBOM generated and the audit reported zero advisories. The installed verification harness also exercised the byte-matched baseline tarball in frozen mode. |
| Exact-revision hosted CI | All four jobs passed, including full Linux suite, browser, both audits and SBOM, minimum Node, redacted history scan and CodeQL. The independent reviewer confirmed the installed and Linux completion markers in the hosted log. [GitHub Actions](https://github.com/fsoaz/agentfirewall/actions/runs/51223006539) |
| Fresh source and fixture audits | Source reported zero advisories. Fixture reported one low advisory in Hono's AWS Lambda adapter. The approved fixture is a local stdio executable. Both audit gates exited 0. [Advisory](https://github.com/advisories/GHSA-fchq-xxfc-3c5m) |
| Independent assessment | A separate review context matched the baseline Git object, reran core, gateway and policy suites and verified the scan and onboarding state. It found no confirmed cross-grant read and withheld beta acceptance because strict shape, transport bounds, decoded text and independent onboarding were open. |

The filesystem observer counts MCP requests and responses. The operator-owned filesystem trust model continues to apply. The counts do not establish OS-level file-open evidence. SHA-256 identifies the exact artifacts used in verification.

## Change history and review provenance

| Revision | Work | Review and evidence |
| --- | --- | --- |
| `df410a5` | Approved revised Critical specification with limits, compatibility and implementation order. | Owner approved the revised specification and separately authorized the local `fs/` branch and commits. |
| `e77ef65` | Critical protocol 2.0 handoff for AF-4. | Pinned v1.0.2 Draft 2020-12 handoff validator passed. Independent verification applies to the actual candidate and evidence. |
| `b1c0540` | Validate well-formed decoded filesystem text. | A separate Security Engineering agent implemented C1 and ran the locked Linux check. A fresh independent reviewer inspected the C diff, reran the type check, and found no blocker in C. Each invalid returned result had one independently observed authorized send and response, no retry, and a subsequent healthy read after reconnect. |

The principal used native agent dispatch with distinct assignments covering Architecture, Backend, Security, QA, DevSecOps, Developer Experience, Product and Independent Review. Initial observation and implementation assignments are distinct from final independent review. The framework checkout and explicit skill reads were verified at v1.0.2. Native skill-selection telemetry was unavailable.

## Risk register

| Risk | Baseline observation and impact | Disposition and owner |
| --- | --- | --- |
| R1, medium | Normalization can obscure whether the original request matched the strict argument contract. The exact canonical grant still gates protected dispatch. | AF-4-A, Security and Backend. Release blocker until installed validation and independently observed zero protected activity are reviewed. |
| R2, medium | The per-tool cap and read buffer do not bound all pending stdio work and writes on the baseline. Availability of a CLI session can be affected. | AF-4-B, Architecture and Backend. Release blocker until upstream cleanup and resource ceilings are measured on the installed path. |
| R3, medium | A size check alone does not establish well-formed decoded Unicode. | AF-4-C, Security and Backend. Local fix independently reviewed. Final candidate evidence pending. |
| R4, medium | The latest independent host-workflow evidence predates the candidate. Negotiated modes and external operator friction depend on exact artifact and host. | AF-4-D/F, QA, Product and Developer Experience. External independent onboarding required. [Open alpha tester issue](https://github.com/fsoaz/agentfirewall/issues/27) |
| R5, medium | The operator remains responsible for direct access controls and review before restart. No root identity persists across processes. | Product and Security retain this trust assumption. Verify any newly advertised host configuration before expanding scope. |
| R6, medium | Dependabot alerts and private vulnerability reporting are disabled. GitHub API reported no active main branch rules. Repo configuration changes need owner authorization. | AF-4-H, DevSecOps. Use current workflow audit, CodeQL, secret scan and published private contact for present evidence. Review continuous monitoring and required checks with the owner. [Disclosure route](../../SECURITY.md) |
| R7, low | The current fixture audit reported one advisory for a Hono runtime adapter outside the exercised Linux stdio configuration. | DevSecOps tracks updates. Refresh the finding on candidate audit and before distribution. |

The exact-revision CodeQL query returned no results and the main branch had no open CodeQL alerts at observation time. The Dependabot alert API returned that the feature is disabled. A scan result cannot establish the absence of authorization defects. Independent candidate review and verified runtime evidence remain required. [Hosted checks](https://github.com/fsoaz/agentfirewall/actions/runs/51223006539)
