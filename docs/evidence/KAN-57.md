# KAN-57 · Agent Fix on Blocked PR & Live Deployment Checks

## 1. Blocked PR & Agent-Only Fix Evidence (CI)

After adding `eval` to the `main` branch protection required status checks (`strict: true`, contexts: `lint`, `format-check`, `typecheck`, `test`, `eval`), we reproduced and fixed a real live-model failure without modifying `data/travel-eval/`, `data/atp-data-export/`, `eval.mjs`, or any validator rule:

| Artifact | Value |
| --- | --- |
| Main full-eval failure (`61941b1`) | [Run `50082887600`](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/50082887600) — `d02` failed with `REPAIRS` (`0 stops`) after 3 consecutive `Groq HTTP 400 invalid-ranking` responses |
| Blocked PR | [PR #42 (`KAN-57` → `main`)](https://github.com/tqthienda1/AI-Travel-Planner/pull/42) |
| Red commit & blocked check | `0aaa6fb43537ea3145b33ce14698f0f7d9a03646` — [Eval run `50085099139`](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/50085099139/job/154415873552) failed on `d03 REPAIRS 2.099 s 0 stops`; `mergeStateStatus: BLOCKED` |
| Fixing commit (agent/provider only) | `2428c98056a44fe2b7d942f0ca6d3aecc9a3437b` — [`agent.ts`](../../apps/api/src/planner/agent.ts), [`provider.ts`](../../apps/api/src/planner/provider.ts), [`groq.test.ts`](../../apps/api/tests/groq.test.ts) |
| Green `Eval` run after fix | [Eval run `50086182985`](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/50086182985) (`PASS`, `1m12s`; `d03` recovered from one `400 invalid-ranking` to `200 OK` on the next call; 5/5 dev subset + 5/5 own subset including `o01`–`o05`, `0` violations, `100.0%` tool structure) |
| Green `CI` & security checks | [CI run `50086182961`](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/50086182961) (`lint`, `format-check`, `typecheck`, `test` PASS) and `GitGuardian Security Checks` PASS (`mergeStateStatus: CLEAN`) |

### Root cause & fix summary

Groq's server-side `strict: true` JSON schema validator on `openai/gpt-oss-20b` intermittently rejects ranking generations with HTTP 400 `json_validate_failed` (`invalid-ranking`). Previously, `propose` retried the exact same `strict: true` payload across all 3 attempts (`0`, `1`, `2`), burning the 2-repair budget.

The fix in `2428c98`:
- Keeps `strict: true`, `temperature: 0`, and `max_completion_tokens: 1800` on the initial attempt and on HTTP 200 Zod repair loops (preserving the `kan31.test.ts` contract).
- Sets `relaxed = true` only when `runModel` returns `undefined` (which occurs solely on HTTP 400 `json_validate_failed` in `provider.ts`), switching the subsequent repair attempt to `strict: false`, `temperature: 0.2`, `max_completion_tokens: 2400`, and `minItems: 8`, while server-side `ranking.safeParse` and `validatePlan` remain unchanged.

---

## 2. Live Public Deployment Signed-In Checks (17 December 2026, ICT)

Executed on [`https://ai-travel-planner-pa3-hcmus.onrender.com/chuyen-di`](https://ai-travel-planner-pa3-hcmus.onrender.com/chuyen-di) with a signed-in synthetic demo account (`1` member in group, `Lịch đã lưu = 0` before and after checks; no plan saved or shared).

| Check | Action & Inputs | Observed Result | Outcome |
| --- | --- | --- | --- |
| State & privacy (`POST /planner/state`) | Page load reload | HTTP `200`; keys `["member", "invite", "members", "saved"]`; `members[0]` keys `["cap", "member", "interests"]`; `saved.length = 0`; zero emails, `password` fields, or `gsk_` strings | Held |
| Cap setup (`POST /planner/cap`) | Set personal cap to `120,000` VND; select `Ẩm thực`, `Cà phê`, `Lịch sử` | HTTP `200`; UI displays `1 người · Trần 120.000 đ/người` and `Hạn mức thấp nhất: 120.000 đ` under a `600,000` VND group budget | Held |
| Live Groq proposal (`POST /planner/propose`) | Date `2026-12-27`, `09:00`–`17:00`, origin `p001`, group budget `600,000` VND | HTTP `200`; UI renders `Groq AI` badge and 12 suggested places; no email or `gsk_` in the 2048-byte response preview | Held |
| Confirmation & cap enforcement (`POST /planner/confirm`) | Pin `p001`, click **Xác nhận** | HTTP `200`, `confirmed: true`, `6` stops, `report.perPerson: [100000]` (within `120,000` cap, below `600,000` budget), `report.errors: []`, `warning: ""`, tools strictly `["get_profile", "get_weather", "search_places", "get_travel_time", "get_menu", "compute_cost", "validate_plan"]`, `Lịch đã lưu` stays `0` | Held |
| Invalid edit validation (`POST /planner/review`) | Change stop 1 start from `09:00` to `05:00`, click **Kiểm tra lại** | HTTP `200` with `errors: ["HOURS", "TRAVEL"]`; UI displays timing/travel rejection alert and disables **Lưu lịch trình**; `Lịch đã lưu` remains `0` | Held |

> [!NOTE]
> **Scope note:** The sandboxed browser runner (`webview_browser`) disables `page.evaluate`, so raw out-of-band `fetch()` tampering calls (`promotionalPosts`, pre-confirm `/planner/save`, `total: 0`, and over-cap `/planner/save`) and multi-account cross-member checks were not dispatched from the browser pane; those direct-request rules are verified in [`apps/api/tests/guardrails.test.ts`](../../apps/api/tests/guardrails.test.ts), [`apps/api/tests/human-gate.test.ts`](../../apps/api/tests/human-gate.test.ts), [`apps/api/tests/validator-save.test.ts`](../../apps/api/tests/validator-save.test.ts), and [`docs/evidence/KAN-60.md`](KAN-60.md). Furthermore, the signed-in deployment ran the latest `main` build (`61941b1` / `KAN-54`) prior to merging PR #42 (`2428c98`).
