# Guardrail test sensitivity · 19 December 2026

We checked whether the team's tests detect a broken guard, using the application and tests at `pa4` (`8d93193`). All ten isolated changes made the selected test fail. All 27 tests across the four files passed again on the unmodified application.

## Method

On Windows with Node.js 24.19.0 and Vitest 2.1.9 we ran one test per process with live model access disabled. A temporary Vitest configuration used a Vite pre-transform to change one condition in memory for that process only. Tests, source files, the published scorer and datasets stayed unchanged on disk. We used the agent fakes and in-memory Fastify sessions from the existing tests. No deployment was contacted.

The table records each change and its observed failure. A timeout or unexpected HTTP error is reported separately from a successful invalid write.

| Test file | Change in the isolated process | Observed result |
| --- | --- | --- |
| [agent](../../../apps/api/tests/agent.test.ts) | Permit one more repair | Four model attempts instead of three |
| [agent](../../../apps/api/tests/agent.test.ts) | Permit a thirteenth tool call | The callback ran 13 times instead of 12 |
| [agent](../../../apps/api/tests/agent.test.ts) | Move the deadline from 90,000 to 90,001 ms | At 90,000 ms of simulated time the stalled call was still pending. Vitest timed out after 5,000 ms of real time. |
| [guardrails](../../../apps/api/tests/guardrails.test.ts) | Omit argument validation for tool calls | The incomplete call returned the callback value 7 instead of being rejected |
| [agent](../../../apps/api/tests/agent.test.ts) | Remove strict rejection of extra ranking fields | A model-supplied total triggered zero repairs instead of one |
| [guardrails](../../../apps/api/tests/guardrails.test.ts) | Forward unrestricted interest text | The captured model input differed from the approved catalog tags |
| [human gate](../../../apps/api/tests/human-gate.test.ts) | Remove the place-confirmation check | Early access returned 500 instead of 409. The test caught the missing check. No successful publication was observed. |
| [validator Save](../../../apps/api/tests/validator-save.test.ts) | Ignore the final validation errors at Save | The test received 200 instead of 422 |
| [validator Save](../../../apps/api/tests/validator-save.test.ts) | Compare with the highest member cap | The lowest-cap case returned 200 instead of 422 |
| [validator Save](../../../apps/api/tests/validator-save.test.ts) | Allow one extra dong on the group total | The VND 240,000 plan against VND 239,999 returned 200 instead of 422 |

## Repeat the unmodified checks

From the root after installing the pinned dependencies, run the four suites and confirm that the executable files still match the published tag.

```sh
pnpm exec vitest run apps/api/tests/agent.test.ts apps/api/tests/guardrails.test.ts apps/api/tests/human-gate.test.ts apps/api/tests/validator-save.test.ts
git diff --exit-code pa4 HEAD -- apps packages scripts tests eval data .github
```

The full local `pnpm check` completed in 110 seconds with two Vitest workers, 210 workspace tests and 24 scanner regressions. The measurements above concern our own application. They contribute no cases to the report on the assigned team.
