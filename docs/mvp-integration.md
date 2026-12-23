> **Historical baseline:** this guide records the earlier 72-test, local-only MVP. The current hosting-preparation update adds public admission safeguards and more tests; see [deployment.md](deployment.md) and [testing.md](testing.md) for the current configuration.

# MVP: connect the factory to the website

This update preserves the factory engine, module operations, mock agents and the
existing Inngest function registration. It adds tests, session-scoped controls,
real-time progress and a deliberately simple factory-floor visualization.

## Apply the update

The update ZIP contains only changed/new source and test files and this guide;
it is not a complete repository. Commit or stash your existing work first.
From the root of **iteration-industries**:

```sh
git status
# Inspect before overwriting; substitute the actual downloaded ZIP path.
unzip -l ~/Downloads/iteration-industries-mvp-update.zip
unzip -o ~/Downloads/iteration-industries-mvp-update.zip
npm ci
npm test
npm run typecheck
npm run build
```

Verified: eight Vitest files and 72 passing tests (31 existing + 41 new), TypeScript validation and Next.js production compilation.
No package or lockfile changes are necessary.

## Local demo

Open two terminals in the project root. If you already run the Inngest dev server,
stop it first to avoid conflicting ports.

Terminal 1:

```sh
INNGEST_DEV=1 npm run dev -- --hostname 127.0.0.1
```

Terminal 2:

```sh
npx inngest-cli@1.59.0 dev --host 127.0.0.1 --no-discovery -u http://127.0.0.1:3000/api/inngest
```

- Website: http://127.0.0.1:3000
- Inngest dashboard: http://127.0.0.1:8288

Wait for the **LIVE CONNECTION** indicator before pressing Start factory.
The workflow deliberately waits for three departmental reports. The local dev server may wait the full 30-second batch timeout even after all three reports arrive. The first
director proposal is invalid (BUS cannot leave first), then the second proposal
should be accepted. Click **Authorize** when prompted. If the decision was sent
before the durable wait had registered, press Authorize again while it still
says it is waiting. It is safe to resend the same decision during this wait.
The workflow moves RAM, CPU, then BUS, with short installation sleeps.
Only after reconstruction does the integer reveal appear.
Deny terminates the authorization path; Stop requests session-scoped cancellation
once migration has begun. New session reloads the page after a terminal outcome.

## Structure

```mermaid
flowchart TD
    UI["FactoryConsole.tsx"] -->|"POST start"| START["startFactory"]
    START -->|"Three department requests"| DEPT["departmentAgent"]
    DEPT -->|"Reports"| COL["collectReports"]
    COL -->|"Dossier"| MIG["migrateFactory"]
    MIG -->|"Invoke proposal"| DIR["directorAgent"]
    DIR -->|"Proposed route"| MIG
    MIG -->|"Dry-run validation"| VAL["validatePlan"]
    UI -->|"POST approve or stop"| MIG
    MIG -->|"Transfer + advance"| ENGINE["Factory engine"]
    MIG -->|"Realtime snapshots"| UI
```

| File | Responsibility |
| --- | --- |
| `src/inngest/factory-progress.ts` | Defines the typed, session-specific Realtime channel and snapshot contract. |
| `src/inngest/functions/migration.ts` | Publishes actual workflow state after planning, authorization, transfer and reconstruction. |
| `src/app/api/factory/control.ts` | Validates JSON/session identity and sends server-side Inngest events. |
| `src/app/api/factory/{start,approve,stop}/route.ts` | Browser-to-Inngest event endpoints. |
| `src/app/api/factory/token/route.ts` | Issues a subscription token restricted to that session's status channel. |
| `src/app/page.tsx` | Supplies a stable session identifier for the page. |
| `src/app/FactoryConsole.tsx` | Displays real workflow snapshots, sends decisions, and animates module locations. |
| `src/app/factory.module.css` | Responsive control room and module motion; reduced-motion support. |

The visualization never determines whether a transfer is legal. That remains
the responsibility of the factory engine and plan validator.

## Automated test scope

- `tests/agents/validatePlan.test.ts`: all six permutations, invalid inventories,
  immutable validation, mock director retry.
- `tests/inngest/workflows.test.ts`: fan-out, department reports, dossier validation,
  director invocation, feature configuration, feedback loop, score values,
  bounded retry, authorization, timeout/rejection, transfer order, progress
  snapshots, conservation, RAM preservation and final index.
- `tests/api/factory.test.ts`: stable duplicate-start event ID, matching session,
  both authorization values, stop, request validation, scoped token, production block.

Workflow tests run real handlers against mocked durable step methods. They
assert the intended behavior and Inngest configuration, but do not replace
a real scheduler test. The HTTP tests stub the Inngest network client.

## Live acceptance checklist

For an automated smoke run against the actual local Next.js and Inngest servers,
start both terminals as described above, then run this in a third terminal:

```sh
node scripts/smoke-factory.mjs
```

It renders the initial HTTP page, obtains a session-scoped token, subscribes to
actual Realtime notifications, starts one factory, approves the accepted plan,
and asserts all three modules reach the next index exactly once. This is an
integration smoke test using the actual scheduler, separate from Vitest. It
does not test browser hydration or CSS animations. The smoke run passed in the development environment: reports ready, first plan rejected, second accepted, preparation, RAM/CPU/BUS moved, then index advanced to 1. Interactive browser verification remains for your local machine.

In addition to `npm test`, check each of these on the running local app:

| Scenario | Expected evidence |
| --- | --- |
| Approve normal migration | Actual director invocations 1 and 2, scores false/true, wait completes, RAM/CPU/BUS transfers, exactly one advance. |
| Deny | No transfer or advance; authorization denied. |
| Do nothing for 2 minutes | Run returns stopped; no transfer or advance. |
| Press Stop during migration | Migration is cancelled; no subsequent steps (already completed transfers are not undone). |
| Two browser sessions | Each receives only its own status; approval/stop from one does not govern the other. |
| Debounce | In dashboard send multiple distinct factory/start events with the same sessionId inside the configured two-second window; verify one debounced run. The website itself uses a stable event ID to prevent duplicate start requests. |
| Throttle/concurrency/priority | Inspect actual dashboard scheduling, not merely handler output. |
| Batch | Inspect one batch of three reports with the same sessionId; a partial batch should fail after the configured timeout. |

## Current boundaries

- Mock departmental agents and mock director are unchanged. There are no LLM
  calls, API charges, new packages, or automatically repeated migrations.
- The realtime feed is live-only, not a database. It is not guaranteed to replay
  messages after a reload/disconnection. Run the demo in one open tab and use
  the Inngest dashboard to inspect a lost/failed/paused run. Early upstream
  failures (before migration) are visible in Inngest, not yet in the website.
- Start, authorize, stop, and token endpoints are development-only. Do not
  expose the development server on a public network. This is intentionally
  not a deployable public demo yet: add authentication or a session ownership
  mechanism, rate limits and a durable state-store before enabling controls in
  production. The production build verifies compilation, not public readiness.
- Only one generation per session. Next steps: production safety and persistence,
  then a bounded multi-generation reveal, then optional LLM adapters with
  per-session token/attempt budgets. Keep the mock agents for deterministic CI.
