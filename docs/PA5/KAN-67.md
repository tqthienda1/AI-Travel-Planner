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

## Pending live deployment evidence

- Public read-only dashboard URL (`/quan-sat` on HTTPS deployment) — pending `KAN-70` deployment.
- Real production alert firing timestamp correlated with Render logs — pending deployment.
- Real production model name and per-plan measured cost (`sampleSavedRunIds`) — pending authorized live Groq run on the deployment.
