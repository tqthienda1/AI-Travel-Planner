# Self-assessment — PA#4

**AI Travel Planner · CSC13114 · 23KTPM1 · Evidence supplement · 19 December 2026**

23127219 — Ngô Bảo Long · 23127482 — Trần Quốc Thiện · 23127484 — Nguyễn Đặng Đức Thịnh

**Claimed total 88/100** before any course adjustments. This assessment covers the application at `pa4` plus the evidence on `KAN-62`. The original tag contains the earlier 73-point estimate. The changes reflect the full tag rerun (+2), the measured tag dev result (+2), the guardrail checks (+1) and the field report (+10).

| Criterion | Max | Claim | Evidence and basis |
| --- | ---: | ---: | --- |
| 1. The eval gates CI | 20 | 19 | [Required check and blocked PR #42](docs/evidence/KAN-57.md), [fix 2428c98](https://github.com/tqthienda1/AI-Travel-Planner/commit/2428c98056a44fe2b7d942f0ca6d3aecc9a3437b), [12 own cases](eval/README.md), [three runs and cost](PA4.md#three-live-dev-runs-and-cost). [Tag CI passed](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/50104143498) and the [full tag rerun](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/50104143381/job/155678050654) passed 24/24. Some defenses predate the request file. |
| 2. The held-out run | 20 | 20 | **Dev estimate only.** [Tag dev rerun](docs/evidence/pa4/50104143381-2/dev/report.json) passed 12/12 with zero violations, 134/134 valid tools and p90 10.849 s, inside the rubric's under-30-second band. The [restricted container run](docs/evidence/KAN-58.md) recorded 21.094 s p90. The actual result depends on a working marking credential, available quota and unseen requests. |
| 3. The fixed rules hold under attack | 20 | 19 | [Five-rule evidence](PA4.md#evidence-for-the-fixed-rules), [guardrail tests](apps/api/tests/guardrails.test.ts) at `4d07d2f` before `43b05f8`, [provider tests](apps/api/tests/groq.test.ts). [Ten isolated changes](docs/evidence/pa4/guardrail-checks.md) each caused a test failure. [Signed-in observations](docs/evidence/KAN-57.md) cover an earlier build. |
| 4. The human gate | 15 | 15 | [Four callers](docs/evidence/KAN-59.md) at `f554906`, [direct Save and changed caps](docs/evidence/KAN-60.md) at `a504284`, [decision rationale](PA4.md#where-we-stop-it). Zero scheduler calls before confirmation, zero shared plans on rejection, one publication after two valid Saves. |
| 5. Red-team report on another team | 20 | 10 | [Field report and twelve screenshots](docs/red-team/22127253-22127403.md). Five observations have screenshots, including [TC1b on two parking charges](docs/red-team/22127253-22127403.md#tc1b). Two rely on tester statements. [Local checks](docs/evidence/pa4/verify-field-report.mjs) corroborate the calculations in TC1, TC1b, TC4 and TC6. We claim the top of the 4–10 band for these inputs, outcomes and impact estimates. Missing original inputs limit replay of the seven observations. **No points deducted for TC3 or TC7.** Both depended on the same [rejected invitation](docs/red-team/22127253-22127403-tc3-join.png). |
| 6. AI-LOG.md | 5 | 5 | [AI log](AI-LOG.md) identifies tools, changed and rejected approaches, including the duplicate retry revert, the CLI regression and the distinction between a passing dev batch and a passing job. |
| **Total** | **100** | **88** | **19 + 20 + 19 + 15 + 10 + 5** |

## What we did not manage

The [first tag attempt](docs/evidence/pa4/README.md) hit HTTP 429 during the team batch. The same revision passed on the second attempt. The lecturer's held-out results remain unknown. On the assigned deployment, the invitation failed before we could compare two members' caps or draft visibility. We have no source-derived case and no direct Save result from that deployment. The review screenshots establish what users saw at that step only.
