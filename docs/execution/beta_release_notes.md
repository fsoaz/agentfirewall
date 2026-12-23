# AgentFirewall beta release notes draft

**Status.** Candidate evidence and approvals pending. The candidate commit, tarball SHA-256, verified environment matrix, and decisions belong in the final delivery record. [Approved handoff](beta_handoff.json) · [Beta plan](beta_plan.md)

## Scope and planned changes

The release targets the installed Linux CLI serving `files.read` over local MCP stdio. A trusted operator supplies the policy, grants, root, and upstream executable. The initial compatibility target is the legacy Linux stdio path. Record the exact MCP protocol revision, host version, Linux environment, CLI Node/npm versions, and Node 24 upstream version after installed verification. [Product scope](../PRODUCT.md) · [Threat model](../ARCHITECTURE.md)

The approved design calls for these changes, pending candidate-specific verification.

- Validate the original `files.read` arguments before normalization. Preserve exact canonical authorization and stable handling of invalid arguments. Reject invalid requests before any protected activity.
- Bound downstream input, outstanding requests and pending output. Close admission and clean up the upstream when transport limits or the output progress deadline are reached. Preserve the policy against retrying a send with an uncertain outcome.
- Require well-formed decoded Unicode in successful filesystem responses. Preserve the 4,096-byte limit, agreement between text and structured content, and the redacted execution failure response. The returned text is checked after upstream decoding.
- Pair the frozen tarball with a production consumer lock and a separately locked filesystem upstream. Verify the installed package against that exact dependency set. [Release verification recipe](../standards/testing.md#reproduce-the-release-bundle)

The trust model requires operator control of the filesystem hierarchy during startup and reads. The upstream opens the file in its own process. The CLI mediates routed reads, and other host tools and downstream handling of returned text depend on separate host controls. Policies are loaded at startup. The dashboard continues to show scripted synthetic replays. [Architecture and threat model](../ARCHITECTURE.md)

## Migrate from Developer Alpha

1. Keep the alpha consumer and policy available for recovery. Verify the supplied candidate bundle digest against the delivery record and run `sha256sum -c SHA256SUMS` inside the extracted bundle. In a fresh consumer use the included archive, package manifest, and lockfile with `npm ci --omit=dev --ignore-scripts --no-audit --no-fund`.
2. Upgrade the separately installed filesystem server from the alpha bundle's 2.4.3 to 2.5.0. Set `NODE24_BIN` to the absolute path of the separate Node 24 executable, then run `"$NODE24_BIN" "$(realpath "$(command -v npm)")" ci --prefix upstream` from the extracted bundle. In a copy of the policy, set `upstream.node` to that executable and `upstream.entry` to the locked 2.5.0 installation's absolute `dist/index.js` path. [Linux setup guide](../../README.md#install-the-filesystem-cli-on-linux)
3. Keep existing logical IDs and grants where they reflect intended access. Verify that the configured root and all ancestors are searchable and link-free. If your current root passes through a symlink or contains a `..` component, update it to the intended physical path before restarting. [Root migration guide](../../README.md#migrating-an-existing-filesystem-policy)
4. Run `validate` and `doctor` using the new CLI and policy. Update the supported host's command to point to the new consumer and copied policy, then reconnect. In a disposable tree, verify a granted synthetic read and an ungranted read returning `RESOURCE_NOT_GRANTED`. For a root identity failure, review the root, ownership and policy before manually restarting and reconnecting. [CLI diagnostics](../../README.md#cli-subcommands-and-exit-codes) · [Operator recovery](../../README.md#codex-cli-pilot)

## Independent onboarding

An outside developer runs the migration or a fresh install using the exact frozen bundle and synthetic resources. Collect the following record without fixture contents, personal paths or raw transport logs. [Developer Alpha onboarding history](developer_alpha_onboarding.md)

```text
Run date, participant role and whether any steps required assistance
Candidate commit, bundle and tarball SHA-256, checksum results
Linux distribution and architecture, host Node/npm, separate Node 24, upstream version
MCP host and version, observed negotiation mode and protocol revision
Locked consumer and upstream install results
validate and doctor exit codes, discovered tool names
Granted read matched expected synthetic text, ungranted reason, session closed
Migration steps exercised, setup blockers and recovery observations
```
