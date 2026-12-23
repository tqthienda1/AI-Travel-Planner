# PA5 self-assessment · AI Travel Planner

CSC13114 · 23KTPM1 · 24 December 2026 · Provisional integration review

| Student ID | Member | Responsibility |
| --- | --- | --- |
| 23127219 | Ngô Bảo Long | Manual flow, group editing, reports, paired comparison and walkthrough |
| 23127482 | Trần Quốc Thiện | Release, observability, SLO, alert and group AI log |
| 23127484 | Nguyễn Đặng Đức Thịnh | Places, profiles, community, incident analysis and submission |

| Criterion | Maximum | Provisional claim | Evidence and remaining work |
| --- | ---: | ---: | --- |
| C1 HTTPS and version | 10 | 0 | [Public museum](https://ai-travel-planner-pa3-hcmus.onrender.com/dia-diem/p001) responded. The pa5 version and role access remain unverified. |
| C2 Remaining scope | 25 | 0 | [Feature inventory](PA5.md#scope-and-evidence) and [group checks](docs/evidence/KAN-68.md). Reserve credit until all ten items are demonstrated or a PO permalink removes an item. |
| C3 Logs, metrics and traces | 20 | 0 | [Existing trace stages](apps/api/src/planner/trace.ts). Awaiting production dashboard, SLO and triggered alert evidence. |
| C4 Paired comparison | 15 | 0 | [Comparison requirements](PA5.md#observability-and-comparison). Twenty production runs remain unverified. |
| C5 Post-mortem | 20 | 20 | Local KAN-72 at a704904 covers all seven sections, [failed check](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/50085099139), [recovery](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/50086182985) and 15 passing offline tests. Include the report before release. |
| C6 AI log | 10 | 0 | [Contributions](AI-LOG.md) require integration and a measured production cost. |
| **Total** | **100** | **20** | Evidence available across local branches. Reassess before submission. |

## What remains open

The subtotal counts only the completed incident report. It does not predict the final grade. The [submission checklist](docs/PA5/submission.md) tracks the remaining release, video, packaging and receipt checks. No public PA5 deployment, final ZIP or Classroom submission is claimed.

[Previous PA4 assessment](https://github.com/tqthienda1/AI-Travel-Planner/blob/87c9cbb214154175abecf65012d9ab118e739506/SELF_ASSESSMENT_REPORT.md).
