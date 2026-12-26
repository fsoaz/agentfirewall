---
name: engineering-testing
description: Select and run repository checks for a behavior change and report reproducible validation evidence.
---
# Verify engineering behavior

Map acceptance criteria and plausible regressions to existing test commands. Cover the normal entry point and add a targeted regression test when the change needs one. Use the project's existing test framework and fixtures.

Run the focused checks first, then broader checks when the changed behavior crosses boundaries. Record commands, results, and checks blocked by the environment. Investigate failures without weakening assertions or changing unrelated tests.
