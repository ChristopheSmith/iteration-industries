# Architecture

## The mental model

There are four different things: the **engine** decides what is legal, the
**agents** propose what to do, **Inngest** decides when to execute the work, and
the **website** displays what happened. Do not combine these responsibilities.

```mermaid
flowchart TD
    UI["Next.js FactoryConsole"] --> API["Factory HTTP routes"]
    API --> Gate["Session authorization / shared quota (public only)"]
    Gate --> START["startFactory"]
    START --> DEPT["CPU / RAM / BUS departmentAgent"]
    DEPT --> COL["collectReports"]
    COL --> MIG["migrateFactory"]
    MIG --> DIR["directorAgent"]
    DIR --> MIG
    MIG --> VAL["validatePlan"]
    VAL --> ENG["Factory engine"]
    UI -->|"Authorize / stop via API"| MIG
    MIG -->|"Actual transfers and advance"| ENG
    MIG -->|"Realtime snapshots"| UI
```

All five actual functions are registered in
[`src/app/api/inngest/route.ts`](../src/app/api/inngest/route.ts). The old
[`src/inngest/functions.ts`](../src/inngest/functions.ts) contains an
unregistered example workflow and is not part of the production path.

## Event contracts (current, one generation)

| Event | Producer | Consumer / meaning | Data |
|---|---|---|---|
| `factory/start` | HTTP start | startFactory | sessionId |
| `factory/department.requested` | startFactory | departmentAgent | sessionId, role, state |
| `factory/department.completed` | departmentAgent | collectReports | sessionId, report, state |
| `factory/reports.ready` | collectReports | migrateFactory | sessionId, reports, state |
| `factory/plan.requested` | directorAgent's explicit trigger | directorAgent | attempt, state, reports, feedback (the main path uses step.invoke; not a separately sent event) |
| `factory/approved` | HTTP approval | migrateFactory's wait | sessionId, approved |
| `factory/stop` | HTTP stop | migrateFactory's cancellation expression | sessionId |

The director's real invocation in the current path is a durable
`step.invoke()` and appears as `inngest/function.invoked` in the dashboard.
The current state is carried by value in event/step data, not a global
JavaScript variable or a real hardware computer.

## One complete run

1. A page receives a UUID; the browser subscribes to that session's status.
2. Start sends a stable-ID event. In production, authorization and admission
   happen before the event is sent.
3. Start initializes an index of 0 with all three modules at 0.
4. Three events request department reports. The BUS report has priority;
   all reports are grouped into one session-scoped dossier. Local batching
   can wait for the 30-second timeout even with all three reports present.
5. The director is invoked. Its first mock route fails because BUS leaves
   early. The second route succeeds in a dry-run simulation.
6. Each validation outcome becomes an evaluation score. A maximum of three
   attempts is allowed. The accepted plan waits up to two minutes for a user.
7. Actual state transformations move RAM, CPU and BUS in that order. Sleeps
   give the operations time to appear on the screen.
8. Only once every module reaches index + 1 does advanceFactory increment
   the index. This final snapshot drives the UI's reveal.

## Durable vs. ephemeral state

- Engine snapshots are ordinary TypeScript JSON-serializable structures.
- Durable step results and event history belong to Inngest.
- Realtime messages are a live projection, not a durable replay database.
- Redis stores **admission counters only**, not factory state or transcripts.
- Browser component state is presentation state. Reloading creates a fresh
  session, not restoration of the previous one.

## Future generation protocol (not implemented)

Use a separate generation-request event carrying `sessionId`, `generation`,
`state` and an operating budget. A separate initialization path creates the
first state exactly once. Checkpoint the durable end of one migration
before dispatching the next with a stable event ID. Key batches, approval,
cancellation, idempotency and state storage by session **and generation**
where appropriate. Persistent pause/stop intent must survive gaps between
runs; an event-only cancellation cannot cancel a run that has not begun.

See [design decisions](design-decisions.md) for the order of implementation.
