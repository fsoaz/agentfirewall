# AgentFirewall repository guidelines

## Scope and priorities

These instructions apply repository-wide. Read relevant implementation, tests, and documentation before editing. Follow more specific directory guidance where present without weakening the security invariants below.

AgentFirewall authorizes MCP tool calls against host-owned, per-run grants before dispatch. The installed Linux CLI mediates a selected filesystem read capability; the dashboard demonstrates scripted synthetic replays. Neither is a general-purpose sandbox or prompt-injection detector.

Prioritize security and correctness, then reliability, maintainability, simplicity, and measured performance. Do not trade away an authorization guarantee for convenience.

Before extending the authorization boundary, check the [product rules](docs/PRODUCT.md) and [threat model](docs/ARCHITECTURE.md). Distinguish pilot objectives from supported capabilities.

## Non-negotiable security invariants

- Keep `AuthorizationGateway.invoke` as the sole gateway tool-dispatch entry point. Do not introduce alternative execution paths that bypass authorization.
- Treat tool proposals, arguments, selectors, document contents, and upstream responses as untrusted. Grants, tool definitions, mappings, and executable configuration belong to the trusted host/operator.
- Validate exact argument shapes; separate selectors from structured-cloneable payloads. Resolve canonical resource IDs using metadata only. Validators and resolvers must not perform protected reads or writes.
- Require an exact tool-and-canonical-resource grant match before dispatch. Missing grants, malformed requests, unknown tools/resources, and policy errors must fail closed. Every denied request must cause zero adapter dispatches.
- Execute protected operations only inside authorized adapters, selecting the resource exclusively by its authorized canonical ID, never by an unchecked selector or payload field.
- Preserve per-run isolation and release semantics: release closes admission immediately, including pending resolution; an already-entered adapter may finish. Do not share mutable grant, journal, or effect state across runs.
- Record authorization before adapter entry and execution outcomes separately. An allowed decision does not prove execution succeeded. Report effects from observed adapter activity, not inferred authorization.
- Keep protected values, raw errors, tool arguments, and sink payloads out of public reports, diagnostics, and logs. Use synthetic fixtures and disposable test resources; never expose credentials or real private data.

## MCP, filesystem, and CLI boundaries

- Expose only configured capabilities. Preserve startup and fresh pre-forward discovery checks; invalidate mismatched sessions and require reconnecting. Do not treat advertised descriptors as proof of upstream implementation integrity.
- Never automatically retry an interrupted or uncertain upstream send. After a send attempt, transport failure can leave the upstream effect unknown. Preserve session and child-process cleanup on failures.
- Keep `validate` offline. Read the policy file and reject explicit `..` root components before normalization. Do not inspect configured resources, roots, executables or packages, or launch configured programs. `doctor` may verify executables and discovery but must never invoke upstream tools. `serve` loads policy once per process.
- Require searchable, link-free directories from `/` through the root before running the configured executable. Preserve the original root device and inode checks before mapped-file preflight, immediately before connection and after discovery. Allow a valid ancestor replacement when the original root identity is preserved.
- Authorize logical IDs before any request-time filesystem probes. After fresh discovery, consume the single-use send callback before invoking it. Recheck root identity, hierarchy and mapped file synchronously at the send boundary, with cancellation checks on both sides.
- A detected root failure permanently closes admission even during cancellation. Drain waiters and close the upstream. A mapped-file failure alone must leave the session usable. Neither failure may forward a protected request.
- Preserve filesystem containment and fresh metadata checks. Reject symlinks, multiply linked files, non-regular files, and files exceeding 4,096 bytes; independently validate bounded returned UTF-8 text and agreement between text and structured results.
- Do not claim race-free filesystem isolation: the operator controls the tree during reads, and the upstream opens paths in a separate process. MCP wire counts are not OS-level file-open evidence.
- Preserve CLI exit codes, stdio protocol integrity, package entry points, and production-only installation behavior. Do not mix ordinary logging into MCP stdout.

## Repository map and contracts

- `src/`: CLI, policy loader, MCP runtime and proxy, filesystem mapping, authorization gateway, tool/report contracts, synthetic fixtures, replays, HTTP server. `src/core.ts` defines the authorization core.
- `web/`: dashboard HTML, CSS, JavaScript.
- `examples/`: direct gateway, native MCP, and synthetic proxy examples.
- `test/`: Node regression tests. `checks/`: browser, retention, filesystem, and installed-package verification.
- `docs/PRODUCT.md`: supported features and confirmed authorization rules.
- `docs/ARCHITECTURE.md`: architecture and threat model.
- `docs/ROADMAP.md` and `docs/TECHNICAL_DEBT.md`: outstanding work, proposals and open decisions. Treat proposed changes as unapproved until confirmed.
- `docs/standards/api_rules.md`: HTTP and tool contracts.
- `docs/execution/test_evidence.md`: historical verification evidence.
- `README.md`: supported usage, setup, limitations, and demonstrations; `package.json` defines executable development commands.

Preserve public API/report contracts, including reason codes, event references, observed effect counts, and schema versioning. Keep dashboard and downloaded JSON consistent with the API response. Preserve the default HTTP server export for Vercel and direct-execution loopback listener. Update affected contracts, consumers, tests, and documentation together when behavior changes.

## Engineering and implementation discipline

