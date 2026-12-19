# AF-3 Linux verification rerun

**Candidate** — `3255c1c3690b0f97238164c8b46b99dff5536ae3`  
**Frozen tarball SHA-256** — `9c6aef0800d76edc2f16de4222ccf86d0df1684342f7afab2750aab5ac6e4c9b`  
**Result** — All local checks below passed. Independent AF-3 disposition and owner delivery authorization are pending.

The runs used two fresh, detached checkouts at the exact candidate. The main run used unprivileged Linux (UID 1000), Node 22.23.4, npm 10.9.9, separate Node 24.23.0, and locked filesystem server 2.4.3. The minimum runtime run used Node 22.18.0. Both tracked checkouts and their manifests and lockfiles remained clean.

| Check | Observed outcome |
| --- | --- |
| Locked installs and build | Host and fixture `npm ci` succeeded from cached packages. Dependency listings, `npm run check`, and `npm run build` passed. |
| Host and minimum runtime | `npm test` passed all 52 tests on Node 22.23.4 and again on Node 22.18.0, with zero failures or skips. The minimum-runtime build passed. |
| Linux filesystem | `npm run test:filesystem` passed. Two direct reads succeeded, and the main mediated sequence had two approved forwards for the authorized file and zero denied forwards. Root invalidation, cancellation and recovery cases passed. |
| Installed CLI | After the build, the unchanged `checks/installed-cli.mjs` ran with the existing AF-3 retention wrapper. It recorded 20 invalid root starts with zero configured launches, zero doctor tool calls, two approved primary forwards, and passing restart, empty-grant and child cleanup checks. |
| Artifact and production dependencies | The tarball produced and installed by the harness matched the frozen archive byte for byte. Its SHA-256 and npm integrity match the frozen record. All 17 installed package paths and versions matched the AF3-SEC-01 consumer lockfile. |
| Dashboard | `npm run test:browser` passed both replays, API/download equality, redaction and mobile layout using cached Chromium 159.0.8154.6. The separate `npm start` smoke test returned HTTP 200 for the dashboard and both replays, with schema v1 and four matching invariants per replay. The smoke server was stopped. |
| Retention | Journal and proxy retention passed. Settled heap changed by +17,872 bytes for the journal and −3,442,504 bytes for the proxy. |
| Audits and inventory | Both public npm audits exited 0 and reported zero known advisories at every severity. The host and fixture CycloneDX inventories contain 22 and 12 components, respectively. |

`evidence.zip` contains the fresh command logs, environment and lockfile hashes, the package and install inventories, the wrapper, npm audit output, and both SBOMs. The original AF-3 and AF3-SEC-01 checksum manifests were rechecked. The rerun did not require a new release artifact.
