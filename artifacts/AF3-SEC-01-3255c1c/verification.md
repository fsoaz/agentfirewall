# AF3-SEC-01 — Production dependency verification

**Disposition** — Supplemental evidence complete. AF-3 remains on HOLD pending independent disposition of this finding and final technical approval. Delivery requires a separate owner decision.

- Candidate `3255c1c3690b0f97238164c8b46b99dff5536ae3`
- Frozen package `agent-firewall-0.6.0.tgz`
- Frozen SHA-256 `9c6aef0800d76edc2f16de4222ccf86d0df1684342f7afab2750aab5ac6e4c9b`
- Environment — Linux, Node 22.23.4, npm 10.9.9

| Check | Observed result |
| --- | --- |
| Match the original production installation | A clean offline install from the frozen archive reproduced all 17 package paths and versions recorded by AF-3. The tarball SHA-256 and npm SHA-512 integrity matched the original install record. |
| Freeze the reconstructed inventory | The consumer lockfile records the local archive as a relative file dependency and pins all 16 registry packages by version and SHA-512. The CycloneDX 1.5 SBOM matches all 17 installed package versions and SHA-512 digests. The production dependency listing reported no tree problems. |
| Reinstall from the reconstructed lockfile | A second clean consumer passed offline `npm ci --omit=dev --ignore-scripts`. Both consumers contained the expected installed package manifests, and their lockfiles were byte-identical. The lockfile contains zero packages with install scripts. |
| Audit the reconstructed production tree | `npm audit --omit=dev --audit-level=low --json` queried the public npm advisory service at 2026-12-19 02:33:24 UTC and exited 0. npm reported zero known advisories at every severity and zero development dependencies. |

## Resolution of the version difference

The verified consumer contains `jose@6.3.1`, matching the original AF-3 consumer. The source lockfile has 6.2.18, and the MCP client declares `^6.1.3`. The upstream 6.3.0 notes describe additional key-import and thumbprint support. The 6.3.1 notes describe isolation of resolver inputs. The production advisory result covers the installed 6.3.1 version. [jose 6.3.0](https://github.com/panva/jose/releases/tag/v6.3.0) · [jose 6.3.1](https://github.com/panva/jose/releases/tag/v6.3.1)

The original AF-3 evidence retained its runtime inventory and artifact integrity, while the consumer lockfile here was generated during reconstruction. The comparison establishes agreement with the original recorded paths and versions. The attached lockfile provides a repeatable dependency set for future verification. The advisory result reflects the registry response at the recorded time. The supplemental check did not rerun the Linux or installed-CLI tests.

## Reviewer files

`evidence.zip` contains the reconstructed consumer manifest and lockfile, original AF-3 install inventory, production CycloneDX SBOM, dependency listing, audit JSON and exit status, reconstruction and replay logs, and comparison script.

For a clean replay, place the checksum-verified frozen tarball beside the extracted consumer manifest and lockfile. Run `npm ci --omit=dev --ignore-scripts --no-audit --no-fund` using npm 10.9.9. Add `--offline` when all locked dependencies are available in the npm cache. [npm audit](https://docs.npmjs.com/cli/v10/commands/npm-audit/) · [npm SBOM](https://docs.npmjs.com/cli/v10/commands/npm-sbom/)
