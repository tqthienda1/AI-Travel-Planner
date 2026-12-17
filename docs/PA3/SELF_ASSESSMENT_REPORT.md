# Self-assessment — PA#3

**AI Travel Planner** · CSC13114 · 23KTPM1 · 15 December 2026

Submitted by:

- 23127219 — Ngô Bảo Long
- 23127482 — Trần Quốc Thiện
- 23127484 — Nguyễn Đặng Đức Thịnh

**Total we claim: 97 / 100**

[Classroom assignment](https://classroom.google.com/c/ODg3NzU2NDgwNjA1/a/OTAyMTAyNzQ2NjE4/details) · [Rubric, pp. 2–4](https://drive.google.com/file/d/1QDGe03cs3aPBDdjNpMAVaNsLCUjW4ldn/view) · [Public planner](https://ai-travel-planner-pa3-hcmus.onrender.com/chuyen-di) · [Four-account guide](PA3.md#public-demo-access) · [Demo recording](https://drive.google.com/file/d/1O-acgcwfSjTaGXVm68w0P_J3_KtuwhIZ/view?usp=drive_link)

| Criterion | Max | We claim | Evidence |
| --- | ---: | ---: | --- |
| Search and groups on the deployment | 20 | 19 | [Public checks](PA3.md#public-acceptance-checks) passed eight filter and opening-time cases, including the midday break and Monday closure. [Place details](https://ai-travel-planner-pa3-hcmus.onrender.com/dia-diem/p002) show the menu, hours and source credits. [P4 tests](../../apps/api/tests/candidate-eligibility.test.ts) exclude incomplete places. [Four accounts](../../docs/evidence/KAN-29.md) exercised invitations, the total and personal caps. Cross-member cap changes returned 403. |
| The agent through the seven tools | 25 | 24 | The [public Groq trace](../../docs/evidence/KAN-31-traces.md#public-repair-on-15-december-2026) links a successful ranking to a `PIN` failure at call 7 and a successful repair at call 10. [Session checks](../../apps/api/src/planner/routes.ts) and [tool schemas](../../apps/api/src/planner/agent.ts) keep identity and cost calculation on the server. [Fake-provider tests](../../apps/api/tests/kan31.test.ts) and [repair tests](../../apps/api/tests/repair.test.ts) cover two repairs, 12 calls and 90 seconds. [Model cost](../../README.md#model-cost-and-zero-spend-policy) includes the arithmetic. |
| The two confirmations | 15 | 15 | [Four-session evidence](../../docs/evidence/KAN-30.md) shows 12 suggestions, a retained pin, an excluded place, early Save rejected with 409 and guest Save rejected with 403. The draft stayed private through review. Two saves published one schedule. [Stop-count tests](../../apps/api/tests/stop-count.test.ts) and [reorder tests](../../apps/api/tests/reorder.test.ts) cover 1–12 stops, pin limits, manual edits, recalculated times and per-person costs before Save. |
| The validator in the backend | 20 | 20 | The [ranking schema](../../apps/api/src/planner/agent.ts) checks model output. The [backend](../../apps/api/src/planner/catalog.ts) checks places and items, opening periods, travel, the lowest cap and group total, and outdoor rain exposure. [Seven direct Save cases](../../apps/api/tests/validator-save.test.ts) exercise V1–V5, including the 60% and 61% boundary. [Four public edits](../../docs/evidence/KAN-34.md) returned 422 with matching review errors. The corrected plan passed. |
| Agent command and first evaluation | 10 | 10 | The [CLI command](PA3.md#data-and-reproducibility) reads the published catalog and frozen weather. Re-scoring the [Groq run](../../runs/pa3-groq/) and [offline run](../../runs/pa3-offline/) reproduced both reports byte for byte. Each had 12/12 plans, 134/134 valid tool records and zero violations. The [Groq report](../../runs/pa3-groq/report.json) records a p90 of 2.072 seconds. |
| Tests first, one part per commit | 5 | 4 | The [original history](https://github.com/tqthienda1/AI-Travel-Planner/pull/14/commits) preserves [validator tests](../../apps/api/tests/planner.test.ts) `877e015` before `37ff871`, [limit tests](../../apps/api/tests/agent.test.ts) `db8632b` before `75a8e73` and [access tests](../../apps/api/tests/gates.test.ts) `8faf261` before `bbfbec0`. Two broader commits are identified below. |
| AI assistance log | 5 | 5 | The [AI log](../../AI-LOG.md) records tools, corrections and rejected approaches. The team rejected pausing the deadline during selection and batching multiple travel legs into a single pair of arguments. [Late-confirmation tests](../../apps/api/tests/repair.test.ts) and the [published tool contract](../../data/travel-eval/README.md) explain these decisions. |
| **Total** | **100** | **97** | 19 + 24 + 15 + 20 + 10 + 4 + 5 = 97. |

[PR #32](https://github.com/tqthienda1/AI-Travel-Planner/pull/32) introduced the current planner. Render reported [`83a81b2`](https://github.com/tqthienda1/AI-Travel-Planner/commit/83a81b217ac41ca4b3cc952722c176febc5e249b) live. Subsequent documentation updates through [`b761370`](https://github.com/tqthienda1/AI-Travel-Planner/commit/b761370) keep the same application code. [All four CI jobs on `b761370`](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/49553032668) passed. The signed-in production checks predate this release. The table links to those checks and the newer local tests separately.

## What we did not manage

- **Demo access (−1).** The four synthetic accounts require a separate private handoff. A marker with only the public repository cannot sign in immediately.
- **Limit handling (−1).** The [best checked draft](../../apps/api/tests/best-draft.test.ts) is retained when one exists. If the deadline arrives before the first validation, the [review screen](../../apps/web/app/trips/new/plan-flow.tsx) can show only the private selection and a red warning. Save stays blocked.
- **Commit scope (−1).** [`fce4dcd`](https://github.com/tqthienda1/AI-Travel-Planner/commit/fce4dcd) combined accounts, persistence and invitation recovery. [`9bc156e`](https://github.com/tqthienda1/AI-Travel-Planner/commit/9bc156e1f38fdd63a9b244e61881116c4fa0ada4) combined UI, scheduling, API and test changes across 45 files. We kept the original history.

The web planner covers one day. The CLI covers one- and two-day requests. The [recorded runs](PA3.md#kan-35-results-on-15-december-2026) differ on `d04` and `d10`. The offline run covers two visits per day and the earlier Groq run covers one. Form drafts and trip titles stay on the device. The group can retrieve saved itineraries from the backend.

## What we would do differently

We would arrange private access to all four demo accounts earlier and ask a teammate to follow the [walkthrough](PA3.md#walkthrough) in fresh browser profiles. That check would tell us whether the marker can join the group without help.

We would test what happens when a user spends most of the 90 seconds choosing stops. If the timer expires before the first validation, we would preserve the selection for a new request and ask the owner to confirm it again.

We would split account storage, invitation recovery, scheduling and interface changes into smaller commits. Each commit would include its own tests so reviewers could trace a failure to one change.

See the [verification and packaging notes](PA3.md#verification-and-packaging) for the recording, the `pa3` tag and final archive checks.
