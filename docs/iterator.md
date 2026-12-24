# The iterator — competition finale

The first relocation is unchanged in authority: the real department fan-out
and batched dossier, the disposable commissioning exercises, two independent
director invocations, a validated plan, and one human authorization.

After the first reconstruction, the camera pulls back to a schematic array of
96 sites. After each reconstruction only the current, server-confirmed index
is occupied. During later transfers the array shows actual module locations
across the original and receiving sites. Empty slots are illustrative, not
additional live factories. Each vacated site is decommissioned. The visitor sees the purpose of the operation: i++.

## Continuation

A visitor can now explicitly authorize "Run 4 more migrations" at the first
checkpoint. The existing authenticated approve endpoint accepts
`{sessionId, approved: true, intent: "continue"}` and emits a separate
`factory/continue` event. The migration waits for that event for two minutes,
then ends if none arrives. Closing the page without authorizing continuation
will not begin extra migrations.

Continuation is implemented inside the same durable migration function, over
the exact reconstructed state. The server enforces a maximum of five total
relocations. Counts and initial state cannot be supplied by the browser.
Each relocation has its own uniquely indexed durable steps. The factory
can be stopped using its existing session-scoped stop event; cancellation
does not undo modules that have already moved.

Every extra cycle refreshes the scripted dossier in a durable step, invokes
two competing candidate plans, validates/scored them independently, rechecks
the winner, and physically moves each module exactly once before incrementing
the index. Original module data is carried over; the inventory is never
reinitialized. The two valid routes alternate (RAM/CPU/BUS and CPU/RAM/BUS);
the invalid candidates vary in ordering, and the faction winning the argument
alternates. Since BUS must remain until both other modules are moved, these
are the only two valid physical orders for the current three-module design.

Later cycles do not repeat the expensive commissioning probes or fan-out
three more department runs: they reuse the original observed evidence and
refresh the mock reports locally. The twelve-primitive inspector still
reflects actual observations from the session, not simulated future work.

## Cost and hosting

Normal sessions still perform one migration. A session that explicitly opts
in can perform four additional real relocations (normally eight additional
director invocations, or at most twelve in the fallback case, and bounded
durable steps). The per-minute and lifetime start limits, capability
verification, stop control, and existing six-approval-request limit are
unchanged. Only the initial continuation decision is accepted; no recursive
starts are emitted. No new dependencies, credentials, or functions. One
extra approved continuation request uses the existing approval quota.

The demo remains scripted, not a live LLM application. Inngest's cloud
timing can differ from local tests; resynchronize the production app after
deployment. Inspect the actual run and the array progression before submission.
