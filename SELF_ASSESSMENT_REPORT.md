# PA#3 self-assessment | AI Travel Planner

**Proposed score: 89/100**

CSC13114 · 23KTPM1 · 15 December 2026

Long Ngô Bảo, Thịnh Nguyễn Đặng Đức and Trần Quốc Thiện

[Public prototype](https://ai-travel-planner-pa3-hcmus.onrender.com/) · [Demo access](PA3.md#public-demo-access) · [Data release](PA3.md#data-and-reproducibility) · [Repository](https://github.com/tqthienda1/AI-Travel-Planner)

## Scores and evidence

| # | Criterion | Maximum | Claimed | Evidence |
| --- | --- | ---: | ---: | --- |
| 1 | Search and groups on the deployment | 20 | 17 | [Search](apps/web/lib/places.ts) filters 150 places by type, district, time and price. The [public checks](PA3.md#public-acceptance-checks) covered all four filters, four distinct caps and a shared budget. [Restart checks](PA3.md#public-demo-access) confirmed persistence. The [API](apps/api/src/planner/routes.ts) rejects changes to another member's cap with HTTP 403. The [candidate filter](apps/api/src/planner/agent.ts) requires an opening window, ticket price and menu item. |
| 2 | The agent through the seven tools | 25 | 22 | [Two public ranking events](PA3.md#web-evidence-kan-31) show Groq HTTP 200 with no fallback. The [agent](apps/api/src/planner/agent.ts) checks the ranking schema and schedules with server-calculated prices. [Fake-provider tests](apps/api/tests/kan31.test.ts) exercise the limits of two repairs, 12 tool calls and 90 seconds. [Repair tests](apps/api/tests/repair.test.ts) cover invalid schedules and revalidation. |
| 3 | The two confirmations | 15 | 13 | In the [planner](apps/web/app/trips/new/plan-flow.tsx), the owner pins or removes places, confirms the selection, then reviews times and per-person costs before Save. [Two-session tests](apps/api/tests/gates.test.ts) show that early Save returns 409, another member's Save returns 403 and saving twice publishes one plan. [Four public sessions](https://github.com/tqthienda1/AI-Travel-Planner/blob/e16788126b3d50fd8778abf11698ffa6933b461f/docs/evidence/KAN-30.md) verified privacy until Save and one new shared plan after a retry. |
| 4 | The validator in the backend | 20 | 18 | [Save](apps/api/src/planner/routes.ts) rechecks edits through the [validator](apps/api/src/planner/catalog.ts). [V1–V5 tests](apps/api/tests/planner.test.ts) cover place and item IDs, opening periods, directed travel times, the lowest member cap, the group total and outdoor rain risk. [Weather tests](apps/api/tests/weather.test.ts) distinguish 60% from 61%. [Public checks](https://github.com/tqthienda1/AI-Travel-Planner/blob/0397cbe83898711cd081efb079fd7d9d1ee94610/docs/evidence/KAN-34.md) paired manual review with four direct Save rejections and a valid control. |
| 5 | The agent command and first evaluation | 10 | 10 | The [CLI](apps/api/src/planner/cli.ts) produced [12 plans](runs/pa3-groq/plans.jsonl) and [134 valid tool calls](runs/pa3-groq/tool-log.jsonl). The [Groq report](runs/pa3-groq/report.json) passed with zero violations, zero over-budget plans and a p90 of 2.072 s. [Reproduction instructions](PA3.md#data-and-reproducibility) include the data revision and scorer commands. |
| 6 | Tests first, one part per commit | 5 | 4 | The [project history](https://github.com/tqthienda1/AI-Travel-Planner/pull/14/commits) records validator tests `877e015` before `37ff871`, agent tests `db8632b` before `75a8e73`, and access tests `8faf261` before `bbfbec0`. Commit `fce4dcd` combined account, database and invitation changes. |
| 7 | AI assistance log | 5 | 5 | [AI-LOG.md](AI-LOG.md) identifies tools, changes, rejected suggestions and results. The team rejected pausing the 90-second timer during selection and added a [late-confirmation test](apps/api/tests/repair.test.ts). The [public evidence](PA3.md#web-evidence-kan-31) distinguishes accepted rankings from fallback responses. |
| | **Total** | **100** | **89** | |

## What we did not manage

- **Search and planning.** Only [three featured venues](apps/web/lib/places.ts) have local detail photos. The web form supports a single day. The two-day CLI cases `d04` and `d10` provide one stop per day. The scorer measures validity, so a pass alone cannot establish how useful those itineraries are.
- **Public evidence.** The two recorded Groq rankings needed no repairs. Automatic recovery is demonstrated in tests. The public API rejected all four invalid edits. Rain and budget boundary cases used controlled local inputs. The walkthrough video is still pending.
- **Test history.** Some features and their tests landed together. We retained the original commits so reviewers can check their scope and order.
