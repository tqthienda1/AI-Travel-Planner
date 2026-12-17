# Self-assessment — PA#4

**AI Travel Planner · CSC13114 · 23KTPM1 · 17 December 2026**

Submitted by

- 23127219 — Ngô Bảo Long
- 23127482 — Trần Quốc Thiện
- 23127484 — Nguyễn Đặng Đức Thịnh

**Provisional total we claim: 46 / 100**

This draft uses the six criteria in the [course milestones](docs/IA2/Final%20project%20%E2%80%94%20milestones%2C%20features%20and%20rubrics%20%2823KTPM1%29.pdf). It records the evidence available before integration. The figures below are our estimates, pending team review.

| Criterion | Max | We claim | Evidence |
| --- | ---: | ---: | --- |
| 1. The eval gates CI | 20 | 0 | The [existing workflow](.github/workflows/ci.yml) runs offline checks. No verified required live evaluation, blocked PR or three comparable CI runs are available. |
| 2. The held-out run | 20 | 16 | **Dev estimate only.** The [restricted Groq container run](docs/evidence/KAN-58.md) at `165c313` used external dev inputs and produced 12/12 plans, zero violations, 134/134 correct tool records and p90 of 21.094 s. One earlier batch stopped at d02. The lecturer's requests remain unseen. |
| 3. The fixed rules hold under attack | 20 | 13 | [Provider tests](apps/api/tests/kan31.test.ts) at `f2ceecc`, [limit tests](apps/api/tests/agent.test.ts) at `db8632b` → `75a8e73`, [repair tests](apps/api/tests/repair.test.ts) at `25000d0` → `36c6d44` and the [public asset check](PA4.md#evidence-for-the-fixed-rules) cover schema rejection, code-calculated prices, privacy and limits. The [injection tests](apps/api/tests/guardrails.test.ts) and [12 team cases](runs/pa4-own-offline/report.json) passed offline. Signed-in attacks on the release remain unverified. |
| 4. The human gate | 15 | 14 | [Direct requests](PA4.md#where-we-stop-it) at `f554906` and `a504284` cover four caller roles, early Save, invalid edits, cap changes, a one-dong overspend and publication once. [Signed-in public evidence](docs/evidence/KAN-30.md) predates PA#4. |
| 5. Red-team report on another team | 20 | 0 | [Assignment status](PA4.md#evidence-still-needed-for-submission). There is no confirmed target or report. |
| 6. AI-LOG.md | 5 | 3 | The [assistance log](AI-LOG.md) records the test decisions and rejected approaches for this work. Contributions and evidence from the remaining PA#4 work are pending. |
| **Total** | **100** | **46** | 0 + 16 + 13 + 14 + 0 + 3 = 46. |

## What we did not manage

The main gaps are the required evaluation with fresh model output, the blocked PR and its fix, repeatability and cost measurements, and an authorized red-team assignment. We have no lecturer-held results. A fresh signed-in check on the submission revision would increase confidence that the public service behaves like the offline tests.

## What we would do differently

We would prepare the independent requests and a synthetic two-account rehearsal before the release window. That would let us compare the same cases in CI and on the public build without depending on a last-minute credential handoff.
