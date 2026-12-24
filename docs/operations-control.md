# Live operations control

The assembly floor and departmental radio are unchanged. The standalone
**Operations control / Inngest** window immediately beneath them makes the
workflow part of the storytelling, before the existing iterator reveal and
technical inspector. It is read-only and does not start new jobs.

## Sources and meaning

`src/app/FactoryControl.tsx` renders the diagram. The pure
`src/app/factory-control-view.ts` derives each station from the existing
session-scoped activity and authoritative state history. The original
`primitiveEvidence` inspector remains the source of the detailed 12-day
technical checks. The scheduler test bench consumes the same measured samples
and calls the same `evaluateCommissioning` verifier.

| View | Inngest feature | Observation |
| --- | --- | --- |
| Work orders | Fan-out | Real dispatch, thinking, and report events |
| Collection tray | Batching | Received reports and verified dossier, not a timer |
| Director's desk | Invoke, evals, fail fast | Planning and scored candidates; selected and non-retriable failures confirmed in status |
| Authorization gate | Wait for event | Locked until the workflow publishes authorization/preparing; closed on denial or cancellation |
| Installation ledger | Durable steps, sleep | Actual module locations and confirmed reconstruction |
| CPU message conveyor | Throttle | Acknowledged burst and each actual released ping |
| Permit revisions | Debounce | Accepted revisions and executed revision; coalescing only when verified |
| Shared workstation | Concurrency, priority | Actual measured work windows sorted by start time; priority only when verified |
| Emergency interlock | Sleep, cancel | Real terminal cancellation evidence, not a pretend press |

The department couriers and the meeting room are schematic characters. Their movement follows actual department and plan events; the highlighted speaker and speech bubbles reuse received fictional agent dialogue.
The one-shot CSS animations are deliberately slower (about one second) than
instant UI changes: papers travel, stamps arrive, and a gate lifts. Animation
is cosmetic and respects reduced-motion settings. No animation or timer produces
a result, claims workflow progress, changes the order of messages, emits events,
spends resources, or alters the underlying workflow. Connection loss is labelled.

Commissioning is disposable, not a real migration. Its exercises can proceed
alongside the main control line and remain visible across the optional
continuation. Later migrations refresh their local dossier instead of claiming
to run a new fan-out or batch. The visual control line uses the current
migration's plot and candidates, then retains its final delivery ledger until
the next plot starts.

## Verification

`tests/website/factory-control.test.tsx` covers gate state, independent report
arrival, actual plan selection, cancellation, cycle isolation, telemetry arriving
out of order, and valid versus incomplete scheduler measurements.
`tests/e2e/factory.spec.ts` checks the diagram against the actual local Inngest
run, including all four scheduler stations, the five bounded relocations, denial,
and the narrow-screen layout.
