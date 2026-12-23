# Testing and understanding the system

## Regression commands

```sh
npm ci
npm test
npm run typecheck
npm run build
npm audit --omit=dev
```

The original 31 module/integration tests, the next 41 MVP tests, and the
20 public-demo tests now total **92** tests in nine Vitest files. Tests mock
durable steps and external clients when appropriate. They do not claim a
hosted scheduler, Redis service or browser was exercised. See deployment
for separate acceptance tests and the unresolved security review.

| Layer | Tests | What evidence it provides |
|---|---|---|
| Engine and modules | tests/modules, tests/integration | Valid operations, availability, state preservation |
| Planning | tests/agents/validatePlan.test.ts | Valid permutations, rejection, dry-run immutability |
| Workflow | tests/inngest/workflows.test.ts | Handler decisions, configured scheduler values, bounded retries |
| HTTP local | tests/api/factory.test.ts | Event shapes and session-scoped token |
| HTTP public | tests/api/public-demo.test.ts | Signed capability, wrong session, expiry, fail-closed configuration, reservation outcomes, oversized body |
| Local integration | scripts/smoke-factory.mjs | Actual Next.js HTTP and local Inngest Realtime, successful migration |

The public tests mock the Redis REST response and verify the EVAL protocol
and call order. Real Redis execution and atomic behavior must still be
checked against a separate staging database.

## Live scheduler acceptance

Run the two processes in the README, then in a third terminal:

```sh
node scripts/smoke-factory.mjs
```

Expected notifications: reports-ready, plan-rejected, waiting-approval,
preparing, three transferred notifications (RAM CPU BUS), complete with
index 1 and all three modules at 1.

This script is local-only; it does not bypass production authorization.

Manual dashboard checks:

- Approve: two director invocations and scores false/true, exactly three
  transfers and one advance.
- Deny and timeout: no transfers or advance.
- Stop during migration: matching run is cancelled; no rollback of completed work.
- Different sessions: reports, decisions, stop and statuses remain separate.
- Debounce: send distinct event IDs with the same session within the two-second
  debounce window using the local dashboard (not repeated HTTP stable IDs).
- Throttle, concurrency, priority: inspect scheduling while queued.
- Batching: three departmental reports produce one dossier; partial group fails.
- Review production quota exhaustion, duplicate starts and wrong-session tests
  as specified in deployment.md.

## A learning exercise for the maintainer

Trace one execution on paper, with the editor and dashboard side by side.
Locate each handler and answer without looking up API syntax:

1. Where does index 0 come from? Why doesn't moving RAM advance it?
2. What changes if RAM is missing? Where does that exception originate?
3. Why is the first mock plan invalid? What feedback does the director receive?
4. Why are retries bounded? Where would a third rejected attempt stop?
5. What exact event wakes the two-minute wait?
6. Why is the website's 202 response not completion?
7. How does the UI obtain actual module state?
8. Why is the public quota counter not a JavaScript variable?
9. Which credentials are allowed to enter the browser, and which are not?
10. Why does a new generation need separate identity and approval matching?

Then make one safe change: reverse the two valid module positions but keep
BUS last. Update the intended plan and route assertions; verify the invariant
tests still hold. Revert the experiment unless you intend to keep it.
