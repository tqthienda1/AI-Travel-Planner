# KAN-30 · Two confirmations and draft privacy

## Public verification on 15 December 2026

The check used four independent HTTPS sessions on the [deployed planner](https://ai-travel-planner-pa3-hcmus.onrender.com/) at 12:38 ICT. One owner requested suggestions for 27 December, 08:00–18:00, from `p014` with VND 1,600,000 for four people. The response reported live ranking, 12 candidates and no warning. This was the same request used to check invitations, caps and the validator.

| Owner action | Other member's view or attempted action |
| --- | --- |
| Requested suggestions and tried Save before confirming, rejected with 409 `CONFIRM` | One earlier saved plan. No new schedule. A guest could not confirm the private draft (403 `PRIVATE`). |
| Pinned `p003`, excluded `p136` and confirmed the selection | The schedule included the pin and excluded the removed place. The draft stayed private. A guest could not save it (403 `PRIVATE`). |
| Changed the first arrival to 01:00 | Review reported `HOURS` and `TRAVEL`. Direct Save returned 422. No new schedule appeared. |
| Restored the original times and reviewed again | Review had zero errors. The new plan still did not appear. |
| Accepted the reviewed itinerary through Save and retried the same Save | Both requests returned 200. All four sessions saw exactly one additional plan and retained the earlier one. |

The accepted itinerary used 11 tool calls for six stops and cost VND 340,000 per person, VND 1,360,000 in total. Test sessions were signed out. The public run checked the API. The [earlier local browser session](https://longthinhthien.atlassian.net/browse/KAN-30?focusedCommentId=10040) covered desktop at 1280×800 and a mobile viewport at 390×844. The public screen recording belongs to KAN-37.

## Local regression

Run `pnpm exec vitest run apps/api/tests/review-privacy.test.ts apps/api/tests/gates.test.ts` from the workspace root. The [test](../../apps/api/tests/review-privacy.test.ts) uses two Fastify sessions and offline ranking. It verifies the partner's view after each stage, rejects an invalid edit, and compares the saved itinerary with the identical retry.
