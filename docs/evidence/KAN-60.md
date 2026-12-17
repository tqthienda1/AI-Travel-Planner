# KAN-60 · Save after review and public checks

## Direct Save on 17 December 2026

All 8 [planner tests](../../apps/api/tests/validator-save.test.ts) and 23 [contract tests](../../apps/api/tests/contract/post-plans-save.test.ts) passed locally with the application from `570fe68`. They exercise separate Fastify endpoints and in-memory stores.

```sh
pnpm exec vitest run apps/api/tests/validator-save.test.ts apps/api/tests/contract/post-plans-save.test.ts
```

The owner reviewed a visit to `p001` for two participants. The server returned 200 with no errors and calculated VND 60,000 + 30,000 = 90,000. The owner sent the following changes directly to `/planner/save` without another review. The group budget was VND 239,999.

| Change since review | Server result | Saved plans visible to owner / member |
| --- | --- | --- |
| Add client totals of zero | 422 `SCHEMA` | 0 / 0 |
| Replace one menu item with an unknown ID | 422 `ITEM` | 0 / 0 |
| Buy full tickets at both `p001` and `p004` | 422 `TOTAL`, VND 120,000 each, 240,000 total | 0 / 0 |
| Guest lowers cap to 59,999. Owner owes 60,000, guest 30,000 | 422 `CAP` even though each is within their own cap | 0 / 0 |
| Exchange the tickets. Guest now owes 60,000 | 422 `CAP`, guest exceeds own limit by 1 | 0 / 0 |
| Guest raises cap to exactly 60,000 and owner retries the exchanged tickets | 200, VND 30,000 + 60,000 = 90,000 | Member sees exactly the accepted plan |

The [Save handler](../../apps/api/src/planner/routes.ts) parses the submission, refreshes the forecast, checks the current draft and calls the [validator](../../apps/api/src/planner/catalog.ts) with current caps before writing. Returning the reversed charges on success distinguishes recalculation from reuse of the earlier review.

The separate `/plans/{planId}/save` contract returned 422 for all three group budget scopes and left revision 3 unshared. Its individual case rejected VND 1,100,000 against 500,000, retained draft revision 1 and emitted zero sharing events. These checks do not inspect a live database.

## Public deployment on 17 December 2026, ICT

At 21:16 the [public planner](https://ai-travel-planner-pa3-hcmus.onrender.com/chuyen-di) returned HTTP 401 for each anonymous JSON POST to `/api/planner/state`, `confirm`, `review` and `save`. Each body was `{}` with no cookie. No credentials or plan were supplied.

At 21:20, GET requests to `/`, `/chuyen-di`, `/dia-diem/p002` and `/nguon-anh` returned 200. The four HTML responses referenced 8, 9, 8 and 7 scripts respectively. Deduplicating the same-origin Next.js script URLs gave 11 JavaScript responses (671,771 bytes). All returned 200 with a JavaScript content type.

We checked the HTML and decoded JavaScript for Groq, OpenAI, Google and GitHub key patterns, private key headers, PostgreSQL credentials, sensitive public variable names and the server setting names for Groq, PostgreSQL and Apps Script. Zero responses matched. This check covers the initial scripts on those pages. It cannot rule out secrets in other assets, encoded values or dynamically loaded code.

The signed-in [confirmation check](KAN-30.md) and [invalid edit checks](KAN-34.md) date from 15 December. A fresh signed-in deployment run is outstanding. It requires the private demo accounts and authorization for a test Save and any live ranking. No account data, invitations or cookies are included here.
