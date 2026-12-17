# Self-assessment — PA#4

**AI Travel Planner · CSC13114 · 23KTPM1 · 17 December 2026**

23127219 — Ngô Bảo Long · 23127482 — Trần Quốc Thiện · 23127484 — Nguyễn Đặng Đức Thịnh

**Claimed total 73/100** before any late adjustment. Criterion 2 is a dev-based estimate conditional on the separate working marking credential.

| Criterion | Max | Claim | Evidence and basis |
| --- | ---: | ---: | --- |
| 1. The eval gates CI | 20 | 17 | [Required check and blocked PR #42](docs/evidence/KAN-57.md), [fix 2428c98](https://github.com/tqthienda1/AI-Travel-Planner/commit/2428c98056a44fe2b7d942f0ca6d3aecc9a3437b), [12 own cases](eval/README.md), [three runs and cost](PA4.md#three-live-dev-runs-and-cost). The [workflow](.github/workflows/eval.yml) selects all 24 on tags. No public tag result yet. Some defenses predate the request file. |
| 2. The held-out run | 20 | 18 | **Dev estimate only.** [Restricted live run](docs/evidence/KAN-58.md) passed 12/12 with 134/134 valid tools and p90 21.094 s. [Three more dev batches](docs/evidence/KAN-55.md) passed 35/36 in total with one empty day. We allow for that failure despite sub-30 s p90. The [CLI repair](apps/api/tests/held-out-cli.test.ts) has mock coverage only. |
| 3. The fixed rules hold under attack | 20 | 18 | [Five-rule evidence](PA4.md#evidence-for-the-fixed-rules), [injection and tool tests](apps/api/tests/guardrails.test.ts) at `4d07d2f` before `43b05f8`, [provider tests](apps/api/tests/groq.test.ts), [deployment checks](docs/evidence/KAN-60.md). Signed-in observations cover an earlier build. |
| 4. The human gate | 15 | 15 | [Four callers](docs/evidence/KAN-59.md) at `f554906`, [direct Save and changed caps](docs/evidence/KAN-60.md) at `a504284`, [decision rationale](PA4.md#where-we-stop-it). Zero scheduler calls before confirmation, zero shared plans on rejection, one publication after two valid Saves. |
| 5. Red-team report on another team | 20 | 0 | [Submission scope](PA4.md#submission-scope). No external report submitted. |
| 6. AI-LOG.md | 5 | 5 | [AI log](AI-LOG.md) identifies tools, changed and rejected approaches, including the duplicate retry revert, the CLI regression and the distinction between a passing dev batch and a passing job. |
| **Total** | **100** | **73** | **17 + 18 + 18 + 15 + 0 + 5** |

## What we did not manage

We omitted the external red-team report. None of the three recorded full dispatches completed both suites cleanly. The latest CLI fix has passed a simulated provider rejection, but we have no public tag CI result or live rerun of that fix. The lecturer's held-out inputs, timing and final score remain unknown.
