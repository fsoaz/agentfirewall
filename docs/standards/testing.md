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

Treat changes to the filesystem server pin as compatibility upgrades. Keep the exact package version check and run both Linux integration checks against the candidate before updating the supported version.

Set `NODE24_BIN` to an absolute Node 24 executable and install the separately locked upstream as described in the [filesystem walkthrough](../../README.md#verify-the-filesystem-integration-on-linux). Run `npm run test:filesystem` to compare direct and mediated reads. Run `npm run test:cli` to build, pack, install and exercise the production CLI from a temporary consumer project. These dedicated checks run separately from `npm test`.

Run the Linux checks as an unprivileged user with a searchable, link-free temporary directory. They fail explicitly under UID 0 because that environment cannot establish ordinary directory search restrictions. [Root mutation checks](../../checks/filesystem/roots.ts) compare gateway outcomes, request-time metadata probes and independent discovery and protected-send counts. The installed CLI harness instruments configured executable launches and changes the root during startup. Require zero launches for initially invalid roots, zero protected sends for failed checks and confirmed child cleanup.

The installed check runs the normal `npm pack` lifecycle with a synthetic leftover in `dist/` and asserts the exact tarball inventory. Update the [package file list](../../package.json) and the [inventory assertion](../../checks/installed-cli.mjs) together when the CLI output changes.

The installed check observes zero configured subprocess launches for invalid policies, discovery-only diagnostics, and two granted forwards in the primary allow–deny–allow session. Separate sessions cover policy edits and restarts. The measured quantities are protocol requests.

For a launch smoke test, run `npm start` and follow the [demo walkthrough](../../README.md#walkthrough). Check that the dashboard and both [replay requests](api_rules.md#local-http) return HTTP 200 and each version 1 report passes all four invariants. Stop the server after the check. Record observed outcomes in [test evidence](../execution/test_evidence.md).

## Reproduce the release bundle

Run from the committed candidate as an unprivileged Linux user. Use one exact Node 22 and npm pair for both builds and consumer installs. Export `NODE24_BIN` with the absolute path of the separate Node 24 executable. The commands create two fresh source trees from the candidate commit and use separate lockfiles for the CLI consumer and filesystem server 2.5.0. npm needs registry access or cached packages for installation. The production audit needs the configured registry's advisory service.

```bash
(
  set -euo pipefail
  candidate=$(git rev-parse --verify HEAD)
  release_work=$(realpath "$(mktemp -d)")
  npm_cli=$(realpath "$(command -v npm)")
  bundle="$release_work/bundle"
  printf 'Release evidence directory: %s\n' "$release_work"
  mkdir -p "$bundle/upstream"
  {
    printf 'Candidate: %s\n' "$candidate"
    uname -sm
    node --version
    npm --version
    "$NODE24_BIN" --version
  } > "$release_work/environment.txt"

  for suffix in a b; do
    source_dir="$release_work/source-$suffix"
    pack_dir="$release_work/pack-$suffix"
    mkdir "$source_dir" "$pack_dir"
    git archive "$candidate" | tar -x -C "$source_dir"
    (
      cd "$source_dir"
      npm ci
      npm pack --json --pack-destination "$pack_dir" > "$pack_dir/pack.json"
    )
  done
  tarball=$(node -p 'require(process.argv[1])[0].filename' "$release_work/pack-a/pack.json")
  cmp "$release_work/pack-a/$tarball" "$release_work/pack-b/$tarball"
  cp "$release_work/pack-a/$tarball" "$bundle"
  source_dir="$release_work/source-a"
  cp "$source_dir/checks/filesystem/package.json" "$source_dir/checks/filesystem/package-lock.json" "$bundle/upstream"

  (
    cd "$bundle"
    printf '{"name":"agentfirewall-release-consumer","version":"0.0.0","private":true,"dependencies":{"agent-firewall":"file:%s"}}\n' \
      "$tarball" > package.json
    npm install --package-lock-only --omit=dev --ignore-scripts --no-audit --no-fund
    sha256sum "$tarball" package.json package-lock.json upstream/package.json upstream/package-lock.json > SHA256SUMS
    sha256sum -c SHA256SUMS
  )

  for suffix in a b; do
    consumer="$release_work/consumer-$suffix"
    cp -r "$bundle" "$consumer"
    (
      cd "$consumer"
      sha256sum -c SHA256SUMS
      npm ci --omit=dev --ignore-scripts --no-audit --no-fund
      sha256sum -c SHA256SUMS
      npm ls --omit=dev --all --json > "$release_work/consumer-$suffix.raw.json"
      node - "$release_work/consumer-$suffix.raw.json" "$tarball" > "$release_work/consumer-$suffix.json" <<'NODE'
const tree = require(process.argv[2]);
// npm ls reports an absolute location for the same local archive in each consumer.
tree.dependencies["agent-firewall"].resolved = `file:${process.argv[3]}`;
process.stdout.write(JSON.stringify(tree, null, 2) + "\n");
NODE
    )
  done
  cmp "$release_work/consumer-a.json" "$release_work/consumer-b.json"

  (
    cd "$release_work/consumer-a"
    npm sbom --omit=dev --sbom-format cyclonedx > "$release_work/production.cdx.json"
    audit_status=0
    npm audit --omit=dev --audit-level=high --json > "$release_work/production-audit.json" || audit_status=$?
    printf '%s\n' "$audit_status" > "$release_work/production-audit.exit"
    test "$audit_status" -eq 0
  )
  (
    cd "$source_dir"
    "$NODE24_BIN" "$npm_cli" ci --prefix checks/filesystem
    npm run test:filesystem
    AF_CLI_RELEASE_BUNDLE="$bundle" npm run test:cli
  )
)
```

`AF_CLI_RELEASE_BUNDLE` points the installed CLI check to a directory containing the tarball, consumer manifest and lockfile. The check packs the candidate again to verify its inventory and byte equality, validates the relative `file:` dependency and its npm integrity, then uses `npm ci --omit=dev --ignore-scripts` in a fresh consumer. The earlier full Linux checks also audit the source and upstream fixture trees. Retain the exact candidate commit, pack inventories, bundle checksums, production dependency inventories and SBOM, audit JSON and exit status, and logs from the two Linux checks. Refresh this evidence for a changed candidate. Record hosted job outcomes against the same commit.

An independent developer uses the frozen bundle and provides the [onboarding record](../execution/beta_release_notes.md#independent-onboarding). Keep the participant's redacted outcome with the artifact digest and compatibility matrix.
