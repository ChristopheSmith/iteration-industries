# Design decisions and roadmap

A minimal decision record helps explain the parts of the project that
should not change accidentally.

| Decision | Why | Tradeoff |
|---|---|---|
| One conserved CPU/RAM/BUS inventory | Cannibalization is meaningful, not copying resources | A transfer can strand the factory; rules matter |
| Immutable engine state | Easy to test and to checkpoint/replay | Callers must avoid nested mutation |
| Agent plans are untrusted | Creativity is permitted but legality is deterministic | Agents cannot directly execute arbitrary tools |
| Department fan-out plus dossier | The bureaucracy is intentionally overengineered | Waits for reports; scheduler configuration matters |
| Real snapshots drive animation | Visualization stays faithful to executed work | Live connection must stay open |
| Session isolation | Separate visitor experiences | Generation-specific isolation still needed for looping |
| No real model calls in MVP | Cost and deterministic tests | No genuine learning or AI dialogue yet |
| Public mode disabled by default | Protect quotas and credentials | Hosted deployment requires explicit configuration and review |
| Signed page capabilities with Redis | No accounts needed to try a bounded demo; shared atomic counters | Anonymous traffic can exhaust quotas; Redis does not persist factory state |
| Lifetime fixed budget plus minute starts | Limit accidental autonomous compute | Budgets do not reset without operator intervention |
| Plots use the index | Connect the industrial narrative to a computational location | The final exit zoom-out is still planned |

## Product story

At first, the visitor sees a company that appears to be fulfilling an
important industrial mandate. Its CPU, RAM and BUS departments must
disassemble their own factory and rebuild it on the next plot.
The visual labels are ordinal plot identifiers, not fixed Site A/B.
The elaborate organizational machinery is the point.

The final reveal should occur on **Exit**, not automatically after every
round: zoom out until the plots are cells in an array, and reveal the
iterator's state. The following conceptual pseudocode is explanatory,
not the execution implementation:

```ts
while (authorized && budgetRemaining) {
    await migrateNextGeneration();
}
```

The current single-generation version reveals the index when it completes;
do not claim a cinematic camera or endless operation is implemented.

## Ordered deliverables after hosting preparation

1. **Verify deployment**: resolve/review the flagged dependency issue,
   configure isolated staging and then reviewed public hosting.
2. **Harden the engine contract**: validate inventory uniqueness and locations
   before accepting external state; add malformed-state tests.
3. **Generation orchestration**: initialize once, persist latest state,
   hand off a stable session+generation event after one successful migration.
   Match reports, approval and cancellation by generation; check pause/stop
   intent and expiry before dispatch. Use atomic per-generation budget leases.
4. **Bounded multiple generations**: test at least three migrations, failed
   plan, cancellation between runs, duplicate dispatch, exhausted budget and
   reload. Increase the budget deliberately; never implement unrestricted public
   loops or an unbounded serverless request.
5. **Communication view**: selectable transcript of actual reports, proposals,
   feedback and decisions, with sender/recipient and generation.
6. **Exit reveal**: abandoned plots, camera/pan out to indexed array, final joke.
7. **Real provider adapter**: keep mocks for CI. Set separate token, timeout
   and retry budgets and validate provider results. No live LLM credentials
   are needed to run the existing demo.
8. **Learning/experiments**: bounded memory summaries and testable strategy
   comparisons rather than unbounded context accumulation.

## Release discipline

Make one focused branch per milestone; update the associated guide and tests.
Never make continuous operation and public hosting changes in one untested
release. Keep a known-good single-generation demo deployable as the fallback.
