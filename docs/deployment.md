# Public deployment: Vercel + Inngest Cloud

**Status:** hosting preparation, not a deployed or security-certified app.
All 92 automated tests and the Next.js build passed locally. The production
admission tests mock Redis; real Redis and cloud scheduler acceptance remain
necessary. There is an unresolved runtime dependency advisory below.
Do not make the interactive demo publicly accessible until the release gate
is reviewed and passed.

## 1. Install this update and establish a baseline

This guide accompanies the deployment-prep ZIP (incremental files only).
Commit or stash your current work, place the ZIP in your repository root
with Finder, then inspect and extract there:

```sh
git status --short
unzip -l iteration-industries-hosting-prep.zip
unzip -o iteration-industries-hosting-prep.zip
npm test
npm run typecheck
npm run build
npm audit --omit=dev
```

Expected: 92 tests across nine files; type checking and build pass.
No dependencies or lockfile changes are needed for the admission layer.
The new production mode is deliberately off by default.

Check your existing .gitignore; append missing entries without overwriting
other rules:

```gitignore
node_modules/
.next/
tsconfig.tsbuildinfo
.env*
!.env.production.example
*.zip
```

Review Git history and staged files for real secrets before making the
repository public. Rotate any previously exposed key. Do not commit the ZIP.

## 2. What changed to permit public hosting?

Previously, the HTTP controls always rejected production requests. Removing
that check alone would expose an unlimited workflow-start endpoint.

The [public-demo module](../src/server/public-demo.ts) now issues an expiring
HMAC capability per rendered page and checks it before authorizing actions.
A shared Redis EVAL script atomically reserves quota across serverless
instances. The HTTP routes call this guard before sending events or creating
Realtime tokens. The [control route](../src/app/api/factory/control.ts) also
bounds incoming JSON to 1 KiB. The browser gets only a session capability
and the scoped subscription token, not signing/event/Redis keys.

The public mode still runs **one generation per session**, with mock agents.
It does not implement persistent cross-session factory state or an endless
loop. See the [bounded iterator continuation](iterator.md).

### Default application resource limits

| Setting | Default | What it protects |
|---|---:|---|
| Session lifetime | 15 min | Capability validity, not guaranteed run cancellation |
| FACTORY_MAX_ADMISSIONS | 150 | Total first-time page subscriptions in this database namespace |
| FACTORY_MAX_STARTS | 50 | Total start reservations in this database namespace |
| FACTORY_STARTS_PER_MINUTE | 2 | Fixed-minute start admission (can burst around minute boundary) |
| Start per session | 1 | Duplicate starts, including concurrent requests |
| Token requests per session | 8 | Realtime token issuance |
| Authorization requests per session | 6 | Repeat approval/denial events |
| Stop requests per session | 2 | Repeated cancellation events |
| Director plan attempts | 3 | Bounded planning |
| Authorization wait | 2 min | Bounded waiting |
| Migrations per session | 1 by default; 5 with explicit continuation | Server-enforced cap; no unbounded loop or LLM spend |

The total counters have no expiry and survive deployments if the same Redis
database and key namespace survive. A fresh database/reset/namespace change
sets a new budget; do not reset counters automatically. A page that obtains a
token but never starts uses one admission, not a start. Reservations are
never refunded on uncertain upstream delivery. Exceeding the minute limit
can be retried later; a consumed start cannot be reused.

The [commissioning extension](commissioning.md) adds eleven bounded runs per
admitted start. Review your start budget accordingly.

These quotas constrain application-triggered Inngest work, not all Vercel,
Redis or bandwidth usage. Anonymous visitors can deliberately consume the
available admissions, and requests that are denied still cost some compute.
Configure hosting-provider traffic protection and budget alerts/limits.
A global cap is not a proof of a maximum number of simultaneous active runs.
If public traffic grows, add a persistent active-session lease and a real
authentication/anti-abuse mechanism. Do not promise a zero-cost deployment.

## 3. Security review gate (important)

The supplied lockfile still reports two high runtime findings under one
root advisory: Inngest 4.28.1 depends on zod 3.25.76; npm reports
[GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5),
a memory exhaustion issue, affecting versions below 4.6.6. As checked
December 23, the latest Inngest release still declares zod ^3.25.0.
The audit suggests a breaking SDK downgrade, not a safe direct fix.
No exploit against this application was demonstrated, but do not dismiss
the runtime finding or assume authentication removes it.

