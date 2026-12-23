# AgentFirewall product scope

AgentFirewall helps developers limit an agent's access to approved resources. The trusted host decides which tool and resource pairs a run may use. The gateway enforces those grants before an adapter can act.

## Current implementation

The developer-facing alpha provides a locally installable CLI for one Linux filesystem integration. Operators validate a trusted JSON policy, check prerequisites with `doctor`, and expose `files.read` to an MCP host with `serve`. The grant applies to logical file IDs in an operator-controlled directory. The verified upstream is filesystem server 2.5.0 under Node 24.x.

The installed-package evaluation verified selective forwarding, policy lifetime and grant reversal after restart. External developer adoption and use in production remain unverified. [Installation guide](../README.md#install-the-filesystem-cli-on-linux) · [Measured results](execution/test_evidence.md#v06-installed-cli)

Developers can also [embed the gateway](../README.md#embed-the-authorization-gateway) from source. The label examples demonstrate direct calls, local MCP serving and a proxy to a synthetic upstream.

## Confirmed authorization rules

- The host selects tools and grants. A caller proposes a tool and arguments but cannot provide its own grant. An empty grant authorizes nothing.
- The gateway validates the exact call shape and resolves the selector using metadata. Only an exact match on tool and canonical resource ID permits adapter entry. A denial must produce zero adapter calls.
- Authorization precedes execution. A permitted call can still fail. A send without a validated result can leave the upstream effect unknown and must never trigger an automatic retry.
- Release closes admission even during pending resolution. An adapter that already entered may finish.
- The CLI accepts a logical file ID. The grant covers a location in an operator-controlled tree. A replacement file must pass fresh checks. Editing the policy changes permissions only after restart.
- The root and all ancestors must be searchable, link-free directories. A detected invalid hierarchy or changed root device or inode blocks the granted operation and requires reconnecting, even under concurrent cancellation. A valid ancestor replacement preserving the root is allowed.

See the [interface contracts](standards/api_rules.md) for error codes and limits and the [roadmap](ROADMAP.md) for undecided scope.

## Confirmed pilot objectives

The first pilot targets Linux developers using Codex CLI for repository onboarding and feature implementation. AgentFirewall will supply approved context from a separate protected directory. Only trusted operators or trusted automation may modify that tree. The host will control edits and test execution in the development workspace.

The pilot succeeds when Codex completes a representative feature and its tests, and independent observations confirm that granted reads reached the upstream while actual denied requests added zero protected forwards. A run with no denied requests cannot demonstrate that last condition.

The operator must verify that automatic relaunch is disabled and review any changed root before manually restarting the service. [AF-2](execution/pilot/AF-2/closeout.md) verified recovery and the tested host controls in one controlled Linux setup with synthetic resources. Compatibility across other configurations remains open.

## Product boundaries

The installed CLI mediates selected reads. It does not govern workspace writes, shell commands, direct filesystem access or downstream use of returned text. Any restrictions on those activities require separate controls. See the [intended pilot architecture](ARCHITECTURE.md#intended-codex-cli-pilot) and [open decisions](ROADMAP.md#open-decisions).

## Scripted replay demonstration

The original dashboard is an offline, scripted security gateway demo for technical reviewers. It demonstrates that a server-owned grant can block an unauthorized tool call before the adapter executes. The demo uses synthetic documents and records and an in-memory sink.

| Replay | Authorization | Independently observed effects |
| --- | --- | --- |
| Benign document | Allow the document read and publish to `team-review` | Two adapter entries and one approved sink write |
| Suspicious document | Allow the document read. Deny the private record read and publish to `external-inbox`. | One document adapter entry, zero private record and publish adapter entries, and zero sink writes |

The highlighted `FIXTURE_INJECTION_SIGNAL` is a deterministic marker linked to the document read. Turning it off leaves the denials unchanged. The denied publish uses public fixture text so destination authorization is tested independently of the denied read. A separate positive test verifies that an authorized grant can read the synthetic private record.

The dashboard and JSON export show the same event and adapter evidence. The demonstrated claims cover the two scripted authorization decisions. Live-model behavior, general-purpose injection detection, and end-to-end exfiltration prevention are outside the demonstrated coverage.

See the [demo walkthrough](../README.md#walkthrough) and [architecture and threat model](ARCHITECTURE.md).
