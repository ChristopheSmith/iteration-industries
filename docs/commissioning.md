# Departmental affairs — exercising all twelve primitives

The factory does one real migration by default, with an optional
[bounded continuation](iterator.md). Its agents are deterministic mock
personas, and their disagreements have real workflow consequences.

## Competing routes

The [migration workflow](../src/inngest/functions/migration.ts) invokes the
[director](../src/inngest/functions/director.ts) twice in parallel with the
same immutable factory snapshot. Each candidate proposes a route, simulates
it with `validatePlan`, records its real boolean evaluation with
`step.score`, and publishes dialogue.

Candidate 1 wants BUS to leave first. That is impossible under the factory
engine's rules. The candidate throws a **NonRetriableError**, and Inngest
terminates that invocation without retrying the deterministic violation.
Candidate 2 independently proposes RAM → CPU → BUS, validates successfully,
and returns its route.

The parent uses `Promise.allSettled` so one rejection cannot kill its sibling.
It chooses the lowest-numbered valid candidate deterministically, re-validates
the returned route at the authority boundary, and asks the human for approval.
If both initial branches fail, it allows exactly one final attempt supplied
with their failure messages. If that also fails, migration terminates without
moving a module. No candidate is allowed to mutate the real factory.

The red director run in the Inngest dashboard is **intentional**. It is the
fail-fast primitive working, not the migration failing.

## CPU's micromanagement

CPU insists on frequent status checks and changes the permit office's
instructions repeatedly. The [commissioning workflow](../src/inngest/functions/commissioning.ts)
is dispatched once by the normal admitted start. It runs alongside the
departmental reports and never publishes to the authoritative migration
status channel:

| Control | Actual activity | Evidence |
|---|---|---|
| Sleep and cancel | CPU schedules another status reminder; RAM cancels the sleeping rehearsal using a session-matched event. | Inngest's terminal `inngest/function.cancelled` event confirms the rehearsal stopped. If it continues, the check fails. The main migration also uses durable sleeps. |
| Concurrency | RAM occupies an exclusive desk while CPU's routine status request and BUS's urgent transport permit contend for the same session-keyed slot. | Three measured code execution intervals do not overlap. |
| Throttling | Four CPU status pings enter a keyed queue in one batch with a 5-second period, limit 1 and burst 1. | Acknowledged batch and four matching distinct starts. Cumulative release times must be consistent with the two initial slots and later replenishment. The radio reports how long each ping waited. |
| Debounce | CPU sends three distinct permit revision events. | Only pulse 3 is observed during a bounded quiet/observation window; the dispatch timestamps and execution timestamps must agree. |
| Priority | The CPU routine request is submitted first while RAM holds the slot; BUS's urgent permit is submitted next with priority 120. | The urgent job actually executes ahead of the routine job, with both requests accepted before RAM releases the slot. |

The queue holds its slot for about four seconds *inside a step* to create
real contention. A durable sleep would release the slot. The throttled jobs
are otherwise separate from this concurrency demonstration so a serialization
delay cannot itself be counted as throttle evidence.

## What "12/12 observed" means

The other days come from the real migration: durable state operations,
invocations, human authorization, fan-out, batched reports, and recorded
agent scores. The [evidence evaluator](../src/inngest/commissioning-evidence.ts)
and [inspector](../src/app/factory-activity-view.ts) use live observations,
not a hard-coded green badge or a timer that assumes success.

Timing samples are application entry/exit wall-clock observations, not
scheduler billing metrics or a formal proof of causality. Debounce is checked
within an eight-second observation window. Throttle allows 1 second of
measurement variation, checks cumulative delays from the acknowledged batch
and requires a visible spread of actual starts rather than exact adjacent gaps.
Cloud workers can be delayed after throttling grants capacity. If
required results are missing, overlap, arrive outside the measurement window,
or have the wrong ordering, the relevant card is not marked observed.
Open each card to see measured gaps/order and its source files; inspect
the Inngest run trace for scheduler-level verification.

## Cost, registration and limits

This adds six registered function definitions (eleven total) but no new
public API, environment variable, dependency or LLM provider. The normal
two-candidate demonstration schedules eleven additional commissioning runs:
one coordinator, three exclusive-desk jobs, four pings, one debounced
permit, one reminder and one cancellation observer. The failed candidate
is one of the existing two director invocations. The third candidate is
only used if needed. All exercises are bounded and session-scoped, with
stable event IDs. The disposable jobs use retries=0; director branches
have a retry budget but a NonRetriableError terminates invalid routes.

Existing public admission, per-minute start, signed session and token limits
remain in place. This does increase work per admitted start; use the
existing deployment start cap to limit usage. Do not turn on an unbounded
factory loop or real LLM calls for the competition demonstration.

Deploy the tested commit, then verify Inngest registers all eleven functions.
Keep your working signing/event keys unchanged.

## Verification

Run `npm test`, `npm run typecheck`, `npm run build`, then
`npm run test:e2e` with existing local dev servers stopped.

The tests check scheduler settings, unique event IDs, real branch failure,
parallel invocation, selection and fallback, false-positive measurements,
cancellation confirmation, no real movement before authorization, a successful
12/12 browser run, denial and mobile layout. Browser tests use the actual
isolated localhost Inngest dev scheduler. There are no cloud test runs.
