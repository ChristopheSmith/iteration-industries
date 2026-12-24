# 12 Days of Weird Workflows — implementation map

Challenge: [official rules and lessons](https://www.inngest.com/12-days-of-workflows).
The challenge categorizes twelve primitives. The goal is a public, deployed,
deliberately overengineered workflow for a simple task, plus a public repository.
The page lists December 23 as the submission deadline.

This table describes the actual implemented call sites, not a wish list.

| Day | Primitive | Where | Why it belongs in this factory |
|---:|---|---|---|
| 1 | Durable steps | [start.ts](../src/inngest/functions/start.ts), [migration.ts](../src/inngest/functions/migration.ts): initialize, validate-plan, transfer, advance | Record each operation separately; a completed step survives retries. |
| 2 | Fail fast | [collect.ts](../src/inngest/functions/collect.ts), [director.ts](../src/inngest/functions/director.ts), [migration.ts](../src/inngest/functions/migration.ts): NonRetriableError | Stop the impossible BUS-first candidate without killing its valid sibling; also reject impossible dossiers. |
| 3 | Invoke | [migration.ts](../src/inngest/functions/migration.ts): request-plan-N | Two candidates are invoked in parallel; allSettled lets an invalid branch fail independently. |
| 4 | Wait for event | [migration.ts](../src/inngest/functions/migration.ts): await-authorization | Human authorization must match the session; two-minute timeout. |
| 5 | Sleep and cancel | [migration.ts](../src/inngest/functions/migration.ts): prepare-machinery, install-ID, cancelOn | Show physical preparation/installation; let the visitor stop active migration. Commissioning also cancels a sleeping CPU reminder. |
| 6 | Concurrency keys | [department.ts](../src/inngest/functions/department.ts): concurrency limit 1 keyed to session | Serialize department work; RAM holds a shared commissioning desk while two jobs contend. |
| 7 | Throttling | [department.ts](../src/inngest/functions/department.ts), [commissioning.ts](../src/inngest/functions/commissioning.ts): keyed throttle | Restrict department throughput; submit four CPU pings in one batch and observe actual delayed releases with a 5s period. |
| 8 | Debounce | [start.ts](../src/inngest/functions/start.ts): debounce keyed to session, 2 seconds | Coalesce start triggers and, during commissioning, three distinct CPU permit revisions. |
| 9 | Fan-out | [start.ts](../src/inngest/functions/start.ts): request-department-reports | Dispatch one event for each of the three departments. |
| 10 | Priority | [department.ts](../src/inngest/functions/department.ts): BUS priority expression | Prioritize transport instructions; BUS actually competes with an earlier CPU status request in commissioning. |
| 11 | Batching | [collect.ts](../src/inngest/functions/collect.ts): batchEvents maxSize 3, timeout 30s, session key | Assemble the dossier and reject partial/duplicate or not-ready groups. |
| 12 | Agent Evals | [director.ts](../src/inngest/functions/director.ts): step.score; [client.ts](../src/inngest/client.ts): scoreMiddleware | Record the real yes/no outcome of each independently simulated candidate. |

Realtime is an extra feature, not a replacement for any of the twelve days:
[factory-progress.ts](../src/inngest/factory-progress.ts) defines the channel
and [migration.ts](../src/inngest/functions/migration.ts) publishes snapshots.
The [commissioning workflow](commissioning.md) exercises the conditional
primitives as part of the normal demonstration and publishes measured
evidence. A healthy successful run can show 12/12 observed.

## Evidence and limitations

The [workflow contract tests](../tests/inngest/workflows.test.ts) assert
handler behavior and scheduler configuration. The earlier local
[scheduler smoke test](../scripts/smoke-factory.mjs) confirmed the main path
from fan-out through evaluation, authorization and reconstruction. Neither
proves every scheduler behavior under concurrent traffic.

For judging, run the application, view the Inngest trace, and use
[testing.md](testing.md) for the manual cases (denial, timeout, stop,
debounce, throttle, priority, batching and isolation). API calls that prevent
duplicate starts are not themselves evidence of scheduler debounce.

Day 12 implements actual plan scores with mock agents. The official lesson
also demonstrates `group.experiment()`; an A/B planning experiment and real
LLM inference are not yet implemented. Do not claim them as completed.
