# KAN-67 · Production observability dashboard, SLOs and alert engine

Local implementation and verification on 24 December 2026, based on `KAN-64` (`05f215b`).

## Architecture ($0 self-hosted)

No paid observability service or fallback is enabled. Fastify stores sanitized `KAN-64` telemetry records and fired alerts in PostgreSQL 17 (`planner_telemetry` and `planner_alerts`, with an in-memory fallback for local tests without a database) and exposes read-only endpoints behind a timing-safe Bearer credential (`OBSERVABILITY_TOKEN`). Next.js exposes a read-only dashboard at `/quan-sat` proxied via `GET`-only `/api/observability/*`, without bundling or reading `OBSERVABILITY_TOKEN`.

| Endpoint | Method | Auth | Purpose |
| --- | --- | --- | --- |
| `/observability/summary?window=1h\|24h\|7d\|all` | `GET` | Bearer or `?token=` | 8 production metrics, 3 SLOs, and recent alerts |
| `/observability/alerts?limit=50` | `GET` | Bearer or `?token=` | Fired alerts newest first |
| `/observability/runs/:runId` | `GET` | Bearer or `?token=` | Chronological single-ID trace and correlated alerts |

Fail-closed behavior:
- Unset `OBSERVABILITY_TOKEN` → HTTP `503 OBSERVABILITY_UNCONFIGURED`.
- Missing credential → HTTP `401 UNAUTHORIZED`.
- Mismatched credential → HTTP `403 FORBIDDEN`.
- Non-`GET` methods → HTTP `405` on Next.js proxy and `404`/`405` on Fastify.
- All responses send `Cache-Control: private, no-store`.

## Metrics and SLOs

The summary computes all eight required metrics from run-ID telemetry:
1. `plansPerHour` (plus `savedPlans`, `startedRuns`)
2. `latencyMs` (`p50`, `p90` via nearest-rank over saved runs, falling back to latest run stage)
3. `toolStructure` (`total`, `valid`, `invalid`, `validRate`)
4. `repairs` (`totalRounds`, `runsWithRepairs`, `recovered`, `exhausted`)
5. `blockedViolations` (counts keyed by validator rule code)
6. `limitStops` (`tools`, `time`, `repairs` counted once per affected run)
7. `model` (`names`, `calls`, `errors`, `timeouts`, `invalidRankings`, `promptTokens`, `completionTokens`)
8. `cost` (`totalUsd`, `avgPerSavedPlanUsd`, `ceilingUsd`, `ceilingStatus`, `sampleSavedRunIds`)

Measurable SLOs:
- **Plan latency (p90)**: `<= 30000 ms`
- **Tool schema validity**: `>= 99%`
- **Exhausted repair rate**: `< 5%`

## Alert rules and correlation

Alerts fire automatically during `ObservabilityStore.ingest(...)`, persist to `planner_alerts`, emit structured `planner.alert` logs carrying matching `alertId`, `runId`, and `firedAt`, and optionally POST to `ALERT_WEBHOOK_URL` (3 s timeout, non-blocking):

- `exhausted_repairs` (`critical`): run exhausted both repair rounds (`KAN-72` follow-up)
- `limit_stopped` (`warning`): run hit `TIME` (90 s) or `TOOLS` (12 calls) safety limit
- `model_failure` (`warning`): model timeout, unhandled error, or HTTP 400 `bad-request`
- `tool_schema_invalid` (`critical`): any tool call failed schema validation
- `cost_ceiling_exceeded` (`critical`): run cost exceeded `OBSERVABILITY_COST_CEILING_USD`

## Local verification

