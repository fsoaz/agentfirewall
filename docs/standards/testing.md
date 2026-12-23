# Testing

## Minimum runtime

In a separate clean checkout, select Node 22.18.0 and confirm `node --version` prints `v22.18.0`. Run `npm ci`, `npm test` and `npm run build` in order. The [CI workflow](../../.github/workflows/ci.yml) requires all three to succeed. `npm test` runs the type check before the Node tests. Keep the exact runtime aligned with the [manifest](../../package.json) when changing support.

## Full Linux verification

Use current Node 22.x in the host checkout. Export `NODE24_BIN` as the absolute path of a separate Node 24 executable. Run from the repository root and investigate any failure before continuing.

```sh
node --version
npm --version
"$NODE24_BIN" --version
npm ci
npm ls --depth=0
"$NODE24_BIN" "$(realpath "$(command -v npm)")" ci --prefix checks/filesystem
npm ls --prefix checks/filesystem --depth=0
npm run check
npm run build
npm test
node --expose-gc checks/retention.mjs
npx playwright install chromium
npm run test:browser
npm run test:filesystem
npm run test:cli
npm audit --audit-level=high
npm audit --prefix checks/filesystem --audit-level=high
inventory=$(mktemp -d)
npm sbom --sbom-format cyclonedx > "$inventory/host.cdx.json"
npm sbom --prefix checks/filesystem --sbom-format cyclonedx > "$inventory/filesystem.cdx.json"
```

Confirm both manifests and lockfiles stayed unchanged. Record the advisory counts even when the audit exits successfully. CI also installs Chromium system dependencies and uploads both inventories. Automated server checks use ephemeral loopback ports. The browser check imports the same default HTTP server export that Vercel loads.

| Layer | Coverage |
| --- | --- |
| Gateway | Zero adapter entries for denials, authorized retrieval of the canary, decision recording before dispatch, and failed execution after an adapter exception |
| Replay | Both scenarios, marker provenance, warning independence, and concurrent run isolation |
| HTTP | Report shape, scenario validation, request size limit, malformed JSON, method handling, and absence of the canary |
| Browser | Rendered counts, highlighted source span, downloads matching the API response, and mobile layout |

## Linux package and filesystem verification

Treat changes to the filesystem server pin as compatibility upgrades. Keep the exact package version check and run both Linux integration checks against the published candidate before updating the supported version.

Set `NODE24_BIN` to an absolute Node 24 executable and install the separately locked upstream as described in the [filesystem walkthrough](../../README.md#verify-the-filesystem-integration-on-linux). Run `npm run test:filesystem` to compare direct and mediated reads. Run `npm run test:cli` to build, pack, install and exercise the production CLI from a temporary consumer project. These dedicated checks run separately from `npm test`.

Run the Linux checks as an unprivileged user with a searchable, link-free temporary directory. They fail explicitly under UID 0 because that environment cannot establish ordinary directory search restrictions. [Root mutation checks](../../checks/filesystem/roots.ts) compare gateway outcomes, request-time metadata probes and independent discovery and protected-send counts. The installed CLI harness instruments configured executable launches and changes the root during startup. Require zero launches for initially invalid roots, zero protected sends for failed checks and confirmed child cleanup.

The installed check runs the normal `npm pack` lifecycle with a synthetic leftover in `dist/` and asserts the exact tarball inventory. Update the [package file list](../../package.json) and the [inventory assertion](../../checks/installed-cli.mjs) together when the CLI output changes.

The installed check observes zero configured subprocess launches for invalid policies, discovery-only diagnostics, and two granted forwards in the primary allow–deny–allow session. Separate sessions cover policy edits and restarts. The measured quantities are protocol requests.

For a launch smoke test, run `npm start` and follow the [demo walkthrough](../../README.md#walkthrough). Check that the dashboard and both [replay requests](api_rules.md#local-http) return HTTP 200 and each version 1 report passes all four invariants. Stop the server after the check. Record observed outcomes in [test evidence](../execution/test_evidence.md).