- Evaluate proposed solutions independently. Identify weak assumptions, hidden dependencies, counterarguments, failure modes, and regression risks. Explain technically flawed approaches and recommend alternatives; revise conclusions when evidence warrants it.
- For complex changes, investigate first and establish a plan with acceptance criteria. Consider alternatives and explain significant trade-offs. Ask only when missing information materially affects the implementation; otherwise state reasonable assumptions.
- Keep changes focused, minimal, and maintainable. Fix root causes and respect established architecture. Avoid speculative abstractions, unnecessary dependencies, broad refactors, or unrelated edits.
- Preserve existing behavior unless the requested change requires otherwise. Do not silently weaken security, change public contracts, broaden permissions, or introduce breaking changes.
- Follow existing TypeScript/JavaScript conventions: two-space indentation, double quotes, semicolons, ESM, explicit `.ts` local TypeScript imports, camelCase functions/variables, PascalCase classes/types, strict TypeScript. Name Node tests `*.test.ts` and use behavior-based descriptions with `node:test` and `node:assert/strict`.
- Preserve unrelated working-tree changes. Do not commit, push, merge, publish packages, or deploy unless authorized. Never bypass failing checks merely to obtain a passing result.

## Engineering Squad workflow

Use the separate private Engineering Squad checkout at [v1.0.2](https://github.com/fsoaz/engineering-squad/releases/tag/v1.0.2), pinned to `1e321a422023baa00ba3239f1211d00b9a3f8b0a3c1383359cca7e3871fb5cd0`. Verify the checkout against that commit and read its `AGENTS.md`, relevant Skills, and required references. Follow the [installation guide](https://github.com/fsoaz/engineering-squad/blob/v1.0.2/docs/installation.md) when refreshing local Skill packages. Follow AgentFirewall’s security invariants and verification requirements in this file.

Formal handoffs and execution reports continue to use protocol `2.0`. Use the paired validator from the pinned revision. It rejects duplicate JSON fields at any depth and accepts literal square brackets in specification paths, allowed paths, and reported paths. Validate archived pairs with their recorded framework revision. See the [handoff protocol](https://github.com/fsoaz/engineering-squad/blob/v1.0.2/protocols/engineering-handoff.md#validation).

- **Fast:** Use one compact record for routine, reversible work. Record the base and framework revisions, authority, allowed paths, acceptance criteria, checks, and closeout evidence. See the [adoption task](docs/execution/current_task.md#engineering-squad-adoption-af-1).
- **Standard:** Use a pinned specification, protocol 2.0 handoff and execution report, and review the actual diff and evidence against the criteria. Keep these records in the engineering workflow and follow the project’s existing public API and report contracts.
- **Critical:** Use the Standard records for work involving authorization, permissions, sensitive data, irreversible effects, or uncertain material risk. Obtain explicit human planning approval before execution, an independent security review of the delivery candidate, and human delivery approval.

## Development commands

Use Node.js 22.18 or later for the host. Use the separate Node 24 executable and locked upstream fixture for Linux filesystem integration; follow the README setup.

| Command | Purpose |
| --- | --- |
| `npm ci` | Reproducible dependency installation from the lockfile |
| `npm run check` | TypeScript check without emission |
| `npm test` | Type check and Node regression suite |
| `node --expose-gc checks/retention.mjs` | Journal and proxy retention checks |
| `npm start` | Local dashboard at http://127.0.0.1:3000 |
| `npx playwright install chromium` | Browser prerequisite |
| `npm run test:browser` | Dashboard, replay and download checks |
| `npm run build` | Emit JavaScript CLI into dist/ |
| `npm pack` | Build and package local installation tarball |
| `npm run test:filesystem` | Linux upstream filesystem integration |
| `npm run test:cli` | Built and installed CLI verification |

The last two checks require the separate Linux fixture and `NODE24_BIN`; use the README commands rather than assuming they are available.

For runtime, dependency or build changes, reproduce the [minimum-runtime job](docs/standards/testing.md#minimum-runtime) under Node 22.18.0 in addition to the full checks on current Node 22.x.

## Verification and definition of done

For behavioral changes, run `npm test` and the checks relevant to the affected boundary. For documentation-only changes, inspect the diff and validate referenced paths, commands, and claims.

| Changed boundary | Additional verification expectations |
| --- | --- |
| Gateway or grants | Allowed execution; zero dispatch for denials and policy failures; isolation and release/concurrency regressions when affected |
| MCP proxy or sessions | Allowed/denied forwarding, canonical mapping, discovery mismatch, interruption without retry, cleanup as applicable |
| Filesystem or policy | Unprivileged Linux fixture, root mutation and recovery, containment/link/type/size checks, valid bounded reads and policy lifecycle. Correlate denials with zero metadata probes and independently observed zero protected forwards. Count discovery separately. |
| CLI, dependencies, build or packaging | Build and installed CLI check; verify consumer installation and package contents |
| Dashboard, HTTP or report | Browser check, API/download parity, redaction and effect evidence; verify hosted entry-point compatibility when affected |

Add regression tests for changed behavior, including negative paths. Assert actual adapter or upstream request counts where applicable; a denial response alone does not establish zero dispatch. Do not invent results or substitute old evidence for a fresh run.

Update relevant documentation when behavior or guarantees change. Describe only demonstrated scope: scripted fixture signals are not general injection detection, mediated tool authorization is not arbitrary-code confinement, and controlled filesystem checks are not end-to-end exfiltration prevention. Distinguish implementation, verified evidence, limitations, and planned capabilities.

Before handoff, review the diff for unintended changes, security regressions, secret exposure, and contract drift. Report what changed, why, verification commands and actual outcomes, checks not run with reasons, unresolved risks, and material assumptions. A blocked check is not a pass.

## Commits and pull requests

When authorized, use short imperative subjects such as `feat: add replay scenario` or `docs: update report contract`. Describe behavior and security impact, verification commands and outcomes, limitations, and relevant issues. Attach screenshots for visible dashboard changes. Keep evidence in scope and do not claim a release or deployment was verified without checking it.
