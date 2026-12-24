# 12 Days of Weird Workflows — implementation map

Challenge: [official rules and lessons](https://www.inngest.com/12-days-of-workflows).
The challenge categorizes twelve primitives. The goal is a public, deployed,
deliberately overengineered workflow for a simple task, plus a public repository.
The page lists December 23 as the submission deadline.

This table describes the actual implemented call sites, not a wish list.

| Day | Primitive | Where | Why it belongs in this factory |
|---:|---|---|---|
| 1 | Durable steps | [start.ts](../src/inngest/functions/start.ts), [migration.ts](../src/inngest/functions/migration.ts): initialize, validate-plan, transfer, advance | Record each operation separately; a completed step survives retries. |
| 2 | Fail fast | [collect.ts](../src/inngest/functions/collect.ts), [migration.ts](../src/inngest/functions/migration.ts): NonRetriableError | Stop impossible dossiers/plans rather than retrying a deterministic violation indefinitely. |
| 3 | Invoke | [migration.ts](../src/inngest/functions/migration.ts): request-plan-N | Director is an independently invoked function with a returned plan. |
| 4 | Wait for event | [migration.ts](../src/inngest/functions/migration.ts): await-authorization | Human authorization must match the session; two-minute timeout. |
| 5 | Sleep and cancel | [migration.ts](../src/inngest/functions/migration.ts): prepare-machinery, install-ID, cancelOn | Show physical preparation/installation; let the visitor stop the active migration. |
| 6 | Concurrency keys | [department.ts](../src/inngest/functions/department.ts): concurrency limit 1 keyed to session | Serialize reports from the same factory while separating different factories. |
| 7 | Throttling | [department.ts](../src/inngest/functions/department.ts): throttle limit 1 per second | Restrict department throughput rather than dispatch all work immediately. |
| 8 | Debounce | [start.ts](../src/inngest/functions/start.ts): debounce keyed to session, 2 seconds | Coalesce genuinely repeated start triggers. The HTTP stable ID and public admission also independently prevent duplicate starts. |
| 9 | Fan-out | [start.ts](../src/inngest/functions/start.ts): request-department-reports | Dispatch one event for each of the three departments. |
| 10 | Priority | [department.ts](../src/inngest/functions/department.ts): BUS priority expression | Prioritize transport instructions when the scheduler has queued work. |
| 11 | Batching | [collect.ts](../src/inngest/functions/collect.ts): batchEvents maxSize 3, timeout 30s, session key | Assemble the dossier and reject partial/duplicate or not-ready groups. |
| 12 | Agent Evals | [migration.ts](../src/inngest/functions/migration.ts): step.score; [client.ts](../src/inngest/client.ts): scoreMiddleware | Record the real yes/no outcome of each simulated plan. |

Realtime is an extra feature, not a replacement for any of the twelve days:
[factory-progress.ts](../src/inngest/factory-progress.ts) defines the channel
and [migration.ts](../src/inngest/functions/migration.ts) publishes snapshots.
The [live inspector](factory-experience.md) shows actual evidence in the browser
without claiming scheduling constraints were exercised on every run.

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
