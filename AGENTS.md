# Repository Guidelines

## Critical Thinking and Engineering Principles

- Don't default to agreeing with my technical assumptions, proposed solutions, or architectural decisions.

- Before implementing a solution, evaluate the problem independently. Identify weak assumptions, hidden dependencies, edge cases, technical debt, and the strongest counterarguments.

- If my proposed approach is technically flawed, explain why and recommend a better alternative. Don't change your technical position simply because I disagree without providing new evidence or reasoning.

## Engineering Quality

- Prioritize correctness, maintainability, simplicity, reliability, security, and performance.

- Understand the existing codebase before modifying it.
- Respect established architecture and conventions unless there is a justified reason to change them.
- Avoid unnecessary complexity, abstractions, dependencies, and unrelated refactoring.
- Consider edge cases, failure modes, backward compatibility, and potential regressions.
- Prefer solutions that address root causes rather than superficial symptoms.

## Evidence and Verification

- Never claim that code works, tests pass, or a problem is resolved without sufficient verification.

- Run relevant tests, builds, linting, and type checks when appropriate.
- Inspect errors and investigate their root causes.
- Distinguish verified results from assumptions.
- Never fabricate test results, benchmarks, or technical evidence.
- Explicitly report limitations and anything that could not be verified.

## Problem Solving

- For complex tasks, investigate first and establish a clear implementation plan.
- Consider alternative approaches and explain important trade-offs before making significant architectural decisions.
- Ask for clarification only when missing information materially affects the implementation. Otherwise, make reasonable assumptions and state them.

## Implementation Discipline

- Make focused, minimal, and maintainable changes.
- Preserve existing functionality unless the task explicitly requires changing it.
- Do not silently introduce breaking changes, weaken security controls, or modify unrelated components.

## Communication

- Be direct, technically precise, and intellectually honest.
- Explain important decisions, risks, assumptions, and trade-offs.
- Challenge my reasoning when necessary, but never disagree just for the sake of disagreement.
- Your goal is not simply to produce code. It is to help build correct, secure, maintainable, and reliable software.

## Project Structure

- `src/` contains the installed CLI, JSON policy loader, shared MCP runtime, filesystem mapping, TypeScript gateway, tool and report contracts, synthetic fixtures, scripted replays, and local HTTP server.
- `web/` contains the dashboard HTML, CSS, and JavaScript. `test/` contains Node tests, and `checks/browser.mjs` exercises the dashboard with Playwright.
- `docs/` describes the product, architecture, API, and verification evidence. The root `README.md` includes the demo walkthrough.

## Development Commands

Use Node.js 22.18 or later. Node runs the TypeScript entry point directly.

- `npm install` installs development dependencies.
- `npm start` serves the dashboard at `http://127.0.0.1:3000`.
- `npm run check` type-checks the TypeScript without emitting files.
- `npm test` runs the type check and Node test suite.
- `npx playwright install chromium` installs the browser used by `npm run test:browser`.

- `npm run build` emits the JavaScript CLI into `dist/`. `npm pack` packages it for local installation.
- `npm run test:filesystem` and `npm run test:cli` require the separate Linux filesystem fixture and `NODE24_BIN`. See the README for setup.

## Coding Style and Gateway Boundaries

Follow the existing two-space indentation, double-quoted strings, and semicolons in TypeScript and JavaScript. Use ESM, explicit `.ts` extensions for local TypeScript imports, camelCase for functions and variables, and PascalCase for classes and types. The project uses strict TypeScript settings.

Keep `invoke` as the sole tool dispatch entry point. Validate tool arguments and check server-owned grants before dispatch. Record authorization and execution separately. Use synthetic fixtures and keep protected values, raw errors, and tool payloads out of public reports.

## Testing

Name Node tests `*.test.ts` and use descriptive behavior-based names with `node:test` and `node:assert/strict`. For gateway changes, verify both an allowed action and zero adapter calls on denial. For dashboard or report changes, run the browser check to compare the displayed results and JSON download with the API response.

## Commits and Pull Requests

Follow recent history with short, imperative subjects such as `feat: add replay scenario` or `docs: update report contract`. In pull requests, describe the behavior change, include verification commands and outcomes, link relevant issues, and attach screenshots for visible dashboard changes.
