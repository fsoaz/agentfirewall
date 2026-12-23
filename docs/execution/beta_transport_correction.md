# AF-5 — Beta transport correction

The owner approved the focused correction after reviewing draft PR #30 at `35fab3ec20cc75518a8302e1e677413eb6be338c`. The prior Critical work remains archived as AF-4. This amendment reopens its input accounting and installed protocol-boundary findings and preserves the original candidate, approvals, results and digests. The Engineering Squad pin is v1.0.2 at `1e321a422023baa00ba3239f1211d00b9a3f8b0a3c1383359cca7e3871fb5cd0`. [Shared review](https://chatgpt.com/s/t_6b2bb91ac8c08191a4ebbc0cd593e2a8) · [AF-4 specification](beta_plan.md) · [Archived AF-4 outcome](../../artifacts/AF-4/release_verification.md)

## Critical scope

The transport can retain an input charge when SDK negotiation consumes a message without passing it to the server channel. The connection can close earlier than its pending workload warrants. The installed entry also accepts negotiation beyond the verified legacy revision. Correct both at the CLI-only downstream boundary and retain the SDK server and existing authorization gateway. The proposed transport change neither widens grants nor changes the upstream connection and filesystem checks.

Allow ordinary pings and the exact `2025-11-25` legacy initialize request during opening. Verify the SDK's successful initialization result before admitting tools or forwarding notifications. Reject unsupported negotiation and premature requests with a correlated, redacted error. Discard non-request messages the CLI cannot consume before adding a byte charge. An inbound response has no consumer because this server originates no downstream requests. Continue to account for accepted requests and notifications until the existing delivery or settlement boundary, and release all retained state at shutdown. Preserve strict raw argument validation, the input and output ceilings, cancellation, child cleanup, canonical matching, and no retry after an uncertain protected send. [CLI](../../src/cli.ts) · [Transport](../../src/stdio.ts) · [API contracts](../standards/api_rules.md)

Use the existing dependencies and keep EOF and signal behavior. Exercise the exact emitted package in a disposable Linux consumer. Scope other MCP modes and external hosts separately. Preserve the approved product trust model and existing synthetic dashboard and example behavior.

| Criterion | Required verification |
| --- | --- |
| AF-5-A — Every valid frame has an accounting disposition. | `ACCOUNTING` covers discarded input without an admission or retained charge, subsequent healthy legacy traffic, handled request response, cancellation and shutdown. Verify configured bounds and child cleanup. |
| AF-5-B — Installed negotiation is limited to the verified legacy revision. | `PROTOCOL` checks opening ping, disallowed negotiation, early tool denial and successful exact legacy initialization. The installed observer checks zero probes and forwards on rejected requests and succeeding approved canonical operations. |
| AF-5-C — Preserve authorization, isolation and CLI contracts. | `REGRESSION`, `MINIMUM`, `LINUX`, `REVIEW` cover the full suite, builds on current and minimum Node, settled retention, Linux integration, installed CLI, and independent review of the candidate. Existing denied execution and uncertain-send guarantees remain prerequisites. |
| AF-5-D — Keep the next beta decision traceable. | `PACKAGE` verifies the rebuilt package inventory and digest. `HOSTED` covers the exact reviewed correction if remote delivery is authorized. `ONBOARDING` and `DELIVERY` stay independent gates. |

Runtime paths are `src/stdio.ts` and `src/cli.ts` if wiring needs adjustment. Verification paths are `test/stdio.test.ts`, `test/mcp.test.ts` and `checks/installed-cli.mjs`. Reconcile `README.md`, `docs/ARCHITECTURE.md` and `docs/standards/api_rules.md`. The plan and handoff live in `docs/execution/`. Reopen planning if a change affects supported host commitments, gateway or upstream behavior, or requires a dependency change.

## Release decisions

The owner directed removal of `artifacts/AF-4/agent-firewall-c9628f2-linux-verification.zip` from the branch tip and controlled access for future bundles. Update the adjacent checksum index and release record to reflect the deletion while preserving the evidence archive, original execution report and historical digests. The earlier artifact was publicly downloadable and remains in Git history. The owner authorized committing and pushing the corrective candidate to the existing draft PR #30, including its automatic preview, after successful local checks and independent review.

This correction is an engineering candidate. Formal beta delivery needs a distinct prerelease package version and a candidate-specific bundle, audit and review. Store candidate packages outside the public Git branch for future controlled distribution.

## Unresolved questions

- Prerelease version and bundle distribution channel?
- Independent Linux tester?
