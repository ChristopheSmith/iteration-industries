# Website and API contracts

## Next.js boundaries

- [page.tsx](../src/app/page.tsx) creates a UUID per page; in production it
  checks configuration and passes a short-lived signed capability to the client.
  It is dynamically rendered; the signing secret never goes to the browser.
- [FactoryConsole.tsx](../src/app/FactoryConsole.tsx) renders status, report
  history, routes, controls and CSS motion. It shows numbered plots using the
  engine's index. It derives locations from snapshots rather than advancing
  state itself.
- [factory.module.css](../src/app/factory.module.css) styles and animates the
  machinery and respects reduced motion.
- [factory-progress.ts](../src/inngest/factory-progress.ts) defines the
  typed status and activity topics on separate session-specific channels. See the
  [factory experience guide](factory-experience.md).

## Endpoints

Public controls require a bearer capability matching sessionId and a shared
quota reservation. Local development is deliberately exempt and must never be
exposed publicly. JSON control requests are capped at 1 KiB.

| Route | Method | Data | Success |
|---|---|---|---|
| /api/factory/token | GET | sessionId query; optional stream=status or stream=activity; production Authorization header | Realtime token for one session and one channel |
| /api/factory/start | POST | sessionId | 202 event accepted |
| /api/factory/approve | POST | sessionId, approved boolean | 202 event accepted |
| /api/factory/stop | POST | sessionId | 202 event accepted |
| /api/inngest | GET/POST/PUT | Inngest SDK protocol | Managed by serve handler |

The Inngest event and signing keys stay on the server. A signed session
capability is not either of those keys; it authorizes one session's public
controls for fifteen minutes. It is a bearer credential and must not be
logged or shared. Never put secrets in NEXT_PUBLIC variables.
Realtime token requests are authorized server-side.

## Result and error semantics

- 202 means the event was accepted, **not** that the workflow completed.
- 400 invalid input; 413 oversized body; 415 unsupported content type.
- 401 missing/expired/wrong-session capability; 403 public mode disabled.
- 409 session not admitted/started or duplicate start.
- 429 quota or start-per-minute cap reached.
- 503 invalid configuration or quota-store outage; no event is sent.
- 502 event/token delivery failure; reservation is not refunded, because it
  is ambiguous whether the upstream accepted the operation.

Production reservations are consumed before sending. This favors cost
containment over availability. If a start response fails after reserving,
reload to obtain a new session (which consumes an additional admission).

## Realtime

The migration publishes reports-ready, plan-rejected, waiting-approval,
preparing, transferred, complete, stopped or failed phases with actual state.
The browser subscribes to status and activity before Start. Status connection
is required; a failed radio connection can degrade to the original status-only
experience. Radio lifecycle messages never govern migration completion.
Messages contain snapshots from the workflow, not a writable engine.

Limitations: early upstream failures may not reach the UI; refresh starts a
new session; realtime is live-only; production reconnect is disabled to
avoid repeated token requests when quotas or service availability fail.
If an approval arrives before the durable wait is registered, use the
same decision again (there is a bounded approval count). Cancellation only
applies after migration begins; already moved modules are not rolled back.

Future: persist state and transcript, use generation-specific identifiers
and support pause/resume. The current deployment quota store is not a factory
checkpoint store.
