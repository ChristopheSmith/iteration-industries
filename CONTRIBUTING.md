# Developing Iteration Industries

## Process

1. Use a feature branch; preserve a usable default branch.
2. Write a short goal and acceptance criteria before changing a subsystem.
3. Keep the engine deterministic. Add tests before changing constraints.
4. Run `npm test`, `npm run typecheck`, and `npm run build`.
5. If changing an Inngest workflow, also run the local smoke test.
6. Update the corresponding contract, architecture and twelve-primitives map
   when behavior changes.
7. Commit related changes together. A useful format is
   `feat(factory): hand off next generation`, `test(api): reject expired sessions`,
   or `docs: describe durable planning`.

## Boundaries

- `src/factory/`: state and migration rules, independent of frameworks.
- `src/modules/`: availability and resource operations; no network access.
- `src/agents/`: proposals, messages, validation; agents never change state
  directly.
- `src/inngest/`: events, scheduling, retries, evaluations and progress.
- `src/server/`: server-side authorization, quota state and credentials.
- `src/app/`: Next.js UI and HTTP routes.
- `tests/`: deterministic unit and mocked-handler tests.
- `scripts/`: opt-in live checks.

## Policies

- Never commit credentials, downloaded archives, `node_modules/`, `.next/`,
  or generated `tsconfig.tsbuildinfo`. Review `git status` and staged files.
- Never add a large transaction or an unbounded loop inside a durable step.
- Do not rename persistent workflow or step IDs casually while runs are active.
- Public mode defaults to disabled. Never remove authorization to get a deployed
  demo working. Use an isolated deployment/Redis database for testing.
- Document limitations honestly, including mocked agents and untested cloud behavior.
- Review dependency advisories; do not use a forced major upgrade blindly.
