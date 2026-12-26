---
name: engineering-browser-testing
description: Verify a user-facing browser workflow when acceptance depends on rendered or interactive behavior.
---
# Verify a browser workflow

Use the repository's browser test setup or an available browser tool. Prefer disposable data and local test services. Establish the starting page and account state, then follow the user-facing interaction and verify the resulting page or state.

Record the browser or harness, the interactions, and what was observed. Check failure states and viewport sizes when the acceptance criteria call for them. Report missing credentials or unavailable browser tooling as blocked checks.
