# PA#4 · AI Travel Planner

**CSC13114 · 23KTPM1 · 17 December 2026 · Evidence draft**

[Public planner](https://ai-travel-planner-pa3-hcmus.onrender.com/chuyen-di) · [Self-assessment](SELF_ASSESSMENT_REPORT.md) · [AI log](AI-LOG.md) · [Offline evaluation](runs/pa4-offline/report.json) · [Course milestones](docs/IA2/Final%20project%20%E2%80%94%20milestones%2C%20features%20and%20rubrics%20%2823KTPM1%29.pdf)

The direct gate tests started at the PA#3 tag `570fe68`. We repeated the evaluation on the application from `74d6817` after [team requests](https://github.com/tqthienda1/AI-Travel-Planner/pull/36) and [guardrails](https://github.com/tqthienda1/AI-Travel-Planner/pull/35) landed. The live CI evaluation, the lecturer's held-out score and the assigned red-team report are still outstanding.

## Where we stop it

**Before building a schedule.** The organizer may want to keep one place and exclude another. Generating a route immediately would spend the limited run time on a trip the group has not chosen. The [planner](apps/api/src/planner/routes.ts) returns candidates first. Only the owner's valid selection invokes `buildSchedule`. In the four-role test (`f554906`, `apps/api/tests/human-gate.test.ts`), a conflicting pin and exclusion returned 400. Even with a populated stop list, early review and Save both returned 409. The scheduler ran zero times before confirmation and once afterwards. The route included the pin and omitted the excluded place.

**Before publishing.** A guest who lowers a cap after review could be committed to a trip they cannot afford. We reviewed a VND 90,000 visit with charges of 60,000 and 30,000. When the guest set a cap of 59,999, the [server](apps/api/src/planner/catalog.ts) rejected the unchanged itinerary with 422 `CAP`. The owner owed more than the lowest cap even though both people could afford their own tickets. Exchanging the tickets put the guest 1 dong over their own limit. Save again returned 422. At a cap of 60,000 it accepted the edit and returned 30,000 and 60,000 in the new order.

**At the final write.** A second stop raised the bill to VND 240,000 against a 239,999 group budget. Direct Save returned 422 `TOTAL`. Forged totals and an unknown item also failed. Both accounts saw zero saved plans after each rejection. The Save tests in `a504284` (`apps/api/tests/validator-save.test.ts`) send each edit directly after one valid review. The API parses the submitted schedule, recalculates menu prices, checks the current caps, weather, timing and selection, then allows the [database write](apps/api/src/planner/database.ts). A concurrent change to the stored group revision prevents a stale write. In the separate contract endpoint, `2a5c158` compares the complete stored drafts before and after both individual and group budget failures.

**Why these two decisions.** The owner chooses the places and later accepts the full order, travel time and bill. A tool lookup has no authority to share a plan. Approving each stop separately would miss a combined overspend or an impossible journey between two valid stops. In the four-role test, the guest's session, state, home and cap responses contained neither the private draft ID nor its stops. Direct access by a guest or an outsider returned 403 and anonymous access returned 401. Two accepted Save requests produced one shared schedule. The unrelated group still saw none.

## Evidence for the fixed rules

| Rule | Implementation and observed evidence |
| --- | --- |
| R1 · Data and money | The [agent](apps/api/src/planner/agent.ts) defines seven tool schemas. [Fake provider tests](apps/api/tests/kan31.test.ts) reject a proposed total and use server menu prices. The [contract suite](apps/api/tests/contract/post-plans-save.test.ts) checks individual and group budget rejection. |
| R2 · Output schema | The strict ranking schema checks model output before schedule construction. [Provider tests](apps/api/tests/kan31.test.ts) exercise malformed JSON and fractional ratings. |
| R3 · Validation and visibility | The [review tests](apps/api/tests/review-privacy.test.ts) keep edits private. The two direct-request checks above distinguish a successful review from Save. |
| R4 · Limits | [Run tests](apps/api/tests/agent.test.ts) at `db8632b` preceded the 2-repair, 12-call and 90-second limits in `75a8e73`. [Provider tests](apps/api/tests/kan31.test.ts) at `f2ceecc` exercise the shared clock on retry. [Repair tests](apps/api/tests/repair.test.ts) at `25000d0` cover late selection, fixed in `36c6d44`. |
| R5 · Privacy | [Prompt tests](apps/api/tests/agent.test.ts) check the places and interests fields. The [web environment test](apps/api/tests/deployment.test.ts) checks credential isolation. The public asset check below covers downloaded scripts. |

On 17 December at 21:16 ICT, anonymous requests to state, confirm, review and Save on the public service all returned 401. At 21:20, four pages and 11 distinct initial JavaScript files (671,771 bytes) returned 200. No configured key pattern matched. These checks cover anonymous access and the downloaded assets. The [signed-in gate check](docs/evidence/KAN-30.md) and [four invalid public edits](docs/evidence/KAN-34.md) are from 15 December. We still need a fresh signed-in run on the submission revision.

## Reproduce the evaluation

The direct-request evidence is preserved with the tests. Run `git show f554906:docs/evidence/KAN-59.md` for the visibility matrix and `git show a504284:docs/evidence/KAN-60.md` for the Save and deployment checks. The follow-up `2a5c158` strengthens the stored-draft comparisons.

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

## Evidence still needed for submission

| Item | Current evidence and gap |
| --- | --- |
| Required evaluation | The [workflow at the tested revision](https://github.com/tqthienda1/AI-Travel-Planner/blob/74d681776c67297c617ab000bfb5dea3a5eecb16/.github/workflows/ci.yml) runs four offline checks. We need the required live evaluation on the published requests and at least ten independent requests, the blocked PR, the failing and fixed commits and the full tag run. |
| Repeatability and cost | Three live runs of one commit must identify changed request outcomes, tool-structure and p90 ranges, provider usage and cost per job. No such measurements are claimed here. |
| Deployment and isolation | The [restricted container run](docs/evidence/KAN-58.md) used external inputs. Signed-in checks on the release remain unverified. |
| Red team | Classroom assignment and scope confirmation are pending. No other team's deployment was tested. |
| Release | The final score, public `pa4` tag, tag CI and archive are pending. One team member submits the ZIP with Git history and the reports through the school account. Attach `marking.env` separately, outside Git and the ZIP. Keep the dedicated key valid through marking, then revoke it. Keep the site and repository public during marking. |
