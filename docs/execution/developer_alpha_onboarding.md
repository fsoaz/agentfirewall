# Developer Alpha onboarding

**Status** — Developer Alpha v0.6.0 closed by owner decision on 2026-12-22. The owner completed installation, CLI diagnostics, and both MCP read checks on the frozen candidate. External onboarding is still open. [AF-3 delivery record](../../artifacts/AF-3-delivery-0.6.0/delivery.md) · [GitHub issue #27](https://github.com/fsoaz/agentfirewall/issues/27)

## Scope and revision

Validate that a developer can install the frozen AgentFirewall v0.6.0 CLI in a fresh Linux consumer and make a granted and an ungranted MCP read with synthetic files. Use an unprivileged Linux account, an operator-controlled, link-free directory, Node 22.18 or later for the CLI, and a separate Node 24 executable for filesystem server 2.4.3. If the participant has an existing policy, record the outcome of the [root migration guide](../../README.md#migrating-an-existing-filesystem-policy) separately.

| Record | Revision or reference |
| --- | --- |
| Repository | `fsoaz/agentfirewall` |
| Frozen artifact candidate | `3255c1c3690b0f97238164c8b46b99dff5536ae3` |
| Frozen tarball SHA-256 | `9c6aef0800d76edc2f16de4222ccf86d0df1684342f7afab2750aab5ac6e4c9b` |
| Delivery ZIP SHA-256 | `0f775c150d9e648ca184bc64ee678b84fd3411e00ccb6b6f1bb2eb5f218d656e` |
| Framework for onboarding | Engineering Squad v1.0.2 at `1e321a422023baa00ba3239f1211d00b9a3f8b0a3c1383359cca7e3871fb5cd0` |
| Owner decisions | The owner volunteered to perform onboarding and later approved [closing Developer Alpha](#owner-closeout) on that evidence. |

The owner run exercises the current supported setup. The broader external check assesses whether a developer outside the project can follow the same instructions. Changes to host permissions or the use of sensitive data require separate Critical planning. The formal Standard handoff remains pending until the specification has a Git revision and a participant is confirmed for the external run.

## Owner walkthrough

1. Download the [delivery ZIP](../../artifacts/AF-3-delivery-0.6.0/agent-firewall-0.6.0-developer-alpha.zip). In its download directory, verify the archive and extract it to a fresh directory.

   ```sh
   printf '%s  %s\n' \
     '0f775c150d9e648ca184bc64ee678b84fd3411e00ccb6b6f1bb2eb5f218d656e' \
     'agent-firewall-0.6.0-developer-alpha.zip' | sha256sum -c - &&
   mkdir alpha-onboarding &&
   unzip agent-firewall-0.6.0-developer-alpha.zip -d alpha-onboarding
   ```

2. From the extracted directory, use the included lockfile to install the frozen artifact. npm requires a registry connection or the locked packages in its cache.

   ```sh
   cd alpha-onboarding/agent-firewall-0.6.0-developer-alpha &&
   sha256sum -c SHA256SUMS &&
   npm ci --omit=dev --ignore-scripts --no-audit --no-fund
   ```

3. Install Node 24 alongside your host Node. Replace the path below with the absolute path to the Node 24 executable. Confirm that the second command prints `v24.x.y` before continuing.

   ```sh
   NODE24_BIN=/absolute/path/to/node24/bin/node
   "$NODE24_BIN" --version
   ```

   For a new upstream installation, run npm with that executable. If filesystem server 2.4.3 is already installed under `upstream/`, proceed to step 4. If you already have a policy that points to Node 22, use the recovery steps below.

   ```sh
   npm_cli=$(realpath "$(command -v npm)") &&
   mkdir -p upstream &&
   (
     cd upstream &&
     "$NODE24_BIN" "$npm_cli" init -y &&
     "$NODE24_BIN" "$npm_cli" install --save-exact @modelcontextprotocol/server-filesystem@2.4.3
   )
   ```

4. In the extracted consumer directory, create the synthetic fixtures and write the JSON policy to `firewall.json`. Run the entire shell block for a fresh setup.

   ```sh
   mkdir documents &&
   printf 'Approved test content\n' > documents/approved.txt &&
   printf 'Restricted test content\n' > documents/restricted.txt &&
   node - "$NODE24_BIN" <<'NODE'
   const { realpathSync, writeFileSync } = require("node:fs");
   const { resolve } = require("node:path");
   const node24 = realpathSync(process.argv[2]);
   const policy = {
     version: 1,
     mapping: "filesystem.read.v1",
     upstream: {
       node: node24,
       entry: resolve("upstream/node_modules/@modelcontextprotocol/server-filesystem/dist/index.js"),
     },
     root: "./documents",
     resources: { "public-document": "approved.txt", "private-document": "restricted.txt" },
     grants: { "files.read": ["public-document"] },
   };
   writeFileSync("firewall.json", JSON.stringify(policy, null, 2) + "\n", { flag: "wx", mode: 0o600 });
   NODE
   ```

5. Run the diagnostics. Then connect your MCP host using the absolute paths to `./node_modules/.bin/agentfirewall` and the verified policy. The host launches the CLI with `serve --config /absolute/path/to/firewall.json`. Hosts that use an `mcpServers` configuration can use the example in the pinned guide. [Pinned Linux setup guide](https://github.com/fsoaz/agentfirewall/blob/3255c1c3690b0f97238164c8b46b99dff5536ae3/README.md#install-the-filesystem-cli-on-linux)

   ```sh
   ./node_modules/.bin/agentfirewall validate --config "$PWD/firewall.json" &&
   ./node_modules/.bin/agentfirewall doctor --config "$PWD/firewall.json"
   ```

   For Codex CLI, register the test server from the consumer directory, then start a new Codex session. If you used the sibling recovery policy, put its filename in the command.

   ```sh
   codex mcp add agentfirewall-alpha -- "$PWD/node_modules/.bin/agentfirewall" \
     serve --config "$PWD/firewall.json"
   ```

6. Confirm the host discovers `files.read`. Call it with `{"fileId":"public-document"}` and confirm the output matches the approved fixture. The command in step 4 writes `Approved test content\n`, where `\n` is one trailing newline. Call it with `{"fileId":"private-document"}` and confirm the result is `RESOURCE_NOT_GRANTED`. Report the match and denial status without printing either fixture. End the MCP session when finished.

### Recover a policy that points to Node 22

Bash treats a pasted JSON object as shell input. Save the JSON as a policy file using the commands above. If `validate` passes and `doctor` fails, check the Node executable in the file. `validate` checks the policy offline. `doctor` runs the configured Node, requires v24, and checks upstream discovery.

After setting `NODE24_BIN` in step 3, run the following from the existing consumer directory. It writes a sibling policy with the same mappings and grants. Use `firewall.node24.json` for the MCP host in step 5 if both diagnostics pass.

```sh
node - "$NODE24_BIN" <<'NODE' &&
const { readFileSync, realpathSync, writeFileSync } = require("node:fs");
const { execFileSync } = require("node:child_process");
const node24 = realpathSync(process.argv[2]);
const version = execFileSync(node24, ["--version"], { encoding: "utf8" }).trim();
if (!/^v24\.\d+\.\d+$/.test(version)) throw new Error("NODE24_BIN must point to Node 24");
const policy = JSON.parse(readFileSync("firewall.json", "utf8"));
policy.upstream.node = node24;
writeFileSync("firewall.node24.json", JSON.stringify(policy, null, 2) + "\n", { flag: "wx", mode: 0o600 });
NODE
./node_modules/.bin/agentfirewall validate --config "$PWD/firewall.node24.json" &&
./node_modules/.bin/agentfirewall doctor --config "$PWD/firewall.node24.json"
```

## Acceptance evidence

| Criterion | Check and expected outcome | Owner run | External run |
| --- | --- | --- | --- |
| ALPHA-A — Frozen install | ALPHA-V1 — ZIP and inner checksums match. The included lockfile installs the CLI and production dependencies into a fresh consumer. | Owner inner checksums and 17-package install passed. An assisted check matched the installed consumer's source tarball and checksum manifest to the frozen artifacts. The maintainer rehearsal checked the outer ZIP. | NOT_RUN |
| ALPHA-B — Setup and discovery | ALPHA-V2 — Record Linux distribution and architecture, both Node versions, npm, MCP host and upstream version. `validate` and `doctor` exit 0. The host discovers `files.read`. | Owner diagnostics passed on the repaired policy and the owner exercised `files.read` in Codex CLI 0.179.0. An assisted SDK session also discovered the single tool. The consumer used Fedora x86-64, Node 22.23.4, npm 10.9.9, Node 24.23.0 for the upstream, and filesystem server 2.4.3. | NOT_RUN |
| ALPHA-C — Selective reads | ALPHA-V3 — The granted read returns the expected synthetic text. The ungranted read returns `RESOURCE_NOT_GRANTED` and no file content. | Owner confirmed the exact granted text with one trailing newline and `RESOURCE_NOT_GRANTED` for the ungranted read. The first prompt omitted the trailing newline and produced a reported mismatch. A separate SDK call against the registered server's command and policy confirmed the corrected exact match. | NOT_RUN |
| ALPHA-D — Onboarding feedback | ALPHA-V4 — Report any setup blocker, migration outcome if applicable, and steps that required help. | Owner reported the bare JSON and Node version issues. Walkthrough updated. | NOT_RUN |

The observed client responses establish onboarding behavior. Independent upstream counts are available in the existing [candidate verification](../../artifacts/AF-3-3255c1c/verification.md) and [Linux rerun](../../artifacts/AF-3-linux-rerun-3255c1c/verification.md).

Paste back a short redacted record. Omit file contents, absolute personal paths, credentials, and raw transport logs.

```text
Run date and role (owner or external developer):
Linux distribution and architecture:
Host Node / npm / upstream Node / filesystem server / MCP host:
ZIP and inner checksums / locked install:
validate / doctor / discovery:
Granted read matched / denied reason:
Blockers, help required, and migration outcome if applicable:
```

## Maintainer rehearsal

On 2026-12-22, Codex rehearsed onboarding on Fedora 45 x86-64 as an unprivileged user with Node 22.23.4, npm 10.9.9, and separate Node 24.23.0 running filesystem server 2.4.3. The MCP host was the SDK stdio client.

| Check | Observed outcome |
| --- | --- |
| ALPHA-V1 | `unzip -tq`, outer and inner `sha256sum --check`, and a byte comparison against the frozen tarball passed. The bundled production-only `npm ci` installed 17 packages in a fresh consumer, and the consumer lockfile and other bundle contents passed checksum verification afterward. |
| ALPHA-V2 | The upstream fixture installed separately from its lockfile. `validate` and `doctor` exited 0. The installed CLI advertised only `files.read` over stdio. |
| ALPHA-V3 | The granted read matched the approved fixture. The ungranted read returned only `RESOURCE_NOT_GRANTED`. The SDK client closed the session. |
| ALPHA-V4 | The sandbox blocked registry DNS and child process execution. Using a temporary npm cache and retrying with those accesses allowed completed the same checks with the frozen package and lockfile. The rehearsal covered a fresh install. |

## Owner closeout

- **Decision and authority** — On 2026-12-22, the project owner replied “Yes close developer alpha” after being asked whether the owner run was sufficient to close v0.6.0. The decision closes Developer Alpha for candidate `3255c1c3690b0f97238164c8b46b99dff5536ae3` on the documented owner-run evidence.
- **Original evidence** — The [acceptance table](#acceptance-evidence) records the owner run and assistance for ALPHA-A–D and ALPHA-V1–V4. The external results for those criteria and checks remain `NOT_RUN`. GitHub CLI confirmed issue #27 was open with zero replies at closeout.
- **Residual risk and scope** — An external developer has yet to demonstrate that the instructions work on another Linux setup without project assistance. Issue #27 remains open for that evidence. The [AF-3 publication condition](../../artifacts/AF-3-delivery-0.6.0/delivery.md) and separate owner authorization for a public prerelease still apply. A replacement package requires its own verification and disposition.
- **Fast record** — Local documentation closeout at AgentFirewall base `0eeaac6863c2dbc1f642613f78f471b2908e1ce1` under Engineering Squad v1.0.2 at the revision above. Allowed paths are this record, `docs/ROADMAP.md`, and `docs/execution/current_task.md`. Verify that all three cite the same disposition, that the original outcomes and artifact checksums match, and that the local links and changed paths pass review.
- **Verification** — The diff was limited to the three documented paths. Local links, heading anchors, all eight rendered shell examples, artifact checksums, and ZIP integrity passed. The owner and maintainer evidence and all four external `NOT_RUN` outcomes match the onboarding worktree record.

### GitHub tester issue

The owner indicated that there is currently no tester outside the project and explicitly approved posting the call for volunteers. It was posted to `fsoaz/agentfirewall` on 2026-12-22. GitHub CLI confirmed that the issue is open and matches the approved text below. External checks stay `NOT_RUN` until a volunteer provides evidence. [GitHub issue #27](https://github.com/fsoaz/agentfirewall/issues/27)

#### Linux tester wanted for AgentFirewall Developer Alpha v0.6.0

I’m looking for one Linux developer to try a fresh install of AgentFirewall and tell me where the setup instructions need work. The alpha exposes one MCP tool, `files.read`, for reading operator-approved files by logical ID. Please use two small synthetic files in a fresh directory.

1. Download and extract the [frozen alpha ZIP](https://raw.githubusercontent.com/fsoaz/agentfirewall/9d3faa8104438c33e667f34ef36c2c5c6378343e/artifacts/AF-3-delivery-0.6.0/agent-firewall-0.6.0-developer-alpha.zip). Its SHA-256 is `0f775c150d9e648ca184bc64ee678b84fd3411e00ccb6b6f1bb2eb5f218d656e`.
2. From the extracted directory, run `sha256sum -c SHA256SUMS && npm ci --omit=dev --ignore-scripts --no-audit --no-fund` with Node 22.18 or later.
3. Start at the separate upstream installation in the [pinned Linux setup guide](https://github.com/fsoaz/agentfirewall/blob/3255c1c3690b0f97238164c8b46b99dff5536ae3/README.md#install-the-filesystem-cli-on-linux). Install filesystem server 2.4.3 using Node 24. Save the example JSON as `firewall.json` and set `upstream.node` to the absolute path of the Node 24 executable. Run `validate` and `doctor`. Use the installed CLI and that policy in your MCP host.
4. Check that `files.read` returns the exact approved fixture, including any trailing newline, for `public-document` and returns `RESOURCE_NOT_GRANTED` for `private-document`.

Please reply with your Linux distribution and architecture, Node and npm versions, MCP host, the install and diagnostic results, both read outcomes, and any step that needed help. Omit credentials, personal paths, file contents, and raw logs.

### Fast preparation record

- **Authority and scope** — The owner directed Codex to proceed with Developer Alpha completion. Preparation covered reversible local documentation and a synthetic rehearsal.
- **Starting point** — `main` at `0eeaac6863c2dbc1f642613f78f471b2908e1ce1`. The framework and package revisions are recorded above.
- **Allowed and changed paths** — `docs/execution/developer_alpha_onboarding.md` in the onboarding worktree. With filesystem approval, repaired the extracted synthetic consumer's `firewall.json`, backed it up as `firewall.node22.bak`, and installed the verified Node 24 binary at `upstream/.node24/bin/node`.
- **Acceptance and evidence** — The owner transcript identified two documentation gaps. The owner verified `doctor` with the temporary policy. Codex copied the byte-verified Node 24.23.0 binary into the consumer and changed only `upstream.node`. Both `validate` and `doctor` passed on the original policy path after the repair. Link and Bash syntax checks passed. Both policy-writing examples ran in a disposable consumer, and the recovered policy passed both diagnostics.
- **Disposition** — Owner onboarding complete for the frozen candidate. The approved GitHub tester issue points to the same verified public ZIP. External onboarding results remain pending. [GitHub issue #27](https://github.com/fsoaz/agentfirewall/issues/27)