- Red tests committed first in `apps/api/tests/observability-dashboard.test.ts` (2/2 failed before implementation: `404` instead of `503`/`401`).
- After implementation, verified:
  - `503` when `OBSERVABILITY_TOKEN` is unset, `401` without header, `403` on wrong key, non-`GET` rejected.
  - All 8 metrics and 3 SLO statuses computed cleanly across manual, recovered-repair agent, blocked `HOURS`, exhausted `REPAIRS`, and `TIME`-limit runs.
  - Synthetic `exhausted_repairs` failure fired an alert persisted in `/observability/alerts` with exact matching `alertId`, `runId`, and `firedAt` on the logged `planner.alert` event.
  - `/observability/runs/:runId` returned the correlated single-ID trace and alerts (`400` on invalid UUID, `404` on unknown UUID).
  - Zero secrets, tokens, cookies, invite codes, place IDs, PII, or prompts appeared in any response payload.

## Live production verification (24 December 2026 ICT)

Verified against Render deploy `dep-dcmiodoae00c73dhkbcg` running commit [`f2f20d6`](https://github.com/tqthienda1/AI-Travel-Planner/commit/f2f20d6883c44995ac8aba318c56ecb0a95cc998) at `https://ai-travel-planner-pa3-hcmus.onrender.com/quan-sat` (read-only access key stored privately in gitignored `ACCESS.md`, never committed).

### Read-only access checks

- `GET /api/observability/summary` without credentials → HTTP `401`
- `GET /api/observability/summary` with wrong Bearer value → HTTP `403`
- `GET /api/observability/summary?window=24h` with configured `OBSERVABILITY_TOKEN` → HTTP `200`

### Live runs and measured model cost

| Flow | Run ID | Result | Cost & Tokens |
| --- | --- | --- | --- |
| Live Agent (2-member group, `2027-01-25`) | `1c302ade-ba2f-49b4-b5c4-04f2b0d27c8c` | `live: true`, 3 stops, saved `330,000 VND` (`165,000` each), `elapsedMs: 1478` | `openai/gpt-oss-20b`, HTTP `200`, `855 ms`, `1,055` prompt + `282` completion = `1,337` tokens, **`$0.00` (`groq-free`)** |
| Live Manual (2-member group, `2027-01-25`) | `8ca9d95a-d578-4ba3-a1b2-867c6525be1d` | 3 stops, saved `360,000 VND` (`180,000` each), zero model calls | `$0.00` |
| Live 90 s limit alert drill | `d422b45d-658f-4990-b6d5-2dc60763c79f` | `confirm` after 92 s returned `warning: "TIME"`, firing alert `limit_stopped` | — |

### Live SLO status (`window=24h`, snapshot `2026-12-24T14:32:40.765Z`)

- **Plan latency (p90)**: target `<= 30000 ms`, observed **`1478 ms`** (`pass`, `p50: 385 ms`, `3` saved plans, `4` started runs)
- **Tool schema validity**: target `>= 99%`, observed **`100%`** (`10/10`, `pass`)
- **Exhausted repair rate**: target `< 5%`, observed **`0.00%`** (`pass`)
- **Cost ceiling**: `$0.00 / $0.00` (`OBSERVABILITY_COST_CEILING_USD=0`, status `ok`)

### Fired alert correlated with Render logs

- **Alert record (`GET /api/observability/alerts`)**:
  - `id`: `f6a21f75-5990-4fcf-a79a-5bfdd222b8f6`
  - `runId`: `d422b45d-658f-4990-b6d5-2dc60763c79f`
  - `rule`: `limit_stopped` (`warning`)
  - `firedAt`: `2026-12-24T14:32:38.653Z` (`21:32:38.653 ICT`)
  - `threshold`: `<= 12 tool calls and <= 90 s` → `observed`: `limitHit=TIME`
- **Matching Render log entry** (`id: 8ff24043-ceaf-4ca6-bc51-921869bf5353`):
  - `timestamp`: `2026-12-24T14:32:38.659834582Z`
  - `event`: `planner.alert`, `level`: `40`, `service`: `ai-travel-planner-api`, `alertId`: `f6a21f75-5990-4fcf-a79a-5bfdd222b8f6`, `runId`: `d422b45d-658f-4990-b6d5-2dc60763c79f`, `firedAt`: `2026-12-24T14:32:38.653Z`

*(This alert was intentionally triggered by waiting 92 s on a test draft to verify the live 90-second safety clock and alert pipeline end to end.)*
