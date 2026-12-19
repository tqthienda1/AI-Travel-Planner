# AI Travel Planner

CSC13114 (`2609-AWAD-23KTPM1`) class project — an AI-assisted weekend trip schedule and budget planner for Ho Chi Minh City.

## Current state

The [PA#4 report](PA4.md) covers the tagged release, live evaluation, guardrails and direct Save checks. The `KAN-62` supplement includes the [red-team report](docs/red-team/22127253-22127403.md), [offline evidence index](docs/evidence/pa4/README.md) and [revised self-assessment](SELF_ASSESSMENT_REPORT.md). The application and [held-out command](#pa4-held-out-run) remain at the published `pa4` revision.

The [PA#3 prototype](docs/PA3/PA3.md) connects Next.js to Fastify for email accounts, group invitations, spending caps, candidate selection, schedule review and Save. It uses the product owners' data at `50d277c`. PostgreSQL stores accounts, sessions, memberships, preferences and saved plans. Local ranking is the default. The explicitly enabled [live Groq run](runs/pa3-groq/report.json) passed the 12 published dev requests. The PA#2 contract endpoint and its separate fixtures remain available for regression tests.

See the archived [PA#2 evidence](docs/PA2/PA2.md) and [PA#2 self-assessment](docs/PA2/SELF_ASSESSMENT_REPORT.md).

## Stack

- **Runtime:** Node.js `>= 22.0.0`
- **Package Manager:** pnpm `>= 9.0.0` (workspace monorepo)
- **Language:** TypeScript (strict mode)
- **Backend API:** Fastify + Zod (`apps/api`)
- **Shared Schemas & Types:** Zod + RFC 9457 Problem Details (`packages/shared`)
- **Frontend:** React + Next.js.
- **Storage:** PostgreSQL 17, accessed only from Fastify.
- **Quality Gate:** Biome (lint & format), `tsc --noEmit` (typecheck), Vitest (tests)

## Repository Layout

```text
.
├── apps/
│   ├── api/              # Fastify API server, routes, and tests
│   └── web/              # Next.js discovery and planning screens
├── packages/
│   └── shared/           # Shared Zod schemas, types, and RFC 9457 helpers
├── docs/                 # Project briefs and endpoint contracts
├── biome.json            # Lint & formatting rules
├── tsconfig.base.json    # Shared strict TypeScript config
└── vitest.config.ts      # Workspace test runner config
```

## Getting Started (Fresh Clone)

1. Install prerequisites: **Node.js >= 22** and **pnpm 9.12.0** (the pinned `packageManager` version).
2. Install dependencies:

```bash
pnpm install --frozen-lockfile
```

3. Run all quality checks. The integrated GitHub Actions workflow runs these exact commands. Its test job checks out full history for the secret scanner; required-check and branch-protection settings need separate evidence:

```bash
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test
```

Or run every check in sequence with one wrapper command:

```bash
pnpm check
```

## Standard Check Commands

Every check has one documented local command; use these same commands in CI:

| Check | Command | Tool |
|---|---|---|
| Lint | `pnpm lint` | Biome (`biome lint .`) |
| Format check | `pnpm format:check` | Biome (`biome format .`) |
| Type check | `pnpm typecheck` | TypeScript (`tsc --noEmit` across workspaces) |
| Tests | `pnpm test` | Vitest, Node security tests, then secret scan |
| Auto-format (local fix) | `pnpm format` | Biome (`biome format --write .`) |

## Security checks

`pnpm test` preserves the existing `vitest run`, then runs `pnpm test:security` and `pnpm secrets:check`. Its failure propagates from any stage. The standalone checks need only Git and Node.js 22+, with no database or model key:

```sh
pnpm test:security
pnpm secrets:check
```

Or run them without pnpm/dependencies:

```sh
node --test tests/security/scan-secrets.test.mjs
node scripts/scan-secrets.mjs
```

The scanner exits `0` when configured patterns find nothing, `1` for policy findings and `2` for incomplete inspection. It covers reachable history, the index and working files including ignored local env files, with redacted diagnostics. Read [scope and limitations](docs/security.md). A shallow checkout must be completed before scanning. Never copy real local credentials into a verification clone.

## Local Development

Configure [PostgreSQL and SMTP for the API](docs/accounts.md) before starting `pnpm dev:api` and `pnpm dev:web` in separate terminals. Open <http://localhost:3000/chuyen-di>. Verify the account using the email sent at registration. Home searches on the server in Ho Chi Minh City local time. Only form fields and trip titles are stored in local storage, keyed by account. The API keeps drafts private until Save.

Run the offline agent on the published dev set with a fresh output folder. See [PA3.md](docs/PA3/PA3.md) for the Groq variant and scoring instructions.

```sh
pnpm agent data/atp-data-export data/travel-eval/dev-set/requests.jsonl runs/local
```

### PA#4 held-out run

Use Node.js 22.22.2 and pnpm 9.12.0. Install with `pnpm install --frozen-lockfile` before network isolation. Run from the repository root with an external data directory, a JSONL request file and a fresh writable output directory. The CLI needs no database, web server or local provider profile.

```sh
node --use-env-proxy --env-file=/run/marking.env --import tsx apps/api/src/planner/cli.ts \
  /published /external/requests.jsonl /results --require-model
```

Allow HTTPS to **`api.groq.com:443`** only. Set `HTTPS_PROXY` in the runner environment when using a proxy. The separate private `marking.env` contains `ATP_LIVE_MODEL=1`, `GROQ_MODEL=openai/gpt-oss-20b` and a dedicated `GROQ_API_KEY`. Keep it outside Git and the submission archive. If the runner already injects those variables, omit `--env-file=/run/marking.env`. Use the published places, menu and travel matrix unchanged and supply the matching `weather.json` for the request dates.

The CLI processes requests sequentially. The 90-second clock includes quota waits, retries and all dates for one request. Set the outer timeout to 120 seconds per request plus 300 seconds for the batch. Each completed request writes to `tool-log.jsonl`, `audit.jsonl` and `plans.jsonl`. Keep the audit private. A provider failure stops the batch with a nonzero exit and preserves completed rows. Never score partial output as a successful run.

After a successful exit, use the default cap interpretation.

```sh
node data/travel-eval/eval.mjs --data /published --requests /external/requests.jsonl \
  --plans /results/plans.jsonl --tools /results/tool-log.jsonl --json /results/report.json
```

For a production build, run `pnpm --filter @ai-travel-planner/web build` and `pnpm --filter @ai-travel-planner/web start`.

For the [single-service PA#3 deployment](docs/deployment.md), run `pnpm build` and `pnpm start` from the repository root. This starts both Next.js and Fastify.

Start the API server in watch mode:

```bash
pnpm dev:api
```

Health check endpoint:

```bash
curl http://localhost:3001/health
```

## Attribution

The product credits OpenStreetMap, Wikimedia and Open-Meteo. The [photo credits page](apps/web/app/photo-credits/page.tsx) lists authors, sources and licenses. Place details use local WebP assets. Each of the 58 category illustrations carries an explicit label. The other 92 entries use venue or building photos, including the three existing featured images. Two entries at Vincom share a building photo.

The [photo selection](apps/web/lib/venue-photo-data.ts) identifies the source file for each additional image in [release 50d277c](data/atp-data-export/places.json). The images were resized and converted to WebP. The display frame may crop them. Each image retains its source license, including the same license for CC BY-SA derivatives. No network request is required to display the photos locally.

## Model, cost and zero-spend policy

The selected provider is **Groq API**, using **`openai/gpt-oss-20b` on the Free Plan**. This is an API choice, not a local model. Official references:

- [Available models](https://console.groq.com/docs/models)
- [Structured outputs](https://console.groq.com/docs/structured-outputs)
- [Rate limits](https://console.groq.com/docs/rate-limits)
- [Billing FAQ](https://console.groq.com/docs/billing-faqs)
- [Spend limits](https://console.groq.com/docs/spend-limits)

**Budget: 0 USD/month in paid API charges.** Estimated provider cost per plan is **0 USD only while requests remain eligible under the verified Free Plan**. This estimate excludes hosting and other infrastructure. The [Groq audit](runs/pa3-groq/audit.jsonl) records 17,062 tokens for 12 plans. The recorded run used 11,936 input tokens and 5,126 completion tokens. (11,936 + 5,126) ÷ 12 ≈ 1,422 tokens per plan. Within the verified Groq Free allowance, 1,422 × USD 0 per token = USD 0 per plan for model usage. The Groq console showed Free as the current plan on 15 December 2026 before the batch. Do not upgrade to the Developer Plan, add a payment method or use a paid fallback without a new explicit budget decision. The CLI used Groq for the recorded evaluation. Unit tests use mock responses.

The intended account-side control is to keep the organization on the **Free Plan** and stop when its quota is exhausted. **Recheck the account plan, payment state, key restrictions and quotas before future live runs.** Groq's configurable spend cap is available only on a paid tier; spend tracking updates every 10–15 minutes and may allow overruns, so it is not a hard real-time cap. On the Free Plan, that configurable cap is **not applicable**; we do not claim a $0 provider-enforced spend cap has been configured, and we keep paid billing disabled. A local budget variable or this written policy is not proof of provider enforcement.

As checked on 2026-11-25, the published Free Plan table for this model lists 30 RPM, 1,000 RPD, 8,000 TPM and 200,000 TPD. Limits apply at organization level; the actual account dashboard is authoritative and limits can change. Planning example: 20 plans/day × 3 model requests/plan × 2,000 tokens/request is about 120,000 tokens/day. This is an estimate, not a benchmark or guaranteed capacity; prompt/output/reasoning token accounting and the 8,000 TPM limit still matter. Code may call tools in a fixed sequence, leaving the model to score candidates and propose the day frame, as allowed by the project brief. The fixed two confirmations and backend validator remain. Twelve tool calls do not necessarily mean twelve model calls. Quota errors should stop the AI attempt or leave the user in manual mode, never trigger paid fallback. The CLI spaces requests based on quota headers. It stops on provider failure.

### Owner setup

1. Verify the Groq organization is on the Free Plan, has not been upgraded to paid billing, and can access the selected model within its quotas.
2. Create a dedicated server-side API key and apply available restrictions. Keep it out of chat, Git, screenshots and browser code.
3. Keep the two Groq fields in the private server profile described in [PA3.md](docs/PA3/PA3.md). The web app does not read this file.
4. Record the verification date, organization/plan, model, actual quota limits and redacted plan/billing evidence in the PA#2 evidence handoff. No live model calls are needed for unit tests.

## Environment and security

Every value in `.env.example` is deliberately empty. Keep private values outside the repository.

| Variable | Intended use |
| --- | --- |
| `HOST` | API listen address. Development defaults to `127.0.0.1` and production to `0.0.0.0` |
| `TRUSTED_PROXY_IP` | IP of Next.js as seen by Fastify. See [deployment notes](docs/accounts.md#request-limits) |
| `TRUSTED_EDGE_IP` | Optional immediate reverse proxy IP as seen by the Next.js server |
| `PORT` | API listen port; defaults to `3001` when unset |
| `DATABASE_URL` | Server-only PostgreSQL connection string |
| `APP_ORIGIN` | Trusted website origin for account links, including the local web port |
| `APPS_SCRIPT_URL` | Deployed Google Apps Script HTTPS endpoint for account mail, ending in `/exec` |
| `APPS_SCRIPT_SECRET` | Server-only HMAC key shared with Script Properties. See [mail setup](docs/deployment.md#google-apps-script) |
| `SMTP_HOST` | Outgoing mail server. Development defaults to local Mailpit |
| `SMTP_PORT` | SMTP port, 1025 for Mailpit, 465 for implicit TLS or 587 for STARTTLS |
| `SMTP_FROM` | Sender email address |
| `SMTP_USER` | Server-side SMTP login, if required |
| `SMTP_PASSWORD` | Server-side SMTP credential, if required |
| `GROQ_API_KEY` | Server-only Groq API credential |
| `GROQ_MODEL` | Server-only selected model identifier |
| `ATP_LIVE_MODEL` | Explicit server opt-in for Groq, disabled by default |
| `PLANNER_API_ORIGIN` | Internal Fastify origin used by the Next.js server at runtime |
| `NODE_ENV` | Runtime mode. Production uses secure cookies and tests disable live providers. |

As implementation introduces variables, update this inventory and the empty example in the same change. No sensitive variable may use a `NEXT_PUBLIC_` prefix. Fastify enforces the server-side model and database boundary; the scanner is an additional development check, not a replacement for that boundary.

See [assistant permissions](docs/permissions.md), [secret-handling and verification](docs/security.md), `AGENTS.md` and `AI-LOG.md`. Work on a branch whose name exactly equals its Jira ticket, such as `KAN-9`; preserve review evidence and use PRs rather than direct pushes to `main`.
