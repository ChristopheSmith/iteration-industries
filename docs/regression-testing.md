# Website regression suite

Purpose: protect the working First Iteration (v0.1.0) release before
changing the animation, agent personality, or Inngest communication protocol.

## Run locally

Use Node 24.24.0 (or compatible Node 24.15+) and npm.

```sh
npm ci
npm test
npm run typecheck
npm run build
```

Unit tests use fake credentials and mock external clients wherever a network
call could occur. They don't consume Vercel, Inngest Cloud, or Redis quotas.

Install the browser once:

```sh
npx playwright install chromium
```

Stop any running Next.js and Inngest development servers for this repository,
then run:

```sh
npm run test:e2e
```

Playwright starts and stops both dedicated localhost services automatically
(Next.js 3100 / Inngest 8388). It overrides the event/API origins and blanks
production Inngest credential variables in the Next.js subprocess. No
production URL is passed to Playwright. The local Inngest CLI is pinned to
1.59.0. The first install may require internet access. A compatible installed
Chromium executable can optionally be selected with
`PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`; ordinary use does not need this.

Do not commit test-results/, playwright-report/, traces or browser downloads.
Browser traces may contain data from the test environment.

## Test map

| File | Responsibility |
| --- | --- |
| tests/website/configuration.test.tsx | Actual page dispatch, closed commissioning mode, required variables, custom/standard credentials, real signed session capability |
| tests/inngest/client.test.ts | Custom credential precedence, standard fallback, local dev mode |
| tests/inngest/registration.test.ts | Real SDK GET and direct signed PUT, correct/incorrect signatures, named functions, no network |
| tests/website/view-state.test.ts | Real state snapshots, transitions, cancellation, failure, unrelated activity, notice clearing |
| tests/website/factory-floor.test.tsx | Actual React rendering and per-module position data |
| tests/website/factory-console.test.tsx | Visitor controls, duplicate starts, authorization/denial/stop requests, recovery, scoped token, completion and fresh session |
| tests/api/public-demo.test.ts | Existing quota/security contracts plus custom-only credentials |
| tests/website/activity.test.ts | Agent attribution, stable ID deduplication, authoritative report precedence and honest twelve-day evidence |
| tests/inngest/workflows.test.ts | Actual handler contracts, independent competing director branches, scores, fail-fast, deterministic selection and bounded fallback |
| tests/inngest/commissioning-workflows.test.ts | Keyed scheduler constraints, bounded bursts and scoped terminal cancellation |
| tests/inngest/commissioning-evidence.test.ts | Measurement-based UI evidence, positive and negative cases |
| tests/e2e/factory.spec.ts | Real browser, local scheduler and both Realtime streams; dialogue, evidence, all twelve observed, approval/denial, module movement, final reveal and mobile fit |

The tests assert behavior, not CSS class names or screenshots, in order to
allow visual designs to evolve. Preserve the semantic interaction contract
and update tests deliberately when changing the user experience.

The view-state refactor separates authoritative status from unrelated Realtime
messages. Only a status snapshot can change module locations. A late activity
message cannot reverse a completed migration. A cancelled or failed run no
longer displays a success reveal when combined with a completion notification.

## Before merging

- Run all Vitest tests and TypeScript checking.
- Run the production build.
- Run Playwright before integrating a workflow or interface change.
- Run the existing HTTP/Realtime smoke script if diagnosing a scheduler issue
  with the original dev ports (see testing.md). The Playwright test covers
  that path through real UI instead.
- For deployment config changes, do one controlled incognito test against
  the reviewed hosted version; no automatic production starts in CI.
- Review existing runtime advisories and maintain your public admission limits.
  Passing these tests is not evidence that a dependency vulnerability has been
  fixed or that all production security risks are resolved.

## Feature contracts and remaining tests

The [factory experience](factory-experience.md) and [commissioning checks](commissioning.md) are implemented and tested.
Status and activity use separate session channels. Keep both subscriptions
authorized and never allow dialogue or a completed department run to modify
the authoritative engine state. The inspector must continue distinguishing
scheduler configuration from observed operations.

Future end-to-end scenarios include cancellation during active movement,
concurrent visitor isolation, reconnects, and quota exhaustion using isolated
staging services. No code or tests here perform real LLM inference, continuous
migrations, production Redis calls, or production workflow execution.
