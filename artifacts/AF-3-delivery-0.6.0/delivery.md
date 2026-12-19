# AF-3 local delivery record

**Disposition** — Local owner handoff complete. External onboarding validation is pending. Public GitHub prerelease is deferred until that validation.

- Candidate `3255c1c3690b0f97238164c8b46b99dff5536ae3`
- Framework Engineering Squad v1.0.0 at `34661fc260c660f2c576df95f9426c0deb985d257aeca0f252043e2bc3240f95`
- Package `agent-firewall-0.6.0.tgz`
- Frozen package SHA-256 `9c6aef0800d76edc2f16de4222ccf86d0df1684342f7afab2750aab5ac6e4c9b`
- Owner and reviewer decisions in the delivery conversation — Full Linux verification PASS, AF-3 technical approval PASS, separate owner delivery authorization, and local handoff for controlled distribution before external onboarding validation and any public prerelease.
- [AF-3 artifact verification](../AF-3-3255c1c/verification.md), [AF3-SEC-01](../AF3-SEC-01-3255c1c/verification.md), and [full Linux rerun](../AF-3-linux-rerun-3255c1c/verification.md) are the evidence for the same frozen tarball.

The distribution ZIP contains the byte-identical frozen tarball, the verified consumer manifest and lockfile, an onboarding README, and checksums for all four. The original evidence stays in the operator workspace. ZIP integrity, payload checksums, npm lockfile integrity, and agreement with the frozen artifacts passed. Existing test evidence was reused for delivery.

Use the distribution ZIP for the selected external onboarding participant. Keep onboarding results with the owner’s release decision for the subsequent public prerelease.
