# KAN-55 · 3-Run Eval Repeatability & CI Job Cost

## Overview

We compared three full-mode jobs that produced all 12 dev rows at commit `285c11e4382a94b2d8ba693ae7da84b767f46b79` on GitHub Actions. The [run metadata](pa4/runs.json) identifies one push and two manual dispatches. The model was Groq Free Plan `openai/gpt-oss-20b`. We used the unmodified [published scorer](../../data/travel-eval/eval.mjs).

Because `Run 3` stopped in `cli.ts` on `d09` (`REPAIRS`) before the CI `eval.mjs` step ran, its uploaded `dev/` artifact (`plans.jsonl`, `tool-log.jsonl`, `audit.jsonl`) was scored locally with the unmodified `eval.mjs` and compared across all three runs using [`scripts/compare-eval-runs.mjs`](../../scripts/compare-eval-runs.mjs).

## 3-Run Summary (12 Published Dev Requests, Commit `285c11e`)

| Metric | Result |
| --- | --- |
| Commit SHA | `285c11e4382a94b2d8ba693ae7da84b767f46b79` |
| Requests changed between pass and fail | **1** (`d09` — passed in Runs 1 & 2, failed `REPAIRS` / `EMPTY_DAY` in Run 3) |
| Tool-structure rate (lowest – highest) | **100.0% – 100.0%** (`126/126` to `134/134`) |
| `p90` latency (lowest – highest) | **10.85 s – 21.046 s** |
| Average dev tokens per run | **16,699 tokens** (`14`–`16` model calls) |
| Cost of one CI run | **USD 0.00** (verified Groq Free Plan `openai/gpt-oss-20b` + GitHub Actions public repo runner) |

### Per-Run Breakdown

| Run | GitHub Actions Run | Dev Pass | Violations | Tool Structure | `p90` | Slowest | Model Calls | Tokens (Prompt + Completion) | Notes |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: | --- |
| Run 1 | [`50088547989`](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/50088547989) | `12/12` (`PASS`) | `0` | `100.0% (134/134)` | `11.311 s` | `16.619 s` | `14` | `17,081` (`11,936 + 5,145`) | Own batch stopped at `o06` on prior key's daily quota (`429`) |
| Run 2 | [`50090659807`](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/50090659807) | `12/12` (`PASS`) | `0` | `100.0% (134/134)` | `10.85 s` | `17.165 s` | `14` | `17,074` (`11,936 + 5,138`) | Full own batch ran `o01`–`o12` (`15` calls, `14,858` tokens; `o07 REPAIRS`) |
| Run 3 | [`50090680721`](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/50090680721) | `11/12` (`FAIL`) | `1` (`d09 EMPTY_DAY`) | `100.0% (126/126)` | `21.046 s` | `23.693 s` | `16` | `15,942` (`11,168 + 4,774`) | `d09` exhausted 2 repair rounds (`400 invalid-ranking` x3) |

### Full CI Job Cost Detail

- **Full `mode=full` job (24 requests: 12 dev + 12 own, Run 2 `50090659807`):**
  - Dev batch: `17,074` tokens (`11,936` prompt + `5,138` completion, `14` calls)
  - Own batch: `14,858` tokens (`10,529` prompt + `4,329` completion, `15` calls)
  - **Total:** **`31,932` tokens** (`22,465` prompt + `9,467` completion, `29` calls) → **USD 0.00** within the Groq Free Plan (`openai/gpt-oss-20b`: `200,000` TPD, `8,000` TPM, `1,000` RPD) on public GitHub Actions Linux runners (`$0.00`).
- **PR `mode=subset` job (10 requests: `d01, d02, d03, d05, d08` + `o01`–`o05`):** ~`13,000` tokens (~`1m5s`–`1m12s` wall time) → **USD 0.00**.

## Reproducing the Comparison

```sh
node scripts/compare-eval-runs.mjs --run docs/evidence/pa4/50088547989/dev --run docs/evidence/pa4/50090659807/dev --run docs/evidence/pa4/50090680721/dev
```

Offline fixture regressions covering both stable (0 flips) and single-request flip (`changedRequests: 1`) cases live in [`apps/api/tests/compare-eval-runs.test.ts`](../../apps/api/tests/compare-eval-runs.test.ts).
