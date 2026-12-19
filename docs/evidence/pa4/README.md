# PA4 evaluation evidence

These are historical GitHub Actions outputs. The [live workflow](../../../.github/workflows/eval.yml) generates new files in the runner's temporary directory. It never reads plans from this archive.

## Provenance

The [run manifest](runs.json) records the GitHub run IDs, commits, event types, conclusions, archive hashes and file hashes retrieved on 19 December 2026. It also records the required status checks returned for `main` that day. Each directory uses its GitHub run ID. The suffix `-2` identifies the second attempt of the tag run.

| Run | Revision | Dev | Team requests |
| --- | --- | --- | --- |
| [50104143381 · attempt 2](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/50104143381/job/155678050654) | `8d93193` · pa4 | [12/12](50104143381-2/dev/report.json) | [12/12](50104143381-2/own/report.json) |
| [50104143381 · attempt 1](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/50104143381/job/154483347154) | `8d93193` · pa4 | [12/12](50104143381/dev/report.json) | [2 rows](50104143381/own/plans.jsonl) before HTTP 429, unscored |
| [50093589428](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/50093589428) | `5e03cba` · main | [12/12](50093589428/dev/report.json) | [12/12](50093589428/own/report.json) |
| [50088547989](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/50088547989) | `285c11e` · push | [12/12](50088547989/dev/report.json) | [5 rows](50088547989/own/plans.jsonl), unscored |
| [50090659807](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/50090659807) | `285c11e` · manual | [12/12](50090659807/dev/report.json) | [11/12](50090659807/own/report.json) on local replay, o07 had two empty days |
| [50090680721](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/50090680721) | `285c11e` · manual | [11/12](50090680721/dev/report.json) on local replay, d09 had an empty day | Did not start |

We copied the original `plans.jsonl`, `tool-log.jsonl` and available CI reports byte for byte. The two reports marked as local replays were generated with the published evaluator after the agent exited nonzero. Each one fails with `EMPTY_DAY`. Their hashes are therefore absent from the manifest's original file list. The audit extracts retain only request IDs, HTTP statuses and reported token counts. They omit prompts, headers and model content. Usage totals cover written rows only.

## Offline scoring

From the repository root, run the following commands with Node.js 22+. They need neither a model key nor PostgreSQL. Both use the complete outputs from the second attempt on the published tag.

```sh
node data/travel-eval/eval.mjs --data data/atp-data-export --requests data/travel-eval/dev-set/requests.jsonl --plans docs/evidence/pa4/50104143381-2/dev/plans.jsonl --tools docs/evidence/pa4/50104143381-2/dev/tool-log.jsonl
node data/travel-eval/eval.mjs --data data/atp-data-export --requests eval/own-requests.jsonl --plans docs/evidence/pa4/50104143381-2/own/plans.jsonl --tools docs/evidence/pa4/50104143381-2/own/tool-log.jsonl
```

The expected p90 values are 10.849 s and 18.836 s respectively. The evaluator reads the recorded durations. Replaying it checks scoring and structure without measuring a new inference time.

## Repeatability

```sh
node scripts/compare-eval-runs.mjs --run docs/evidence/pa4/50088547989/dev --run docs/evidence/pa4/50090659807/dev --run docs/evidence/pa4/50090680721/dev
```

Only d09 changes outcome. Correct tool structure stays at 100%, p90 ranges from 10.850 to 21.046 seconds and the mean reported dev usage is 16,699 tokens. The [measurement notes](../KAN-55.md) break down cost and failures.
