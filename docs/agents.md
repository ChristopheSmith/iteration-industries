# Agents and decision making

## Current roles

| Agent | Input | Output | Current behavior |
|---|---|---|---|
| CPU department | Role (event also carries state) | DepartmentReport | Reports ready |
| RAM department | Role | DepartmentReport | Reports ready |
| BUS department | Role | DepartmentReport | Reports ready, warns BUS leaves last |
| Director | Attempt (event also carries dossier, state and feedback) | MigrationPlan | Two independently inspected candidate branches: first intentionally invalid, second valid |

The implementations in [mock.ts](../src/agents/mock.ts) are deterministic mocks.
They do **not** run an LLM, learn, remember previous runs, inspect state to make
their report, or genuinely adapt to feedback yet. The workflow nevertheless
passes state, reports and rejection feedback to the director invocation so
a future provider can use them. In the current
[competition flow](commissioning.md), both initial candidates are invoked in
parallel; only failure of both triggers a final feedback-informed attempt.

The contract types live in [types.ts](../src/agents/types.ts). The director's
route is untrusted data: [validatePlan.ts](../src/agents/validatePlan.ts) checks
the inventory, clones state, runs the real migration rules on the clone and
checks that exactly one advance occurs. A simulation failure becomes feedback.
The real state does not change until authorization.

## Evaluation

[director.ts](../src/inngest/functions/director.ts) uses `step.score()`
with the boolean `valid-migration-plan` value. The default mock path emits
false and true (parallel completion order may vary). The evaluation is deterministic, not an LLM judge.
The [client](../src/inngest/client.ts) installs scoreMiddleware.

Future experiment: compare independent proposals against proposals informed
by previous validation feedback, attribute first-attempt success and attempt
counts to variants. If implementing Inngest experiment APIs, use
[group.experiment and score attribution](https://www.inngest.com/docs/agent-evals/experiments);
a simple score does not itself constitute an A/B experiment.

## Conversation view

The [factory experience guide](factory-experience.md) describes the scripted
department personalities and live radio channel. Dialogue is deterministically
generated from real workflow checkpoints and validation results, not LLM
inference or a persistent transcript. The persona is separate from the provider:
the mock still returns the same report and the same route as before.

## Provider abstraction (planned)

Implement shared department and director provider interfaces first. Preserve
mock providers for deterministic CI. Real providers must return validated
structured data, have timeouts, bounded output and attempt limits, server-side
secret keys, and per-session/global token and spend quotas. Never let a
provider directly mutate state or execute generated code.
