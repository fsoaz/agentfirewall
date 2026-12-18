# AF-2 — Acceptance closeout

AF-2 completed on 2026-12-18. The project owner approved formal closure of the
controlled Linux Codex CLI pilot for candidate `35193a50924852228b390390863816705666fcf3`.

## Decisions and revisions

| Record | Reference |
| --- | --- |
| Repository and mode | `fsoaz/agentfirewall`, Critical |
| Framework | Engineering Squad v1.0.0 at `34661fc260c660f2c576df95f9426c0deb985d257aeca0f252043e2bc3240f95` |
| Specification | `ccc82831fb5e8b7171b351de6c57dc291d47fc2a` |
| Handoff | `34582ca8f6ee1e3f50001bb86b8f92236c8e44f7` |
| Pilot evidence commit | `0583c5c9d09944a7b36c44e3f0a03628f28a79fe` |
| Independent technical decision | Fourth independent review of 2026-12-18, supplied by the owner in the AF-2 conversation. V1–V5 passed. AF2-SEC-01 was resolved in the tested scope. |
| Owner delivery decision | AF-2 conversation, 2026-12-18. “Aprovo o encerramento formal do af-2 no candidato 35193a5” |

## Acceptance evidence

| Check | Original report | Closure |
| --- | --- | --- |
| AF-2-V1 | PASS | Production-only tarball installation and live feature task verified. The original and added fixture tests passed. |
| AF-2-V2 | PASS | The allowed MCP read produced one upstream forward. The denied read produced zero. |
| AF-2-V3 | PASS | The live shell check denied the direct protected read. All four later AF2-SEC-01 host checks passed on the frozen candidate. |
| AF-2-V4 | PASS | Both post-invalidation requests produced zero forwards. No relaunch was observed during the 41.465-second window. The operator-reviewed manual restart restored one approved read. |
| AF-2-V5 | NOT_RUN | PASS in the fourth independent review. Earlier reviews and the original report are retained with their original dispositions. |

The independent reviewer verified the supplemental evidence without rerunning the
session, independently inspecting the full permission profile, or accessing
the host's private files. Acceptance covers the tested Linux setup, one-shot
Codex CLI sessions, the stated permissions, and synthetic resources.
The pilot counts MCP forwards and does not establish atomic filesystem
isolation or OS-level file-open counts. Release and production authorization
are outside this decision.

## Retained records

- [Completed execution report](execution-report-completed.json)
- [Audit evidence archive](AF-2-audit-evidence.zip) with the original report,
  review records, redacted events, Git bundle, and supplemental checks
- Audit archive SHA-256 `b0734adae0b07e355c0dc71562711a85b3bfe41a1aa0f715d7e0c1ea5bd2844d`
