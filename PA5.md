# PA5 · AI Travel Planner

**Release status on 24 December 2026 ICT** · Final release candidate prepared for annotated tag `pa5` after integrating all PA5 feature, observability, comparison, post-mortem, and AI-log pull requests (`#45`–`#57`). Live public HTTPS service is verified on [Render Free + Neon PostgreSQL 17](https://ai-travel-planner-pa3-hcmus.onrender.com) (`GET /version` matches the deployed commit SHA; latest verified pre-tag deploy: `dep-dcmj1gflk1mc738r4h4g` at `40750935ce0d99c134d1a78dadb17ef111ace648`).

- **Application:** https://ai-travel-planner-pa3-hcmus.onrender.com
- **Planner:** https://ai-travel-planner-pa3-hcmus.onrender.com/chuyen-di
- **Place detail (sample):** https://ai-travel-planner-pa3-hcmus.onrender.com/dia-diem/p001
- **Visited places & reviews:** https://ai-travel-planner-pa3-hcmus.onrender.com/da-di
- **Community & moderation:** https://ai-travel-planner-pa3-hcmus.onrender.com/cong-dong
- **Deployed commit SHA:** https://ai-travel-planner-pa3-hcmus.onrender.com/version
- **Read-only observability dashboard:** https://ai-travel-planner-pa3-hcmus.onrender.com/quan-sat *(read-only key provided privately in gitignored `ACCESS.md` inside the submission ZIP)*
- **Walkthrough recording folder (stable URL):** https://drive.google.com/drive/folders/1VZlW9ggwKt5QXpgUEO6zsAnh4Aeinc1A?usp=sharing *(continuous ≤12-minute walkthrough on tag `pa5` uploaded into this folder after tagging)*
- **Reports:** [SELF_ASSESSMENT_REPORT.md](SELF_ASSESSMENT_REPORT.md) · [AI-LOG.md](AI-LOG.md) · [docs/manual-vs-agent.md](docs/manual-vs-agent.md) · [Post-mortem](docs/postmortem/2026-12-17-ranking-repairs.md)

## Deployment, environment, access and rollback

See [docs/deployment.md](docs/deployment.md) and [docs/PA5/KAN-70.md](docs/PA5/KAN-70.md) for the full environment matrix, start command (`node --import tsx apps/api/src/production.ts`), `GET /version` + footer SHA check (`git rev-parse pa5^{commit}`), and rollback procedure.

- Four dedicated synthetic grading accounts (`member1`, `member2` in a shared 2-member group, `business`, `admin`) plus the read-only `OBSERVABILITY_TOKEN` were provisioned and verified HTTP `200` over HTTPS. Credentials are stored exclusively in gitignored `ACCESS.md` (included in the submission ZIP, never committed to Git).
- `OBSERVABILITY_COST_CEILING_USD=0` and no paid monitoring SaaS or automatic paid fallback are enabled.
- All secrets (`DATABASE_URL`, `GROQ_API_KEY`, `APPS_SCRIPT_SECRET`, `OBSERVABILITY_TOKEN`) remain server-only and are never forwarded to Next.js or `NEXT_PUBLIC_*` variables.

## Scope decisions and feature evidence (C2)

No product-owner scope cut permalink was issued; **all ten features (F1–F10)** remain in scope and implemented:

| Area | PRs / Evidence |
| --- | --- |
| F1–F2 Places, profile, wish list, check-in, visited map, 1–5★ reviews | [KAN-66](docs/PA5/KAN-66.md) (PR #48, visible OpenStreetMap tile recovery PR #56) |
| F3, F8 Shared group invite, personal caps & concurrent edit conflicts | [KAN-68](docs/evidence/KAN-68.md) (PR #46) |
| F4–F7 Manual mode, shared validator V1–V5, 7 tools, 2/12/90 limits & two confirmations | [KAN-65](docs/evidence/KAN-65.md) (PR #45) |
| F9 Stop problem reports linked bi-directionally to saved run logs | [KAN-71](docs/evidence/KAN-71.md) (PR #47) |
| F10 Moments, likes, comments, business ads, admin approval, opt-in companion match, block & report | [KAN-69](docs/PA5/KAN-69.md) (PR #50) |

## Observability, SLOs, alert and measured model cost (C3 & C6)

Detailed architecture and verification are recorded in [docs/PA5/KAN-64.md](docs/PA5/KAN-64.md) and [docs/PA5/KAN-67.md](docs/PA5/KAN-67.md).

- **Live SLO status (`window=24h`, snapshot `2026-12-24T14:32:40.765Z`):**
  - Plan latency `p90`: target `<= 30000 ms`, observed **`1478 ms`** (`pass`, `p50: 385 ms`)
  - Tool schema validity: target `>= 99%`, observed **`100%`** (`10/10`, `pass`)
  - Exhausted repair rate: target `< 5%`, observed **`0.00%`** (`pass`)
- **Fired production alert correlated with Render logs:**
  - Triggered by a live 90-second safety-clock drill (`runId: d422b45d-658f-4990-b6d5-2dc60763c79f`, `confirm` after 92 s returned `warning: "TIME"`).
  - Stored alert (`GET /api/observability/alerts`): `id: f6a21f75-5990-4fcf-a79a-5bfdd222b8f6`, `rule: limit_stopped`, `severity: warning`, `firedAt: 2026-12-24T14:32:38.653Z` (`21:32:38.653 ICT`).
  - Matching Render log entry (`id: 8ff24043-ceaf-4ca6-bc51-921869bf5353`): `event: "planner.alert"`, `level: 40`, matching `alertId`, `runId`, and `firedAt: "2026-12-24T14:32:38.653Z"` (`timestamp: 2026-12-24T14:32:38.659834582Z`).
- **Measured production model cost (`KAN-74`, no estimates):**
  - Live run `1c302ade-ba2f-49b4-b5c4-04f2b0d27c8c` (`propose` → `confirm` → `save`, 2-member group, 3 stops, `330,000 VND`): model **`openai/gpt-oss-20b`**, HTTP `200`, `855 ms`, **`1,055` prompt + `282` completion = `1,337` tokens**, **`$0.00` per plan** on Groq Free (`pricingSource: "groq-free"`).

## Manual versus Agent comparison (C4)

See [docs/manual-vs-agent.md](docs/manual-vs-agent.md) (`KAN-73`, PR #55). Ngô Bảo Long executed 10 paired requests (20 saved plans, 70 raw events) on the live deployment on 24 December 2026 (19:58–20:53 ICT). Agent was faster on **7 of 10** requests, saving **116.076 s (39.71%)** overall. The **median Agent/Manual ratio was `0.730797`**, above the `0.5` target; `c07` (Agent slower by `6.324 s`) is analyzed directly from server trace intervals.

## Incident post-mortem (C5)

See [docs/postmortem/2026-12-17-ranking-repairs.md](docs/postmortem/2026-12-17-ranking-repairs.md) (`KAN-72`, PR #49), covering the real 17 December ranking repair failure across GitHub Actions runs `50082887600`, `50085099139`, and `50086182985` (`14m21s` CI recovery interval) with offline regression verification.

## Walkthrough video and submission

The continuous ≤12-minute walkthrough on tag `pa5` will be uploaded to the stable Google Drive folder above:
https://drive.google.com/drive/folders/1VZlW9ggwKt5QXpgUEO6zsAnh4Aeinc1A?usp=sharing

Packaging follows [docs/PA5/submission.md](docs/PA5/submission.md): archive `23127219-23127482-23127484_95.zip` containing `.git` at tag `pa5`, all root reports, and gitignored `ACCESS.md` (no other secrets). Keep tag `pa5` deployed unchanged through **31 December 2026, 22:00 ICT**.
