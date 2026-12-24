# A rejected ranking exhausted both repairs

## Summary

On 17 December 2026, a live ranking request failed three times in the main evaluation and produced no stops for one case. The required evaluation then blocked PR #42 on another case. Changing how the provider handled a specific schema rejection allowed the next evaluation to pass while the application's validation stayed in force.

## Impact

Two recorded evaluation cases failed across two runs, d02 on main and d03 on the PR. The team could not merge the failing revision. The first failed run's last update and the successful run's last update were 14 minutes 21 seconds apart. That interval measures CI recovery. Production availability and the number of affected live users were not measured. Neither failed evaluation published a schedule to a group. Both produced zero stops and ran outside the group Save path.

## Timeline

All times are ICT (UTC+7), 17 December 2026. GitHub run times below use created_at and updated_at. Git times use the recorded commit timestamps.

| Time | Evidence |
| --- | --- |
| 22:01:32 | [Main merged PR #37](https://github.com/tqthienda1/AI-Travel-Planner/commit/61941b1d9055941563b7cebc05e1f58f6d42f9d7). |
| 22:01:36–22:03:40 | [Main evaluation](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/50082887600) failed. The [incident record](../evidence/KAN-57.md) identifies three HTTP 400 responses on d02. |
| 22:11:36 | [First change](https://github.com/tqthienda1/AI-Travel-Planner/commit/0aaa6fb43537ea3145b33ce14698f0f7d9a03646) varied generation settings and minimum list size. |
| 22:11:46–22:12:29 | [PR evaluation](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/50085099139/job/154415873552) still failed on d03 with REPAIRS in 2.099 seconds. |
| 22:16:36 | [Provider repair change](https://github.com/tqthienda1/AI-Travel-Planner/commit/2428c98056a44fe2b7d942f0ca6d3aecc9a3437b) changed the retry after a schema rejection. |
| 22:16:46–22:18:01 | [Evaluation on the fix](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/50086182985) passed. |
| 22:27:36 | [PR #42](https://github.com/tqthienda1/AI-Travel-Planner/pull/42) merged as [285c11e](https://github.com/tqthienda1/AI-Travel-Planner/commit/285c11e). |

## Detection

The required evaluation started four seconds after the merge. Its failure was recorded within 2 minutes 8 seconds of the merge. Human acknowledgement time is unknown. A latency-only C3 alert could miss a fast failure such as d03. A production alert should count exhausted repairs by run ID and compare them with started runs. It would need CI events separately to detect this particular failure. There is no evidence that C3 paged anyone here.

## Root cause

Groq rejected generated ranking JSON against its strict schema before the application received a usable ranking. Each repeated strict request could hit the same rejection. Varying sampling and response length alone left that failure mechanism in place. After the initial call and two repairs, the run stopped with REPAIRS. The provider's internal reason for generating nonconforming output is unknown.

## Fix and verification

[2428c98](https://github.com/tqthienda1/AI-Travel-Planner/commit/2428c98056a44fe2b7d942f0ca6d3aecc9a3437b) keeps the first request strict and relaxes the provider setting on repair after HTTP 400 json_validate_failed. The application still checks model output and validates plans before Save. The repair budget stayed at two. The [recorded run](../evidence/KAN-57.md) shows d03 recovering from 400 to 200, ten passing cases and zero violations. The passing subset alone cannot establish a production error rate.

On 24 December the offline verification command was `pnpm exec vitest run apps/api/tests/groq.test.ts apps/api/tests/review-privacy.test.ts`. All 15 tests passed. The suite checks provider request settings, failure handling and the group publication boundary without calling a live model.

## Follow-up

| Owner | Status | Action |
| --- | --- | --- |
| Thiện (CI owner) | Done | [Added regression assertions](../../apps/api/tests/groq.test.ts) for strict first requests, repaired requests and error classification. This detects a repeated strict retry locally before the live evaluation. |
| Thịnh | Done | Verified the three run conclusions against their commit SHAs and reran the offline regression suites for this report. |
| Thiện, proposed for C3 | Open | Distinguish exhausted repairs from recovered rejections in monitoring. Confirm the signal with a synthetic failure before claiming coverage. No production alert change is claimed. |
