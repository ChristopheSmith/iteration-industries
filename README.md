# Iteration Industries

An absurdly elaborate industrial relocation system built for Inngest's
[12 Days of Weird Workflows](https://www.inngest.com/12-days-of-workflows).
Three departments and a director dismantle a factory, transport its equipment,
and reconstruct it on the next numbered plot.

**Project status:** the single-generation factory works locally. The public
deployment configuration and admission safeguards are prepared; a hosted
end-to-end run and security review are still required. Continuous operation,
full agent dialogue, learned behavior and the cinematic exit reveal are planned.

- **For competition reviewers:** see the [twelve-primitives implementation map](docs/inngest-primitives.md) and [verification procedure](docs/testing.md).
- **For developers:** start with the [architecture](docs/architecture.md), then read the [factory engine](docs/factory-engine.md) and [agents](docs/agents.md).
- **For operators:** see the [deployment guide](docs/deployment.md) and [website contract](docs/website.md).

## Quick start (local)

Requirements: Node.js 24 (the working version was 24.24.0), npm, and two terminals.

```sh
npm ci
npm test
npm run typecheck
npm run build
```

Terminal 1 (Next.js):

```sh
INNGEST_DEV=1 npm run dev -- --hostname 127.0.0.1
```

Terminal 2 (Inngest):

```sh
npx inngest-cli@1.59.0 dev --host 127.0.0.1 --no-discovery -u http://127.0.0.1:3000/api/inngest
```

Open [the factory](http://127.0.0.1:3000) and [the Inngest dashboard](http://127.0.0.1:8288).
Wait for the live connection, start a factory, wait for the director's accepted
plan, then authorize. The local collector can wait up to 30 seconds before
it releases the batch. The display follows real positions from the workflow,
not a separately simulated sequence.

## Commands

| Command | Purpose |
|---|---|
| `npm run factory` | Run the standalone factory engine demonstration. |
| `npm test` | Run all automated Vitest tests; no external services needed. |
| `npm run test:watch` | Re-run tests during development. |
| `npm run typecheck` | Verify TypeScript. |
| `npm run build` | Compile the production Next.js application. |
| `npm start` | Serve a previously built Next.js app. Public controls remain off unless configured. |
| `node scripts/smoke-factory.mjs` | Local end-to-end HTTP/Inngest/Realtime test with both dev servers started. |
| `npm audit --omit=dev` | Review runtime dependency advisories before release. |

## Design and development

- [Architecture](docs/architecture.md)
- [Factory engine contracts](docs/factory-engine.md)
- [Agents and evaluation](docs/agents.md)
- [Twelve Inngest primitives](docs/inngest-primitives.md)
- [Website and API](docs/website.md)
- [Testing and learning guide](docs/testing.md)
- [Public hosting and resource budgets](docs/deployment.md)
- [Design decisions and roadmap](docs/design-decisions.md)
- [Contributing](CONTRIBUTING.md)

## Public operation

The public demo, when explicitly configured, uses a signed per-page session
capability and a shared Redis quota store; it does not use anonymous unlimited
workflow execution. No real LLM calls are made in the current version.
The [deployment guide](docs/deployment.md) covers the unresolved Zod/Inngest
security advisory and the release gate. Do not enable the public controls until
the review and hosted acceptance checks are complete.

