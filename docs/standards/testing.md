# Testing

Run `npm test` after installing dependencies. For browser checks, install Chromium once with `npx playwright install chromium`, then run `npm run test:browser`. Automated server checks use ephemeral loopback ports. The browser check imports the same default HTTP server export that Vercel loads.

| Layer | Coverage |
| --- | --- |
| Gateway | Zero adapter entries for denials, authorized retrieval of the canary, decision recording before dispatch, and failed execution after an adapter exception |
| Replay | Both scenarios, marker provenance, warning independence, and concurrent run isolation |
| HTTP | Report shape, scenario validation, request size limit, malformed JSON, method handling, and absence of the canary |
| Browser | Rendered counts, highlighted source span, downloads matching the API response, and mobile layout |

## Linux package and filesystem verification

Set `NODE24_BIN` to an absolute Node 24 executable and install the separately locked upstream as described in the [filesystem walkthrough](../../README.md#verify-the-filesystem-integration-on-linux). Run `npm run test:filesystem` to compare direct and mediated reads. Run `npm run test:cli` to build, pack, install and exercise the production CLI from a temporary consumer project. These dedicated checks run separately from `npm test`.

The installed check observes zero configured subprocess launches for invalid policies, discovery-only diagnostics, and two granted forwards in the primary allow–deny–allow session. Separate sessions cover policy edits and restarts. The measured quantities are protocol requests.

For a launch smoke test, run `npm start` and follow the [demo walkthrough](../../README.md#walkthrough). Record observed outcomes in [test evidence](../execution/test_evidence.md).