Before public launch:

- Re-run `npm audit --omit=dev` and `npm ls zod` against the actual lockfile.
- Check for a vendor-supported updated SDK/dependency and review the advisory's
  applicability; if remedied, run all regression and live tests again.
- If it remains unresolved, keep interactive controls disabled and validate
  in a protected staging deployment. A deliberate documented risk acceptance
  after security review is an operator decision, not implied by compilation.
- Do not run `npm audit fix --force` or override Zod across a major version
  just to suppress the warning.
- Ensure Inngest's signed /api/inngest connection is configured. The 1 KiB
  website-control limit does not apply to that separate SDK endpoint.
  Configure appropriate provider request limits/traffic protection.

## 4. Prepare accounts and repository

Use [Vercel](https://vercel.com), [Inngest Cloud](https://app.inngest.com),
and an [Upstash Redis](https://console.upstash.com) database (REST access).
Confirm each provider's current terms, allowances and spend limits before
choosing a plan. Use separate production and staging databases/keys; don't
share quota counters with unrelated applications.

Push your verified branch to GitHub. On GitHub create/merge an appropriate
pull request to the production branch when ready. Ensure the repo has no
credentials or private research data before switching visibility to public.
The competition requires public source and an interactive public URL.

## 5. Vercel project

1. Sign in to Vercel and choose Add New → Project.
2. Import your GitHub repository; grant access only to the repository needed.
3. Confirm the production branch and root directory (repo root by default).
4. Use the detected Next.js preset, default install/build commands, and a
   Node runtime compatible with the tested Node 24 version.
5. First deploy with FACTORY_PUBLIC_DEMO=false. A closed commissioning
   message at / is intentional. Use protected staging while the security
   review is open, rather than public exposure of an unreviewed app.
6. Link the Inngest integration to this Vercel project (next section).
7. Configure the additional environment variables, redeploy, and test in a
   protected preview using isolated Redis and Inngest credentials.

See [Vercel GitHub integration](https://vercel.com/docs/git/vercel-for-github)
and [Inngest's Vercel deployment guide](https://www.inngest.com/docs/durable-execution/deploying-functions/platforms/vercel).

## 6. Inngest Cloud integration

Inngest schedules work and calls your deployed Next.js endpoint over HTTPS.
It is not necessary to run the local Inngest Dev Server on Vercel.

1. Create/sign into your Inngest account and select the correct environment.
2. Install the official Vercel integration from Inngest and select the project.
   It configures the event/signing keys and synchronizes deployments.
3. Verify the integration's selected environment and configured keys. If
   syncing manually, configure the corresponding environment's event/signing
   keys and register the actual HTTPS URL
   `https://YOUR-PROJECT.vercel.app/api/inngest` in Apps/Sync.
4. Confirm the registered app ID is `iteration-industries` and eleven
   functions appear: start-factory, department-agent, collect-reports,
   director-agent, migrate-factory, commissioning, commissioning-debounce,
   commissioning-throttle, commissioning-queue, commissioning-safety and
   commissioning-safety-outcome. Keep existing keys unchanged.
5. If a deployment is protected, Inngest must have an approved protection
   bypass (availability depends on plan) or a reachable appropriately signed
   endpoint. Do not turn off protection on an unreviewed release to fix sync.
6. The app declares maxDuration=60 seconds and checkpointing maxRuntime=40s.
   That leaves time to checkpoint before host timeout; confirm your plan
   supports the duration. Durable sleeps/waits don't require a continuous
   serverless request.

Official refs: [keys](https://www.inngest.com/docs/platform-and-operations/keys-and-access),
[deployment](https://www.inngest.com/docs/durable-execution/deploying-functions/platforms/vercel),
[limits](https://www.inngest.com/docs/durable-execution/limits).

## 7. Redis and environment variables

Create a Redis database in Upstash and copy the database's **REST** URL and
read-write REST token (not a TCP connection string or read-only token).
Use them as Vercel secrets. The code calls REST with an atomic EVAL command;
no npm library is required. [Upstash REST protocol](https://upstash.com/docs/redis/features/restapi).

Generate a random session-signing secret on your Mac:

```sh
openssl rand -hex 32
```

Do not paste that result into source control, chat, or the README.

In Vercel Project → Settings → Environment Variables, set the following.
Use the downloaded ZIP's .env.production.example as a reference, not a
real secret file. Environment variable changes require a new deployment.

| Variable | Value |
|---|---|
| FACTORY_PUBLIC_DEMO | false by default; true for authorized staged verification; public only after release gate |
| INNGEST_EVENT_KEY | Inngest integration / correct environment's event key |
| INNGEST_SIGNING_KEY | Inngest integration / correct environment's signing key |
| FACTORY_SESSION_SECRET | Random 32-byte secret generated above |
| UPSTASH_REDIS_REST_URL | HTTPS REST URL from your database |
| UPSTASH_REDIS_REST_TOKEN | Read-write REST token |
| FACTORY_MAX_ADMISSIONS | 150 (reduce for staging) |
| FACTORY_MAX_STARTS | 50 (reduce for staging) |
| FACTORY_STARTS_PER_MINUTE | 2 |

Do **not** set INNGEST_DEV in the deployed environment; leave it unset.
Never prefix these secrets with NEXT_PUBLIC_. Never commit .env files.
Public mode refuses incomplete config, development mode, invalid quotas
or an unavailable Redis service. It sends no event if quota reservation fails.

## 8. Acceptance in an isolated protected preview

Use a staging database and correct staging keys. Start with small limits,
e.g. admissions=4, starts=2, starts/minute=2. Do not reuse the production
database for the quota-exhaustion test.

- Load the page, confirm LIVE CONNECTION and check browser console.
- Start and authorize once; watch RAM, CPU, BUS transfer and index reach 1.
- Inspect actual Inngest trace; verify reports, director retry, scores,
  wait and sleeps. Test denial, timeout and stop as appropriate.
- Open separate browser sessions and verify distinct status channels.
  No other session ID may be authorized by a capability.
- Request a production-style control endpoint without Authorization;
  expect 401 when enabled, 403 when disabled. No event should appear.
- For the same valid admitted session, send two concurrent start requests
  from a controlled test client; verify only one event is sent. Check Redis's
  starts counter and verify the second reservation is rejected.
- Verify an oversized JSON body is 413. Verify expired capabilities fail.
- Exhaust the isolated starts quota and verify the next start is 429 with
  no additional workflow. Inspect both counters and verify they persist
  across redeploys. Repeat with an isolated admissions quota.
- Temporarily test broken Redis credentials in staging; verify 503 and no
  Inngest enqueue. Restore credentials and redeploy.
- Verify that requests to Inngest's production endpoint are accepted only
  according to the SDK signing protocol; ensure no dev-mode behavior.
- Test from an incognito browser once the reviewed public release is enabled.
  The page must be visitable without Vercel login for judging.

The earlier local smoke helper uses local-dev endpoints and will not
authenticate to public mode. Use the browser for hosted acceptance.

## 9. Stop operation / rollback

- Set FACTORY_PUBLIC_DEMO=false and redeploy to close admissions and controls.
  This does not cancel an already-started Inngest run.
- Cancel outstanding runs in the Inngest dashboard if necessary. A normal
  session is bounded by the two-minute authorization wait and finite workflow.
- If credentials leak, disable operation and rotate affected keys.
- Monitor usage in Vercel, Inngest and Upstash; budgets/caps and limits depend
  on plan. A public URL may get unwanted traffic.
- Roll back to the last reviewed deployment when a change fails.

## 10. Submission checklist

- [ ] Reviewed runtime advisory or supported dependency remediation; regression passed.
- [ ] Public repo, reviewed for secrets and private data.
- [ ] Linked Inngest app and all functions visible in cloud.
- [ ] Actual public migration demonstrated and result observed.
- [ ] No login required for visitor access, subject to intentional demo quotas.
- [ ] README links directly to all twelve primitives and clearly describes mock agents.
- [ ] Include public website and repository URLs in the competition submission.
- [ ] Monitor quotas and leave sufficient remaining admissions for reviewers.
