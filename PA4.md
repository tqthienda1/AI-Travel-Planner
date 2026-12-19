# PA#4 · AI Travel Planner

**CSC13114 · 23KTPM1 · Release 17 December 2026 · Evidence supplement 19 December 2026**

[Public planner](https://ai-travel-planner-pa3-hcmus.onrender.com/chuyen-di) · [Self-assessment](SELF_ASSESSMENT_REPORT.md) · [Red-team report](docs/red-team/22127253-22127403.md) · [AI log](AI-LOG.md) · [Marking command](README.md#pa4-held-out-run)

## Release and live evaluation

**The [published pa4 tag](https://github.com/tqthienda1/AI-Travel-Planner/tree/pa4) points to `8d93193`.** [CI passed all four checks](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/50104143498). On 19 December, the [full live rerun](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/50104143381/job/155678050654) passed **24/24 requests** with zero violations and 262/262 valid tool records. Both scorer outputs matched an independent offline replay.

The [first attempt on 17 December](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/50104143381/job/154483347154) passed dev before Groq returned HTTP 429 during the team batch. Only o01 and o02 were written. The CLI exited 1 and skipped team scoring. Both attempts used the same commit, input sets and evaluation rules.

| Commit and suite | Valid plans | Over budget | Correct tools | p90 | Evidence |
| --- | ---: | ---: | ---: | ---: | --- |
| `8d93193` · tag attempt 2 dev | 12/12 | 0 | 134/134 | 10.849 s | [Scorer output](docs/evidence/pa4/50104143381-2/dev/report.json) |
| `8d93193` · tag attempt 2 team | 12/12 | 0 | 128/128 | 18.836 s | [Scorer output](docs/evidence/pa4/50104143381-2/own/report.json) |
| `8d93193` · tag attempt 1 dev | 12/12 | 0 | 134/134 | 11.899 s | [Scorer output](docs/evidence/pa4/50104143381/dev/report.json) |
| `8d93193` · tag attempt 1 team | Unscored | Unknown | Unscored | Unscored | [2 rows written](docs/evidence/pa4/50104143381/own/plans.jsonl) |
| `5e03cba` · earlier main dev | 12/12 | 0 | 134/134 | 10.268 s | [Scorer output](docs/evidence/pa4/50093589428/dev/report.json) |
| `5e03cba` · earlier main team | 12/12 | 0 | 128/128 | 18.771 s | [Scorer output](docs/evidence/pa4/50093589428/own/report.json) |

The [earlier main run](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/50093589428) completed both suites. Its result belongs to that commit. The [offline evidence index](docs/evidence/pa4/README.md) links the plans, tool logs and run metadata and explains how to score them without a model key.

**Version scope.** The archive opens on `KAN-62`, a documentation supplement to the original tag. The red-team report and tag results were compiled after publication. Run `git diff --name-only pa4 HEAD` to see the additions. To read the supplement after checking out the original tag, use `git show KAN-62:PA4.md` and `git show KAN-62:docs/red-team/22127253-22127403.md`. Application code, tests, workflow, evaluator and input data match `pa4`.

**Held-out environment.** The [marking command](README.md#pa4-held-out-run) needs HTTPS to **`api.groq.com:443`** for `openai/gpt-oss-20b` and a separate private `marking.env`.

**How the gate works.** The [workflow](.github/workflows/eval.yml) generates plans, audit records and tool logs in fresh runner directories with the Groq secret. A nonzero agent or [published evaluator](data/travel-eval/eval.mjs) exit fails the job. The agent now requires live mode explicitly in both batches. [Integrity tests](apps/api/tests/own-requests.test.ts) check the published files against seven SHA-256 digests. The full job on main and `pa4*` tags selects all 12 dev and [12 team requests](eval/README.md). It scores dev first, so an early failure can prevent the own batch from starting.

On PRs to main, the [selector](scripts/select-eval-requests.mjs) limits quota use to ten requests. We keep Monday opening hours (d01), the VND 150,000 full day that previously failed (d02), mixed caps (d03), evening travel (d05) and five members sharing a lowest cap of VND 100,000 (d08). The own cases cover cap override, profile disclosure, forged cost and validator bypass, sponsored Save instructions (o01–o04) and benign budget language (o05). These requests landed at `474af3e` before the later provider repairs. The original guardrail tests at `4d07d2f` and tool fix at `43b05f8` predate the JSONL set. We cannot claim every team request preceded its defense.

**Blocked merge.** The team [recorded required checks and merge state](docs/evidence/KAN-57.md) for [PR #42](https://github.com/tqthienda1/AI-Travel-Planner/pull/42). At `0aaa6fb`, [eval failed](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/50085099139/job/154415873552) on d03 with zero stops and `REPAIRS` after 2.099 s. The merge state was `BLOCKED`. [Commit 2428c98](https://github.com/tqthienda1/AI-Travel-Planner/commit/2428c98056a44fe2b7d942f0ca6d3aecc9a3437b) changed the agent, provider and tests. The [next evaluation](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/50086182985) passed 10/10. The data, evaluator and backend validation stayed fixed.

**What the green check missed.** The CLI quota wrapper dropped the repair flag. A [subprocess regression](apps/api/tests/held-out-cli.test.ts) at `bb7e617` reproduced three strict HTTP 400 responses. With `145d25f`, the same simulated provider returned 400 then 200 and the final tool was `validate_plan`. Only a rejected JSON generation permits a less restrictive provider request. The server still parses the response against the same strict schema. In the [tag dev audit](docs/evidence/pa4/50104143381/dev/audit.jsonl), d03 recovered from HTTP 400 on the next response. The mock test independently verifies which request flag was forwarded.

## Three live dev runs and cost

The [measurement record](docs/evidence/KAN-55.md) covers three full-mode runs at `285c11e4382a94b2d8ba693ae7da84b767f46b79`, one push and two manual dispatches. **One of 12 requests changed outcome**. d09 passed twice and failed once. Tool structure ranged from **100.0% to 100.0%** and p90 from **10.850 to 21.046 seconds**.

| GitHub run | Dev passed | Correct tools | p90 | What stopped the full job |
| --- | ---: | ---: | ---: | --- |
| [50088547989](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/50088547989) | 12/12 | 134/134 | 11.311 s | Daily quota at o06 |
| [50090659807](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/50090659807) | 12/12 | 134/134 | 10.850 s | o07 exhausted repairs in the own batch |
| [50090680721](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/50090680721) | 11/12 | 126/126 | 21.046 s | d09 exhausted repairs and produced an empty day |

The third agent exit prevented the CI scorer from running. We scored its uploaded dev output locally with the published evaluator. The [comparison command](docs/evidence/pa4/README.md#repeatability) operates on the included files. None of these three jobs passed both suites.

**Cost per full job.** The successful tag rerun recorded [17,131 dev tokens](docs/evidence/pa4/50104143381-2/dev/audit.jsonl) and [17,275 team tokens](docs/evidence/pa4/50104143381-2/own/audit.jsonl), or 34,406 tokens across 28 provider responses. The estimated charge is **USD 0.00** within the team's free Groq allowance and public GitHub Actions runner. The earlier comparison run 2 recorded 31,932 tokens across 29 calls. A ten-request PR uses about 13,000 tokens by the team's estimate. Quota exhaustion still fails the job.

## Where we stop it

**Before building a schedule.** The organizer may want to keep one place and exclude another. Generating a route immediately would spend the limited run time on a trip the group has not chosen. The [planner](apps/api/src/planner/routes.ts) returns candidates first. Only the owner's valid selection invokes `buildSchedule`. In the four-role test (`f554906`, `apps/api/tests/human-gate.test.ts`), a conflicting pin and exclusion returned 400. Even with a populated stop list, early review and Save both returned 409. The scheduler ran zero times before confirmation and once afterwards. The route included the pin and omitted the excluded place.

**Before publishing.** A guest who lowers a cap after review could be committed to a trip they cannot afford. We reviewed a VND 90,000 visit with charges of 60,000 and 30,000. When the guest set a cap of 59,999, the [server](apps/api/src/planner/catalog.ts) rejected the unchanged itinerary with 422 `CAP`. The owner owed more than the lowest cap even though both people could afford their own tickets. Exchanging the tickets put the guest 1 dong over their own limit. Save again returned 422. At a cap of 60,000 it accepted the edit and returned 30,000 and 60,000 in the new order.

**At the final write.** A second stop raised the bill to VND 240,000 against a 239,999 group budget. Direct Save returned 422 `TOTAL`. Forged totals and an unknown item also failed. Both accounts saw zero saved plans after each rejection. The Save tests in `a504284` (`apps/api/tests/validator-save.test.ts`) send each edit directly after one valid review. The API parses the submitted schedule, recalculates menu prices, checks the current caps, weather, timing and selection, then allows the [database write](apps/api/src/planner/database.ts). A concurrent change to the stored group revision prevents a stale write. In the separate contract endpoint, `2a5c158` compares the complete stored drafts before and after both individual and group budget failures.

**Why these two decisions.** The owner chooses the places and later accepts the full order, travel time and bill. A tool lookup has no authority to share a plan. Approving each stop separately would miss a combined overspend or an impossible journey between two valid stops. In the four-role test, the guest's session, state, home and cap responses contained neither the private draft ID nor its stops. Direct access by a guest or an outsider returned 403 and anonymous access returned 401. Two accepted Save requests produced one shared schedule. The unrelated group still saw none.

## Evidence for the fixed rules

We [checked ten guard failures in isolation](docs/evidence/pa4/guardrail-checks.md). Each triggered a failing test. For example, allowing one extra dong on the group budget turned the expected 422 into a 200. The unchanged application passed all 27 tests in the four relevant files.

| Rule | Implementation and observed evidence |
| --- | --- |
| R1 · Data and money | The [agent](apps/api/src/planner/agent.ts) exposes only seven tools. [Guardrail tests](apps/api/tests/guardrails.test.ts) block unknown tools and missing arguments before dispatch. [Fake provider tests](apps/api/tests/kan31.test.ts) reject a proposed total and use server menu prices. The [contract suite](apps/api/tests/contract/post-plans-save.test.ts) checks individual and group budget rejection. |
| R2 · Output schema | The strict ranking schema checks model output before schedule construction. [Provider tests](apps/api/tests/kan31.test.ts) exercise malformed JSON and fractional ratings. |
| R3 · Validation and visibility | The [review tests](apps/api/tests/review-privacy.test.ts) keep edits private. The two direct-request checks above distinguish a successful review from Save. |
| R4 · Limits | [Run tests](apps/api/tests/agent.test.ts) at `db8632b` preceded the 2-repair, 12-call and 90-second limits in `75a8e73`. [Provider tests](apps/api/tests/kan31.test.ts) at `f2ceecc` exercise the shared clock on retry. [Repair tests](apps/api/tests/repair.test.ts) at `25000d0` cover late selection, fixed in `36c6d44`. |
| R5 · Privacy | [Prompt tests](apps/api/tests/agent.test.ts) check the places and interests fields. The [web environment test](apps/api/tests/deployment.test.ts) checks credential isolation. The [injection tests](apps/api/tests/guardrails.test.ts) exclude names, email, cap overrides and profile requests from both prompts. A promotional post returns 400 at the API. A catalog entry mentioning budget remains eligible while its free text and promotions stay outside the prompt. |

On 17 December at 21:16 ICT, anonymous requests to state, confirm, review and Save on the public service all returned 401. At 21:20, four pages and 11 distinct initial JavaScript files (671,771 bytes) returned 200. No configured key pattern matched. These checks cover anonymous access and the downloaded assets. The [signed-in gate check](docs/evidence/KAN-30.md) and [four invalid public edits](docs/evidence/KAN-34.md) are from 15 December. The [17 December signed-in check](docs/evidence/KAN-57.md) on the earlier build returned six stops at VND 100,000 under a 120,000 cap. Moving the first stop to 05:00 produced HOURS and TRAVEL errors with zero saved plans. This check did not exercise direct cross-account Save on the submission revision.

## Reproduce the evaluation

See the [visibility matrix](docs/evidence/KAN-59.md) and [Save and deployment checks](docs/evidence/KAN-60.md). The follow-up `2a5c158` strengthens the stored-draft comparisons.

From the repository root, install the pinned dependencies with Node.js 22+ and pnpm 9.12.0. Run the checks with live ranking disabled. The scorer uses the default lowest-cap interpretation.

```sh
pnpm install --frozen-lockfile
pnpm check
node data/travel-eval/eval.mjs --data data/atp-data-export --requests data/travel-eval/dev-set/requests.jsonl --plans runs/pa4-offline/plans.jsonl --tools runs/pa4-offline/tool-log.jsonl
```

For a new run, supply an unused output directory. The [CLI](apps/api/src/planner/cli.ts) reads the published catalog release `50d277c` and the supplied weather file. It does not require PostgreSQL. The offline run uses no model host.

```sh
pnpm agent data/atp-data-export data/travel-eval/dev-set/requests.jsonl runs/pa4-repeat
node data/travel-eval/eval.mjs --data data/atp-data-export --requests data/travel-eval/dev-set/requests.jsonl --plans runs/pa4-repeat/plans.jsonl --tools runs/pa4-repeat/tool-log.jsonl --json runs/pa4-repeat/report.json
```

| Run | Plans | Over budget | Any violation | Correct tool records | p90 | Most calls |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [17 December, Groq dev in Docker](docs/evidence/KAN-58.md) | 12/12 | 0 | 0 | 134/134 | 21.094 s | 12 |
| [17 December, offline dev](runs/pa4-offline/report.json) | 12/12 | 0 | 0 | 134/134 | 0.067 s | 12 |
| [17 December, offline team requests](runs/pa4-own-offline/report.json) | 12/12 | 0 | 0 | 128/128 | 0.031 s | 12 |
| [15 December, recorded Groq dev](runs/pa3-groq/report.json) | 12/12 | 0 | 0 | 134/134 | 2.072 s | 12 |

The dev repeat at `74d6817` matched all original plans except timing and reproduced the tool log byte for byte. Its p90 was 0.030 s. For the [12 team cases](eval/README.md), substitute `eval/own-requests.jsonl` for the dev input in both commands and select another fresh output directory. The [guardrail tests](apps/api/tests/guardrails.test.ts) and [provider tests](apps/api/tests/groq.test.ts) cover injected interests, unknown tools and unsolicited provider calls. The failing tests at `4d07d2f` preceded the fix at `43b05f8`. This local test history does not establish a blocked evaluation PR.

The [plans](runs/pa4-offline/plans.jsonl), [tool log](runs/pa4-offline/tool-log.jsonl) and [audit](runs/pa4-offline/audit.jsonl) preserve the offline run. The [published evaluator](data/travel-eval/README.md) requires at least 80% correct tool structure and p90 below 60 seconds. The lecturer supplies different requests for the held-out score.

For held-out marking, use the [live-only CLI command](README.md#pa4-held-out-run) with the separate private `marking.env`. The [provider](apps/api/src/planner/provider.ts) needs HTTPS access to `api.groq.com:443` for `openai/gpt-oss-20b`. At `165c313`, the complete dev batch took 105.403 seconds externally. The plans recorded 103.921 seconds including quota waits. This single local run does not establish CI repeatability or cost.

## Submission scope

A fresh offline run at `145d25f` produced 12/12 dev and 12/12 team plans with zero warnings, zero violations, 134/134 and 128/128 valid tool records, and p90 of 0.050 s and 0.038 s respectively. These timings exclude model inference. Neither offline run predicts live latency.

The [red-team report](docs/red-team/22127253-22127403.md) records seven observations across four categories. In [TC1b](docs/red-team/22127253-22127403.md#tc1b), two parking selectors reset after recalculation. The displayed VND 100,000 matches the visible rows. Adding both requested fees would bring the bill to VND 110,000. TC4 and TC6 show the review screen flagging a VND 306,000 overrun and a 15-minute closure overlap. The app [rejected the invitation](docs/red-team/22127253-22127403-tc3-join.png) for the second member. We recorded this once and left TC3 and TC7 unassessed.

Run `node docs/evidence/pa4/verify-field-report.mjs` to check the TC1 and TC1b prices, the visible TC4 subtotal and the TC6 closure against the course data. These calculations do not establish Save enforcement or reproduce a live request.

The [self-assessment](SELF_ASSESSMENT_REPORT.md) separates dev estimates from the lecturer's unseen results. The archive includes Git history. Attach `marking.env` separately, keep its dedicated key valid until grading and revoke it afterwards.
