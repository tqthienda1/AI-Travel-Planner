# PA#3 self-assessment | AI Travel Planner

**Self-assessed total: 97/100**

CSC13114 · 23KTPM1 · 15 December 2026

Long Ngô Bảo, Thịnh Nguyễn Đặng Đức and Trần Quốc Thiện

[Classroom assignment](https://classroom.google.com/c/ODg3NzU2NDgwNjA1/a/OTAyMTAyNzQ2NjE4/details) · [PA#3 rubric, pp. 2–4](https://drive.google.com/file/d/1QDGe03cs3aPBDdjNpMAVaNsLCUjW4ldn/view) · [Public planner](https://ai-travel-planner-pa3-hcmus.onrender.com/) · [Demo access](PA3.md#public-demo-access)

## Scores and evidence

| # | Criterion | Maximum | Claimed | Evidence |
| --- | --- | ---: | ---: | --- |
| 1 | Search and groups on the deployment | 20 | 19 | [Public checks](PA3.md#public-acceptance-checks) covered type, district, price, both opening periods and a weekday closure. [All 150 detail pages](apps/web/tests/venue-photos.test.ts) have images (92 venue or building photos, 58 labelled illustrations). [Source credits](https://ai-travel-planner-pa3-hcmus.onrender.com/photo-credits) cover all 12 categories. [P4 tests](apps/api/tests/candidate-eligibility.test.ts) exclude incomplete candidates. [Four sessions](docs/evidence/KAN-29.md) confirmed invitations, a shared total and four caps. Cross-member edits returned 403 in both directions. |
| 2 | The agent through the seven tools | 25 | 24 | The [public trace](docs/evidence/KAN-31-traces.md#public-repair-on-15-december-2026) linked the `x-planner-run-id` header to Groq HTTP 200 and one repair. Validation reported `PIN` at call 7 and passed at call 10. [Routes](apps/api/src/planner/routes.ts) derive membership from the session. The [agent](apps/api/src/planner/agent.ts) validates arguments, limits prompts to places and interests and computes costs in code. [Fake-provider tests](apps/api/tests/kan31.test.ts) enforce two repairs, 12 calls and 90 seconds. The [best checked draft](apps/api/tests/best-draft.test.ts) stays private and [warnings block Save](apps/web/app/trips/new/plan-flow.tsx). See [cost calculation](README.md#model-cost-and-zero-spend-policy). |
| 3 | The two confirmations | 15 | 15 | [Public requests](docs/evidence/KAN-30.md) returned 12 suggestions. The schedule kept the pin and excluded the removal. A second member could not see the draft through selection, edits and review. Early Save returned 409 and guest Save returned 403. After [per-person review](apps/web/app/trips/new/plan-flow.tsx), two identical owner saves published one schedule. |
| 4 | The validator in the backend | 20 | 20 | [V1–V5 tests](apps/api/tests/planner.test.ts) at `877e015` preceded `37ff871`. The [ranking schema](apps/api/src/planner/agent.ts) checks model output. [Save tests](apps/api/tests/validator-save.test.ts) cover place and item IDs, hours, directed travel, the lowest member cap, group total and rain at 60% versus 61%. [Four public edits](docs/evidence/KAN-34.md) returned 422 with the same errors as review. A corrected plan passed. |
| 5 | Agent command and first evaluation | 10 | 10 | The [command](README.md#local-development) accepts data and request paths. The [CLI](apps/api/src/planner/cli.ts) uses file-based weather. The [earlier live audit](runs/pa3-groq/audit.jsonl), [plans](runs/pa3-groq/plans.jsonl) and [tool log](runs/pa3-groq/tool-log.jsonl) support the [report](runs/pa3-groq/report.json). Re-scoring reproduced 12 plans, 134/134 valid tool records, zero violations and a p90 of 2.072 s. See [input versions](PA3.md#data-and-reproducibility). |
| 6 | Tests first, one part per commit | 5 | 4 | The [original history](https://github.com/tqthienda1/AI-Travel-Planner/pull/14/commits) shows validator tests `877e015` before `37ff871`, limit tests `db8632b` before `75a8e73`, and access tests `8faf261` before `bbfbec0`. [Commit fce4dcd](https://github.com/tqthienda1/AI-Travel-Planner/commit/fce4dcd) combined several parts. |
| 7 | AI assistance log | 5 | 5 | [AI-LOG.md](AI-LOG.md) records tools, changes, rejected approaches and checks. The team rejected pausing the 90-second deadline during place selection. A [regression test](apps/api/tests/repair.test.ts) exercises late confirmation. [CI on main](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/49486086899) passed all four jobs. |
| | **Total** | **100** | **97** | |

## What we did not manage

- **Demo access (−1).** The four accounts work together, but the public guide requires a separate private credential handoff. An evaluator with only the repository cannot sign in immediately.
- **Limit handling (−1).** The [scheduler](apps/api/src/planner/agent.ts) preserves the best checked attempt. If time runs out before the first validation, [the owner sees only the selected places and a warning](apps/web/app/trips/new/plan-flow.tsx). There is no checked schedule to save.
- **Commit scope (−1).** Account handling, database persistence and invitation recovery landed together in `fce4dcd`. We preserved that history.

The web form supports one day. In the [current offline CLI results](runs/pa3-offline/plans.jsonl), `d04` and `d10` each cover two stops per day within 12 tool calls. The [earlier Groq run](runs/pa3-groq/plans.jsonl) contains one stop per day for those requests. The public walkthrough recording is still pending.
