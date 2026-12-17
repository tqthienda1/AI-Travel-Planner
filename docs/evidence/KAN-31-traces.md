# KAN-31 · Web planner traces

## Follow one run

1. In an authorized owner session, request suggestions. In the network panel, read the `x-planner-run-id` response header on `POST /planner/propose`. The [Next.js proxy](../../apps/web/pages/api/planner/%5Baction%5D.ts) forwards a server-generated UUID. The header grants no access to a draft.
2. In the API logs, search for that UUID. On Render use **Monitor → Logs**, select the request time range and search for the UUID. A `planner.ranking` entry gives the ranking source, provider HTTP status and attempt count. A `planner.trace` entry describes each completed request for that run.
3. Select places, confirm, review and Save. In each trace inspect `status`, `outcome`, `warning`, `validation` and `errors`. A review can return HTTP 200 with failed validation. A rejected direct Save returns 422. A duplicate Save that reuses stored data is marked `replayed`.

The [trace recorder](../../apps/api/src/planner/trace.ts) keeps the run ID distinct from the draft identifier. Tool steps have a sequence number, name, start offset and duration in milliseconds. Each repair step has a round number and start offset. Steps cover only the current request. Tool and repair counts are cumulative. The stage duration starts after ownership checks. Elapsed time starts at proposal and includes user time. The 90-second scheduling deadline is enforced by the agent, not by the trace clock.

Validation is `null` when no validation result was obtained. Review and Save apply the backend validator separately from the bounded agent tool calls. Only server-defined codes are logged. Prompts, arguments, model responses, itinerary data, credentials, invitations, member identifiers and group identifiers are excluded. Requests refused before draft ownership is established cannot read or attach to the owner's trace. The [route](../../apps/api/src/planner/routes.ts) does not share logs with group members.

## Public repair on 15 December 2026

The [public planner](https://ai-travel-planner-pa3-hcmus.onrender.com/trips/new) ran [commit 1d28f80](https://github.com/tqthienda1/AI-Travel-Planner/commit/1d28f801fb6eee0f0222775799eac9f8e125e453). At 14:18:55 ICT, one owner requested 08:00–09:30 on 29 December from `p001` with the existing four-person group. The API returned eight suggestions. A local simulation of the proposed choices identified two pins that would need a shorter visit. We then submitted that selection to the public API once. The server handled the repair.

The owner received the same server-generated `x-planner-run-id` on the proposal, confirmation and both reviews. It differed from the supplied test header and the draft key. We matched it to one `planner.ranking` event and four `planner.trace` events in Render. This table omits the identifiers and raw request data.

| Server event | Elapsed since proposal | Observed result |
| --- | ---: | --- |
| Ranking | — | Groq HTTP 200, one attempt, zero ranking repairs, no warning. |
| Proposal | 1,161 ms | Calls 1–3 fetched preferences, weather and places. |
| Confirmation | 1,465 ms | Pinned `p003` and `p016`, excluded `p121`. Call 7 returned `PIN`. Repair 1 ran and call 10 passed validation. |
| Review with 01:00 arrival | 1,671 ms | HTTP 200, validation failed with `HOURS` and `TRAVEL`. |
| Review after restoring times | 1,772 ms | HTTP 200, validation passed with no errors. |

The accepted draft retained `p003` from 08:08 to 08:38 and `p016` from 08:45 to 09:15. It excluded `p121`. The schedule used ten tool calls and one repair, all within the request limits. The two reviews added no agent calls. We left the draft unsaved, checked that the saved-plan count was unchanged and signed out. The [separate four-session check](KAN-30.md) covers Save and duplicate requests.

Ranking and scheduling are different stages. The zero repairs in the ranking event and the one repair in the confirmation trace refer to the same run. The exact shortlist may vary with the model.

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

This local run demonstrates a repair. The earlier [public Groq results](../PA3/PA3.md#web-evidence-kan-31) had zero repairs and predate these trace fields.
