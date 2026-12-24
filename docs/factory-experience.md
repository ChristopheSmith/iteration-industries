# Factory experience — live radio and workflow inspector

This feature extends the single-migration MVP; it preserves the factory engine,
deployment configuration and scoring. The final goal is intentionally not
displayed before successful completion. The [live operations control diagram](operations-control.md)
renders the existing telemetry as an industrial office below the assembly floor and radio. The [iterator finale](iterator.md)
adds a separately authorized, bounded continuation and varied valid routes.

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
    C --> D[Migration: invoke two competing candidates]
    D --> E[Validate each cloned factory and score candidate]
    E -->|Both rejected, one attempt remains| D
    E -->|Valid first cycle| F[Wait for human authorization]
    E -->|Valid after continuation authorization| G
    F -->|Authorized| G[Sleep, transfer, install]
    G --> H[Advance index once]
    H -->|First checkpoint: optional continuation| D
    H -->|Authorized remaining cycles, capped at five relocations| D
    F -->|Denied or timed out| I[Stop without advancing]
    A --> N[CPU commissioning queue]
    N -.-> J[Activity channel]
    A -.-> J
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
  deliberation before parallel invocation and the selected result. The
  [director](../src/inngest/functions/director.ts) validates and scores each branch.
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

With the [commissioning extension](commissioning.md), a healthy authorized
demo can show **12/12 observed**. Independent branches are actually scored;
the intentionally impossible BUS-first branch terminates non-retriably.
CPU's excessive status pings and permit revisions, RAM's exclusive inventory
audit, the urgent BUS transport permit, and the cancelled CPU reminder
provide measured scheduling evidence. Missing evidence does not turn green.

Expand each inspector card for its measurement and code location; use the
[12-day implementation map](inngest-primitives.md) for detailed links.

## Cost and deployment

No new provider keys, dependencies, environment variables or public routes.
The commissioning extension adds six registered functions and eleven
bounded extra runs per admitted session (see [commissioning](commissioning.md)).
The two separate Realtime subscriptions use the same two token requests
against the existing eight-token session quota; public admission/start
limits and the session capability are unchanged. The browser retains up to
100 status and 160 activity messages. Public reconnect behavior
is unchanged.

No persistent transcript or simulated additional factories. The array reveal
is a schematic horizon of unoccupied plots, with the factory at its
server-confirmed index. The user may authorize four more real migrations
after the first result; otherwise no more work starts. A new session still
starts at zero. Do not enable unbounded chained workflows before introducing
enforceable generation, spend, time and cancellation budgets.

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
