# Agents and decision making

## Current roles

| Agent | Input | Output | Current behavior |
|---|---|---|---|
| CPU department | Role (event also carries state) | DepartmentReport | Reports ready |
| RAM department | Role | DepartmentReport | Reports ready |
| BUS department | Role | DepartmentReport | Reports ready, warns BUS leaves last |
| Director | Attempt (event also carries dossier, state and feedback) | MigrationPlan | First route intentionally invalid, second valid |

The implementations in [mock.ts](../src/agents/mock.ts) are deterministic mocks.
They do **not** run an LLM, learn, remember previous runs, inspect state to make
their report, or genuinely adapt to feedback yet. The workflow nevertheless
passes state, reports and rejection feedback to the director invocation so
a future provider can use them.

The contract types live in [types.ts](../src/agents/types.ts). The director's
route is untrusted data: [validatePlan.ts](../src/agents/validatePlan.ts) checks
the inventory, clones state, runs the real migration rules on the clone and
checks that exactly one advance occurs. A simulation failure becomes feedback.
The real state does not change until authorization.

## Evaluation

[migration.ts](../src/inngest/functions/migration.ts) uses `step.score()`
with the boolean `valid-migration-plan` value. The default mock path emits
false then true. The evaluation is deterministic, not an LLM judge.
The [client](../src/inngest/client.ts) installs scoreMiddleware.

Future experiment: compare independent proposals against proposals informed
by previous validation feedback, attribute first-attempt success and attempt
counts to variants. If implementing Inngest experiment APIs, use
[group.experiment and score attribution](https://www.inngest.com/docs/agent-evals/experiments);
a simple score does not itself constitute an A/B experiment.

## Conversation view (planned)

Project actual departmental messages, director route/reasoning, validator
rejections, user decisions and resulting state as a timeline. Current
Realtime snapshots already include these actual report and plan objects;
present them as communications rather than inventing a separate transcript.

A future AgentMessage can contain: sessionId, generation, stable message ID,
sender, recipient, kind, message, and optional timestamp. Only publish what
was actually exchanged or a clearly labelled presentation of a deterministic
mock output. Do not pretend mocked text is a real LLM conversation.

## Provider abstraction (planned)

Implement shared department and director provider interfaces first. Preserve
mock providers for deterministic CI. Real providers must return validated
structured data, have timeouts, bounded output and attempt limits, server-side
secret keys, and per-session/global token and spend quotas. Never let a
provider directly mutate state or execute generated code.
