# KAN-64 · Structured run-ID observability traces

Local implementation and verification on 24 December 2026, based on `origin/main` at `65c80d4`.

## Event contract and compatibility

All planner log lines for a single trip lifecycle share the server-generated UUID returned in `x-planner-run-id` (also stored on saved plans via `KAN-71`). Client-supplied `x-planner-run-id` headers are ignored by both the Next.js proxy and Fastify.

To preserve strict compatibility with `KAN-73`'s measurement parser (`scripts/pa5/study.mjs`), the existing `planner.trace` and `planner.ranking` event schemas were kept **unchanged** (no added keys). Detailed observability is emitted as four companion structured events, each carrying `level`, `time`, `service: "ai-travel-planner-api"`, and `runId`:

| Event | Key fields | Purpose |
| --- | --- | --- |
| `planner.tool` | `seq`, `tool`, `atMs`, `durationMs`, `schemaValid`, `errors`, `mode`, `stage` | Per-tool invocation trace with schema-validity flag |
| `planner.model` | `attempt`, `model`, `relaxed`, `status`, `failure`, `durationMs`, `promptTokens`, `completionTokens`, `totalTokens`, `costUsd`, `pricingSource`, `tokenLimit`, `remainingTokens` | Per-call model latency, outcome, token usage and cost |
| `planner.repair` | `round`, `atMs`, `durationMs`, `outcome` (`retry` \| `recovered` \| `exhausted` \| `stopped`), `mode`, `stage` | Distinguishes recovered repairs from exhausted `REPAIRS` limits (KAN-72 follow-up) |
| `planner.run_event` | `mode`, `stage`, `status`, `outcome`, `openedAtMs`, `elapsedMs`, `durationMs`, `edits`, `toolCalls`, `toolValidCount`, `toolInvalidCount`, `repairs`, `repairExhausted`, `limitHit`, `model`, `modelCalls`, `modelErrors`, `modelTimeouts`, `promptTokens`, `completionTokens`, `costUsd`, `validation`, `errors` | Stage/lifecycle summary from opening through blocked edits and final Save |

`plannerRoutes` also accepts an optional `observability?: ObservabilitySink` callback so `KAN-67` can persist telemetry records and evaluate alerts without scraping stdout logs.

## Privacy and safety boundaries

- No secrets, database credentials, session cookies, invite tokens, member IDs, draft keys, names, email addresses, raw prompts, raw model output, or provider diagnostics are emitted in any trace event.
- Only approved places and interests reach the model; `planner.tool` logs tool names, timings, schema validity, and allowlisted violation codes only.
- Existing `GroqCall` callback payloads and `planner.trace` / `planner.ranking` fields remain unchanged.

## Local verification

- Red tests committed first in `apps/api/tests/observability-trace.test.ts` (4/4 failed before implementation).
- Verified with mocked Groq responses (no live model calls):
  - Two-member group agent run through `propose` (with 1 recovered HTTP 400 `json_validate_failed` repair), `confirm`, blocked Save (`422`), and valid Save (`200`), confirming single `runId` correlation, exact `KAN-73` key compatibility, and absence of PII/secrets.
  - Manual run through `manual`, `confirm`, blocked Save (`422`), `review`, and valid Save (`200`), confirming `mode: "manual"`, edit counts, zero `planner.model` / `planner.ranking` events, and `$0` cost.
  - Exhausted repair run (`REPAIRS`) vs recovered repair run, confirming `outcome: "exhausted"` and `repairExhausted: true`.
  - Invalid tool argument test on `WebRun.tool`, confirming `schemaValid: false`.
