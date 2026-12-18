# Work log

| Milestone | Outcome |
| --- | --- |
| v0.1 plan review | Clarified grant semantics, dispatch order, run isolation, fixture signal provenance, and report format. |
| v0.1 implementation | Delivered the gateway, three local adapters, two scripted scenarios, dashboard, and JSON export. |
| v0.1 verification | Verified the gateway, API, and dashboard. The suspicious replay produced two denials with zero protected reads and zero sink writes. |
| Documentation update | Filled in the product, roadmap, API, testing, and execution records and repeated the automated checks. |
| Vercel startup fix | Exported the HTTP server as the default entry point and verified the packaged dashboard and production replay API. |
| v0.2–v0.3 | Extracted the embeddable gateway and exercised the shared label tool through an official MCP stdio client. |
| v0.4 | Verified the proxy against an independent synthetic upstream, including single-attempt forwarding and contract drift. |
| v0.5 | Verified per-file grants with an unmodified filesystem server and a separate wire observer. Tagged the verified baseline locally. |
| v0.6 | Packaged the CLI and verified JSON policy validation, diagnostics, installed serving, and restart semantics from a separate consumer project. |
| Technical baseline | Added Node 22.18.0 compatibility checks alongside full Linux verification in `540bf58`. [Post-merge CI](test_evidence.md#post-merge-verification) passed on `6248bcd`. The [handoff](current_task.md) records remaining decisions. |
| December 12, 2026 | Implemented strict root validation and session invalidation locally. Recorded the [verification baseline](../TECHNICAL_BASELINE.md) and [Codex CLI pilot objectives](../PRODUCT.md#confirmed-pilot-objectives). Candidate CI, external migration checks and the pilot remain open. |
| December 18, 2026 | Adopted Engineering Squad v1.0.0 and merged [PR #19](https://github.com/fsoaz/agentfirewall/pull/19). Completed AF-2 on `35193a5` with independent review and owner approval. [Pilot closeout and audit archive](pilot/AF-2/closeout.md) |

See [v0.1 review notes](review_notes.md) and [test evidence](test_evidence.md).
