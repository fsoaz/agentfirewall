# AF-3 release artifact verification

Candidate `3255c1c3690b0f97238164c8b46b99dff5536ae3` · package `agent-firewall@0.6.0`

**Disposition** — Local verification passed. Independent security review and owner delivery approval remain pending. The owner’s “I approve” authorized preparing and verifying the local artifact. Distribution remains open.

**Artifact** — `agent-firewall-0.6.0.tgz`  
**SHA-256** — `9c6aef0800d76edc2f16de4222ccf86d0df1684342f7afab2750aab5ac6e4c9b`

| Check | Observed outcome |
| --- | --- |
| AF-3-A. Candidate and build | Detached checkout at the pinned commit, clean before and after verification. Locked installs and build passed. [GitHub Actions run 54](https://github.com/fsoaz/agentfirewall/actions/runs/50408585570) passed all four jobs at this revision, including minimum runtime, secret scanning and CodeQL. |
| AF-3-A. Local regression and filesystem | `npm test` passed all 52 tests with zero skips. `npm run test:filesystem` passed on unprivileged Linux. The primary sequence recorded two approved forwards and zero denied forwards. |
| AF-3-B. Package inventory | The retained archive contains 12 regular files. Every entry matched the candidate source or its clean build output byte for byte. The manifest maps `agentfirewall` to the packaged CLI, which has a Node shebang. |
| AF-3-C. Exact artifact installation | The existing harness passed with `npm install --omit=dev` in a clean consumer. The retention wrapper verified the installed package integrity and SHA-256 before and after installation. The CLI check observed zero configured launches for 20 invalid root starts, zero doctor tool calls, two approved primary forwards, and successful policy restart, empty-grant and child cleanup checks. |
| AF-3-D. Evidence | The exact tested bytes are retained beside this record. `evidence.zip` contains the plan, CI metadata, environment and lockfile digests, package inventory, consumer dependency versions, command logs, retention wrapper and archive verification script. Independent security review is pending. |

## Environment and procedure

- Linux x86_64, UID 1000, host Node 22.23.4, npm 10.9.9, upstream Node 24.23.0 and locked filesystem server 2.4.3.
- Host and fixture `npm ci` used existing caches in offline mode. The clean build used `npm run build`. The unchanged installed-CLI harness used `npm pack --ignore-scripts` after the build and installed its pack output. The wrapper retained a byte-identical copy without altering the installed input or the product code.
- The consumer resolved transitive `jose` 6.3.1 compared with 6.2.18 in the source lockfile. The client declares `^6.1.3`. The evidence records the actual consumer runtime dependency inventory.
- The first sandboxed regression run had three failing test files, and the filesystem and installed-CLI runs encountered subprocess `EPERM`. The same checks passed on an allowed unprivileged retry. The first successful pack had restrictive modes on three source files inherited from the isolated checkout. Those files were set to mode 0644 in the checkout, and the full installed-CLI harness passed on the replacement archive. The candidate’s Git tree remained identical.
- The hosted run retained the CycloneDX inventory. The tested release archive and its digest are identified by this local record. AF-2 acceptance remains scoped to its original controlled pilot.

Use `sha256sum -c SHA256SUMS` from this directory to check the retained files.
