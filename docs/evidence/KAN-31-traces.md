# KAN-31 · Web planner traces

## Follow one run

1. In an authorized owner session, request suggestions. In the network panel, read the `x-planner-run-id` response header on `POST /planner/propose`. The [Next.js proxy](../../apps/web/pages/api/planner/%5Baction%5D.ts) forwards a server-generated UUID. The header grants no access to a draft.
2. In the API logs, search for that UUID. On Render use **Monitor → Logs**, select the request time range and search for the UUID. A `planner.ranking` entry gives the ranking source, provider HTTP status and attempt count. A `planner.trace` entry describes each completed request for that run.
3. Select places, confirm, review and Save. In each trace inspect `status`, `outcome`, `warning`, `validation` and `errors`. A review can return HTTP 200 with failed validation. A rejected direct Save returns 422. A duplicate Save that reuses stored data is marked `replayed`.

The [trace recorder](../../apps/api/src/planner/trace.ts) keeps the run ID distinct from the draft identifier. Tool steps have a sequence number, name, start offset and duration in milliseconds. Each repair step has a round number and start offset. Steps cover only the current request. Tool and repair counts are cumulative. The stage duration starts after ownership checks. Elapsed time starts at proposal and includes user time. The 90-second scheduling deadline is enforced by the agent, not by the trace clock.

Validation is `null` when no validation result was obtained. Review and Save apply the backend validator separately from the bounded agent tool calls. Only server-defined codes are logged. Prompts, arguments, model responses, itinerary data, credentials, invitations, member identifiers and group identifiers are excluded. Requests refused before draft ownership is established cannot read or attach to the owner's trace. The [route](../../apps/api/src/planner/routes.ts) does not share logs with group members.

## Local verification on 15 December 2026

```sh
pnpm exec vitest run apps/api/tests/trace.test.ts apps/api/tests/kan31.test.ts apps/web/tests/planner-trace.test.ts apps/api/tests/repair.test.ts
```

All 27 tests passed, including an expired selection, rejected guest access, invalid model output, duplicate Save and a forged client header. The [trace regression](../../apps/api/tests/trace.test.ts) reproduces the repair below with offline ranking. The [proxy test](../../apps/web/tests/planner-trace.test.ts) uses in-memory streams.

A separate local Fastify injection run enabled the production logger with fake sessions and offline ranking. The trip started at `p001` on 18 December 2035, 08:00–09:30, with a VND 300,000 budget and a history preference. The owner pinned `p001` and `p004` and removed `p005`. The ranking entry and all eight traces shared one run ID. The table omits this ID and the request identifiers.

| Stage | HTTP | Outcome | Validation and tool activity |
| --- | ---: | --- | --- |
| Propose | 200 | ok | Profile, weather and place search (calls 1–3). |
| Early Save | 409 | blocked | `CONFIRM`, no validation. |
| Confirm | 200 | ok | Call 7 reported `PIN`. Repair 1 shortened the visit. Call 10 passed. |
| Review arrival at 01:00 | 200 | blocked | `HOURS`, `TRAVEL`. |
| Save that edit | 422 | blocked | `HOURS`, `TRAVEL`. |
| Review restored times | 200 | ok | Passed. |
| Save | 200 | saved | Passed. |
| Repeat Save | 200 | replayed | Returned the stored plan. |

This local run demonstrates a repair. The earlier [public Groq results](../../PA3.md#web-evidence-kan-31) had zero repairs and predate these trace fields.
