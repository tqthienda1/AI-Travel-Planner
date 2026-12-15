# KAN-34 · Validator and candidate checks

## Local results, 15 December 2026

Base commit `619f3db`. Run from the repository root with the frozen dependencies installed.

```sh
pnpm exec vitest run apps/api/tests/candidate-eligibility.test.ts apps/api/tests/validator-save.test.ts apps/api/tests/planner.test.ts apps/api/tests/weather.test.ts apps/api/tests/gates.test.ts
```

All 27 tests across five files passed. The new [Save cases](../../apps/api/tests/validator-save.test.ts) used two Fastify test sessions, an in-memory group, offline ranking and a simulated forecast. Each owner confirmed a valid proposal before editing it. Each invalid edit returned HTTP 200 with errors on `/planner/review` and HTTP 422 with identical errors on `/planner/save`. The guest saw no saved schedule.

| Rule | Edit or changed input | Expected error |
| --- | --- | --- |
| V1 | Unknown place `p000` or an invented item, tested separately | `PLACE` or `ITEM` |
| V2 | Leave `p015` at 11:15, after its 11:00 closing time | `HOURS` |
| V3 | Allow one minute for the seven-minute trip from `p014` to `p001` | `TRAVEL` |
| V4 | Lower a guest cap to VND 59,999 for a VND 60,000 ticket | `CAP` |
| V4 | Spend VND 240,000 against a group budget of VND 200,000 | `TOTAL` |
| V5 | Visit outdoor place `p015` at 09:00 with 61% rain on forecast day seven | `RAIN` |

Each case then reused the same draft for a valid visit to `p015` from 10:00 to 10:30 at 60% rain. Each person selected the free item `p015-m1`. Review returned zero errors and a total of VND 0. Only after Save returned HTTP 200 did the guest see the one corrected schedule. The [access tests](../../apps/api/tests/gates.test.ts) also checked unauthenticated Save, another member's Save, premature Save and repeat Save.

## P4 · Candidate eligibility

All 150 places in release `50d277c` have hours, a ticket price and a menu. The [recorded Groq audit](../../runs/pa3-groq/audit.jsonl) contains 14 prompts across 12 requests. A local cross-check against [places](../../data/atp-data-export/places.json) and [menu items](../../data/atp-data-export/menu_items.json) found zero incomplete records among 200 place references covering 97 distinct IDs.

The [P4 tests](../../apps/api/tests/candidate-eligibility.test.ts) supplied incomplete in-memory copies to exercise the exclusion rule. For a history trip from `p014` on 20 December, 08:00–12:00, the original catalog included `p001`, `p004` and `p008` in the first eight options. Removing their hours, ticket price and menu respectively excluded all three from the logged model input, ranked choices and offline suggestions. The zero-price control `p014` remained eligible. A fake model repeatedly inserting `p004` exhausted two repairs without adding it to the suggestions. No fixture changed the published files.

## Public API results, 15 December 2026

At 12:38 ICT the [public planner](https://ai-travel-planner-pa3-hcmus.onrender.com/) returned 12 candidates with live ranking and no warning. All 12 had hours and ticket prices in the pinned catalog and nonempty menus in the response. The four-person group chose 27 December from 08:00 to 18:00, starting at `p014`. The owner pinned `p003` and removed `p136`.

The owner applied each edit independently to the same confirmed private draft. Review returned HTTP 200 with the errors below. Direct Save returned HTTP 422 with the identical set. After each rejection a second signed-in group member still saw only the original saved plan.

| Edit to the first stop | Review and Save errors |
| --- | --- |
| Arrival at 01:00 | `HOURS`, `TRAVEL` |
| Unknown place `p000` in place of the pin | `ITEM`, `PIN`, `PLACE`, `REMOVED` |
| Unknown item for all four participants | `ITEM` |
| Arrival at 08:00 without travel time | `TRAVEL` |

Restoring the valid schedule produced an error-free review. Save and the identical retry returned 200. All four sessions saw exactly one new plan, six stops and VND 1,360,000 total against a VND 1,600,000 group budget. The lowest cap was VND 400,000 and each person owed VND 340,000. The live date was outside the forecast window. The controlled cap, total and rain violations above were tested locally.
