# Factory experience — live radio and workflow inspector

This feature extends the single-migration MVP; it does not change the factory
engine, authorization policy, deployment configuration, scoring, or migration
route. The final goal is intentionally not displayed before successful completion.

## Roles and their voices

The dialogue in [personality.ts](../src/agents/personality.ts) is scripted.
CPU is impatient, RAM worries about inventory, BUS is protective of logistics,
and the Director is an excessively confident bureaucrat. Each exchange is
published at a genuine workflow checkpoint. The director's rejection dialogue
includes the **actual** validation error. The accepted exchange is only emitted
after `validatePlan` and `step.score` succeed. These are fictional personas,
not model responses, hidden model reasoning, or a new decision-making system.

## Follow the data

```mermaid
flowchart TD
    A[Start: initialize and fan out] --> B[CPU / RAM / BUS department runs]
    B --> C[Collector: batch three reports]
    C --> D[Migration: invoke director]
    D --> E[Validate cloned factory and score proposal]
    E -->|Rejected, budget remains| D
    E -->|Valid| F[Wait for human authorization]
    F -->|Authorized| G[Sleep, transfer, install]
    G --> H[Advance index once]
    F -->|Denied or timed out| I[Stop without advancing]
    A -.-> J[Activity channel]
    B -.-> J
    C -.-> J
    D -.-> J
    E -.-> J
    E -.-> K[Status channel]
    F -.-> K
    G -.-> K
    H -.-> K
    I -.-> K
    J --> L[Department radio and inspector]
    K --> M[Actual floor, controls and final reveal]
```

- [factory-progress.ts](../src/inngest/factory-progress.ts): two strongly typed
  session-specific channels. `factory:<sessionId>` publishes authoritative
  status; `factory-activity:<sessionId>` publishes theatrical radio activity.
- [start.ts](../src/inngest/functions/start.ts) publishes dispatch **after**
  the actual fan-out; [department.ts](../src/inngest/functions/department.ts)
  publishes thinking before the report calculation and report after submission.
- [collect.ts](../src/inngest/functions/collect.ts) publishes successful batch
  validation or a terminal status for an invalid dossier.
- [migration.ts](../src/inngest/functions/migration.ts) publishes director
  deliberation before invocation and the outcome after actual validation/scoring.
- [factory-activity-view.ts](../src/app/factory-activity-view.ts) deduplicates
  stable activity IDs, derives departmental readiness and maps actual evidence
  to the inspector. It does not modify the factory. Status dossier reports
  take precedence over activity reports.
- [FactoryConsole.tsx](../src/app/FactoryConsole.tsx) subscribes separately,
  preserving migration-only lifecycle messages even when department runs end.
  [FactoryActivity.tsx](../src/app/FactoryActivity.tsx) renders the transcript,
  evidence inspector, and final illustrative array of plots.
- [FactoryFloor.tsx](../src/app/FactoryFloor.tsx) and
  [factory.module.css](../src/app/factory.module.css) animate actual module
  locations and installation phases, not a fabricated transfer timer.

## Inngest challenge

The inspector distinguishes:

- **Observed** — real workflow notification establishes an operation occurred.
- **In progress** — a workflow stage has started but the evidence for completion
  has not arrived.
- **Configured** — a scheduler setting or conditional path exists, but this run
  has not demonstrated that it was exercised.
- **Not reached** — no related activity has been received yet.

On a normal successful run, expect seven observed primitives (days 1, 3, 4,
5, 9, 11, 12). Fail-fast is configured unless an invalid dossier or exhausted
planning budget triggers the real error path. Concurrency, throttling,
debounce and priority are configured, not measured by this front end.
Expand each inspector card for its code location; use the
[12-day implementation map](inngest-primitives.md) for detailed links.
The mock rejection is an unsuccessful evaluation, not a NonRetriableError.

## Cost and deployment

No provider keys, new dependency, new Inngest function, new environment
variable or added artificial sleep. The usual two-attempt run has 12 extra
durable Realtime publications: one dispatch, six department updates, one
dossier, and four director updates. Publications are subject to normal SDK
retry behavior. The bounded three-attempt path remains intact. Two separate
Realtime subscriptions use two token requests against the existing eight-token
session quota; public admission/start limits and the session capability are
unchanged. Each channel keeps at most 40 recent non-lifecycle messages in the
browser. Public reconnect behavior is unchanged.

No persistent transcript or simulated additional factories. The array reveal
is a visual metaphor for the actual index change, not a claim of continuous
execution. The user can start a new bounded session after completion.
Do not turn on unbounded chained workflows before introducing enforceable
generation, spend, time and cancellation budgets.

## Verification

```sh
npm test
npm run typecheck
npm run build
npm run test:e2e
```

The tests check real handler ordering and emissions, rejected/accepted plan
dialogue, separate token scopes and quota authorization, deduplication,
report precedence, truthful inspector labels, isolation from radio lifecycle
messages, actual transfer positions, absence of early reveal, denial without
movement, and mobile viewport fit. Browser tests use isolated localhost
services rather than production. See [regression testing](regression-testing.md).
