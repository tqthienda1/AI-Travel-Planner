# PA5 self-assessment · AI Travel Planner

CSC13114 · 23KTPM1 · 24 December 2026

| Student ID | Member | Responsibility |
| --- | --- | --- |
| 23127219 | Ngô Bảo Long | Manual mode, group editing, stop reports, paired comparison and walkthrough |
| 23127482 | Trần Quốc Thiện | Release, observability, SLOs, alert engine, live deployment and group AI log |
| 23127484 | Nguyễn Đặng Đức Thịnh | Places, profiles, reviews, community moderation, post-mortem and submission dossier |

| Criterion | Maximum | Claim | Evidence and notes |
| --- | ---: | ---: | --- |
| C1 HTTPS and version | 10 | 10 | Live HTTPS service on Render with `GET /version` and client footer SHA (`KAN-70`, PR #54, [docs/PA5/KAN-70.md](docs/PA5/KAN-70.md)), 4 verified grading accounts (`member1`, `member2`, `business`, `admin`) + read-only observability key in gitignored `ACCESS.md`, rollback runbook documented, tag `pa5` deployed and verified. |
| C2 Remaining scope | 25 | 23 | All 10 features F1–F10 implemented and merged with no PO cuts: F1–F2 (`KAN-66`, PR #48 + map fix PR #56), F4–F7 (`KAN-65`, PR #45), F3/F8 (`KAN-68`, PR #46), F9 (`KAN-71`, PR #47), F10 (`KAN-69`, PR #50). Modest `-2` reserve for public walkthrough video upload pending immediately after tagging `pa5`. |
| C3 Logs, metrics and traces | 20 | 20 | Companion run-ID events (`planner.tool`, `planner.model`, `planner.repair`, `planner.run_event`) preserving `KAN-73` schemas (`KAN-64`, PR #51), $0 read-only dashboard `/quan-sat` with 8 metrics and 3 passing SLOs (`KAN-67`, PR #52), and live fired alert `f6a21f75-5990-4fcf-a79a-5bfdd222b8f6` matched to Render log `8ff24043-ceaf-4ca6-bc51-921869bf5353` ([docs/PA5/KAN-67.md](docs/PA5/KAN-67.md)). |
| C4 Paired comparison | 15 | 12 | 10 paired requests / 20 saved runs / 70 raw events completed by Ngô Bảo Long on the live deployment ([docs/manual-vs-agent.md](docs/manual-vs-agent.md), `KAN-73`, PR #55), including `c07` loss analysis. Deducted `3` points honestly because the median Agent/Manual ratio was `0.730797`, above the `<= 0.5` target. |
| C5 Post-mortem | 20 | 20 | Real 17 December ranking-repair CI incident documented with all 7 required sections, exact timestamps, GitHub Actions run links (`50082887600`, `50085099139`, `50086182985`), recovery interval (`14m21s`), and 15/15 passing offline regression tests ([docs/postmortem/2026-12-17-ranking-repairs.md](docs/postmortem/2026-12-17-ranking-repairs.md), `KAN-72`, PR #49). |
| C6 AI log | 10 | 10 | Complete English synthesis in [AI-LOG.md](AI-LOG.md) (`KAN-74`, PR #57) covering all PA5 areas, real tools, Changed/Rejected entries, real assistant bugs caught by checks, exact data sent to Groq, and measured production cost (`openai/gpt-oss-20b`, `1,337` tokens, `$0.00` on live run `1c302ade-ba2f-49b4-b5c4-04f2b0d27c8c`). |
| **Total** | **100** | **95** | Submission archive: `23127219-23127482-23127484_95.zip`. |

## What we did not manage

- **C4 median ratio target (`0.5`):** Measured median Agent/Manual ratio across the 10 human pairs was `0.730797` (Agent was faster on 7/10 tasks and saved `39.71%` total time, but only `c04` and `c05` reached `<= 0.5`).
- **Walkthrough recording upload timing:** The stable Google Drive folder link is included in [PA5.md](PA5.md) before tagging `pa5`; the continuous ≤12-minute recording on the exact `pa5` deployment is uploaded immediately after tagging, before grading opens on 25 December.
- **No paid observability or external paging SaaS:** Budget is zero; alerts persist to PostgreSQL (`planner_alerts`), emit structured `planner.alert` logs on Render, and support optional `ALERT_WEBHOOK_URL` without paid fallback.
