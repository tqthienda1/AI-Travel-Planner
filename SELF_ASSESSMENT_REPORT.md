# PA#3 self-assessment · AI Travel Planner

**97/100** · CSC13114 · 23KTPM1 · 15 December 2026

Long Ngô Bảo, Thịnh Nguyễn Đặng Đức and Trần Quốc Thiện

[Classroom assignment](https://classroom.google.com/c/ODg3NzU2NDgwNjA1/a/OTAyMTAyNzQ2NjE4/details) · [Rubric, pp. 2–4](https://drive.google.com/file/d/1QDGe03cs3aPBDdjNpMAVaNsLCUjW4ldn/view) · [Public planner](https://ai-travel-planner-pa3-hcmus.onrender.com/chuyen-di) · [Four-account guide](PA3.md#public-demo-access) · [Recording status](PA3.md#demo-recording)

## Build assessed

[PR #32](https://github.com/tqthienda1/AI-Travel-Planner/pull/32) introduced the current planner. Render reported [`83a81b2`](https://github.com/tqthienda1/AI-Travel-Planner/commit/83a81b217ac41ca4b3cc952722c176febc5e249b) live. The [latest main revision assessed, `fda26c1`](https://github.com/tqthienda1/AI-Travel-Planner/commit/fda26c155fb3c31325a3c03800a6e10de3a0e411), adds the deployment log and has the same application code. [All four CI jobs](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/49548391291) passed. We distinguish the latest public page checks from the earlier signed-in production sessions and the local tests below.

## Scores and evidence

| # | Criterion | Maximum | Claimed | Evidence |
| --- | --- | ---: | ---: | --- |
| 1 | Search and groups on the deployment | 20 | 19 | [Public checks](PA3.md#public-acceptance-checks) passed eight filter and opening-time cases, including the midday break and Monday closure. [Place details](https://ai-travel-planner-pa3-hcmus.onrender.com/dia-diem/p002) show the menu, hours and source credits. [P4 tests](apps/api/tests/candidate-eligibility.test.ts) exclude incomplete places. [Four accounts](docs/evidence/KAN-29.md) exercised invitations, the total and personal caps. Cross-member cap changes returned 403. |
| 2 | The agent through the seven tools | 25 | 24 | The [public Groq trace](docs/evidence/KAN-31-traces.md#public-repair-on-15-december-2026) links a successful ranking to a `PIN` failure at call 7 and a successful repair at call 10. [Session checks](apps/api/src/planner/routes.ts) and [tool schemas](apps/api/src/planner/agent.ts) keep identity and cost calculation on the server. [Fake-provider tests](apps/api/tests/kan31.test.ts) and [repair tests](apps/api/tests/repair.test.ts) cover two repairs, 12 calls and 90 seconds. [Model cost](README.md#model-cost-and-zero-spend-policy) includes the arithmetic. |
| 3 | The two confirmations | 15 | 15 | [Four-session evidence](docs/evidence/KAN-30.md) shows 12 suggestions, a retained pin, an excluded place, early Save rejected with 409 and guest Save rejected with 403. The draft stayed private through review. Two saves published one schedule. [Stop-count tests](apps/api/tests/stop-count.test.ts) and [reorder tests](apps/api/tests/reorder.test.ts) cover 1–12 stops, pin limits, manual edits, recalculated times and per-person costs before Save. |
| 4 | The validator in the backend | 20 | 20 | The [ranking schema](apps/api/src/planner/agent.ts) checks model output. The [backend](apps/api/src/planner/catalog.ts) checks places and items, opening periods, travel, the lowest cap and group total, and outdoor rain exposure. [Seven direct Save cases](apps/api/tests/validator-save.test.ts) exercise V1–V5, including the 60% and 61% boundary. [Four public edits](docs/evidence/KAN-34.md) returned 422 with matching review errors. The corrected plan passed. |
| 5 | Agent command and first evaluation | 10 | 10 | The [CLI command](PA3.md#data-and-reproducibility) reads the published catalog and frozen weather. Re-scoring the [Groq run](runs/pa3-groq/) and [offline run](runs/pa3-offline/) reproduced both reports byte for byte. Each had 12/12 plans, 134/134 valid tool records and zero violations. The [Groq report](runs/pa3-groq/report.json) records a p90 of 2.072 seconds. |
| 6 | Tests first, one part per commit | 5 | 4 | The [original history](https://github.com/tqthienda1/AI-Travel-Planner/pull/14/commits) preserves [validator tests](apps/api/tests/planner.test.ts) `877e015` before `37ff871`, [limit tests](apps/api/tests/agent.test.ts) `db8632b` before `75a8e73` and [access tests](apps/api/tests/gates.test.ts) `8faf261` before `bbfbec0`. Two broader commits are identified below. |
| 7 | AI assistance log | 5 | 5 | The [AI log](AI-LOG.md) records tools, corrections and rejected approaches. The team rejected pausing the deadline during selection and batching multiple travel legs into a single pair of arguments. [Late-confirmation tests](apps/api/tests/repair.test.ts) and the [published tool contract](data/travel-eval/README.md) explain these decisions. |
| | **Total** | **100** | **97** | |

## What we did not manage

- **Demo access (−1).** The four synthetic accounts require a separate private handoff. A marker with only the public repository cannot sign in immediately.
- **Limit handling (−1).** The [best checked draft](apps/api/tests/best-draft.test.ts) is retained when one exists. If the deadline arrives before the first validation, the [review screen](apps/web/app/trips/new/plan-flow.tsx) can show only the private selection and a red warning. Save stays blocked.
- **Commit scope (−1).** [`fce4dcd`](https://github.com/tqthienda1/AI-Travel-Planner/commit/fce4dcd) combined accounts, persistence and invitation recovery. [`9bc156e`](https://github.com/tqthienda1/AI-Travel-Planner/commit/9bc156e1f38fdd63a9b244e61881116c4fa0ada4) combined UI, scheduling, API and test changes across 45 files. We kept the original history.

## Scope and hand-in

The web planner covers one day. The CLI covers one- and two-day requests. The [recorded runs](PA3.md#kan-35-results-on-15-december-2026) differ on `d04` and `d10`. The offline run covers two visits per day and the earlier Groq run covers one. Form drafts and trip titles stay on the device. The group can retrieve saved itineraries from the backend.

See the [recording section](PA3.md#demo-recording) and [submission checklist](PA3.md#evidence-and-outstanding-work) for video access, the `pa3` tag, ZIP naming and re-scoring the extracted archive.
