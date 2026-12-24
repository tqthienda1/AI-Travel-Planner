# AI assistance log

## KAN-75 · PA5 release dossier, self-assessment and submission archive · 24 December 2026

**Tool.** Antigravity assistant integrated Thịnh's draft PR #53 with `main` (`4075093`), finalized [PA5.md](PA5.md) and [SELF_ASSESSMENT_REPORT.md](SELF_ASSESSMENT_REPORT.md) with live C1–C6 evidence and the team's Google Drive walkthrough folder link, verified checks, tagged `pa5`, and packaged the submission ZIP (with gitignored `ACCESS.md` copied only into the staged archive).

**Rejected.** Avoided claiming `15/15` on C4 because the measured median ratio (`0.730797`) exceeds the `0.5` target (claimed `12/15`); kept `ACCESS.md` outside Git and excluded `node_modules`, `.next`, and local `.env` files from the ZIP.

## KAN-74 · PA5 synthesis, live deployment checks and measured model cost · 24 December 2026

**Tools & scope.** Synthesized across PA5 milestones using Antigravity assistant (observability, release prep, Render CLI/API verification), OpenAI Codex (manual mode, shared edits, stop reports, visits, community, C4 measurement kit, C5 post-mortem), GitHub Actions (`CI` + live Groq `Eval`), and Render Free + Neon PostgreSQL 17.

**PA5 coverage summary.**
- **Remaining scope (C2):** F1–F2 (`KAN-66`, PR #48, map recovery PR #56), F4–F7 manual mode (`KAN-65`, PR #45), F3/F8 concurrent shared edits (`KAN-68`, PR #46), F9 stop reports linked to saved run IDs (`KAN-71`, PR #47), F10 community & ad moderation (`KAN-69`, PR #50).
- **Release & rollback (C1):** `KAN-70` (PR #54) deployed to `https://ai-travel-planner-pa3-hcmus.onrender.com` (`dep-dcmiodoae00c73dhkbcg`, commit `f2f20d6883c44995ac8aba318c56ecb0a95cc998`). Verified `GET /version`, four dedicated grading roles (`member1`, `member2` in shared group, `business`, `admin`), and gitignored `ACCESS.md`. See [KAN-70.md](docs/PA5/KAN-70.md).
- **Observability, SLOs & alert (C3):** `KAN-64` (PR #51) and `KAN-67` (PR #52) live at `/quan-sat` (`401`/`403`/`200` auth checks, zero paid services). All three SLOs pass (`p90: 1478 ms <= 30000 ms`, `tool schema: 100% >= 99%`, `exhausted repair: 0.00% < 5%`). Live 90 s clock drill (`runId: d422b45d-658f-4990-b6d5-2dc60763c79f`) fired persisted alert `f6a21f75-5990-4fcf-a79a-5bfdd222b8f6` (`limit_stopped`, `2026-12-24T14:32:38.653Z`), matching Render log `8ff24043-ceaf-4ca6-bc51-921869bf5353` (`2026-12-24T14:32:38.659834582Z`). See [KAN-67.md](docs/PA5/KAN-67.md).
- **Manual vs Agent (C4):** `KAN-73` (PR #55, [docs/manual-vs-agent.md](docs/manual-vs-agent.md)) recorded 10 paired human runs (20 saved plans, 70 raw events) by Ngô Bảo Long on 24 December 2026. Agent was faster on 7/10 requests; median Agent/Manual ratio was `0.730797` (above the `0.5` target), saving `116.076 s` (`39.71%`) total.
- **Post-mortem (C5):** `KAN-72` (PR #49, [2026-12-17-ranking-repairs.md](docs/postmortem/2026-12-17-ranking-repairs.md)) documents the real 17 December ranking repair incident with CI timeline (`14m21s` recovery) and offline regression verification.

**Changed / Rejected (real assistant errors caught by checks).**
- **TypeScript narrowing (`KAN-64`):** Resetting `lastCall = undefined` before an async call caused `tsc` to narrow the post-call read to `never`; replaced with an append-only `calls: GroqCall[]` array sliced per attempt.
- **Secret scanner false positive (`KAN-64`):** `remainingTokens: Number.isFinite(...)` matched `secret-assignment` in `scripts/scan-secrets.mjs`; extracted a spaced local binding (`const remainingTokens = ...`) instead of altering scanner rules.
- **Client bundle conflict (`KAN-70` + `KAN-69`):** After merging `KAN-69`, `next build` failed because client page `cong-dong/page.tsx` imported `SiteFooter`, pulling `node:child_process` from `apps/web/lib/version.ts`. Extracted client component [footer-version.tsx](apps/web/app/footer-version.tsx) fetching `/version` (`b5c7549`).
- **Dropped AI-LOG history (`KAN-64`/`KAN-70`):** Restored two `KAN-71` entries accidentally dropped during PR #49's conflict resolution when merging `main` into `KAN-64` and `KAN-70`.
- **Rejected shortcuts:** Declined paid monitoring SaaS, declined reading `OBSERVABILITY_TOKEN` in Next.js, declined bypassing GitHub's required `eval` check when Groq returned HTTP `429 remaining 0 of 0` (waited for key rotation before merging PRs `#50`, `#51`, `#52`, `#54`), and kept `planner.trace`, `planner.ranking`, and `GroqCall` schemas unchanged for `KAN-73`.

**Data sent to the model & why.** Only approved catalog place metadata (`id`, `category`, `district`, `interests`, `period`, `holidayHours`) and normalized interest tags are sent to Groq for ranking. Zero names, emails, session cookies, group invites, personal caps, spending totals, validator diagnostics, or community content enter model prompts.

**Production model & measured single-plan cost (no estimates).** From live production run `1c302ade-ba2f-49b4-b5c4-04f2b0d27c8c` (`propose` → `confirm` → `save`, 2-member group, 3 stops, `330,000 VND`, `2026-12-24`): model **`openai/gpt-oss-20b`**, HTTP `200`, `855 ms`, **`1,055` prompt tokens + `282` completion tokens = `1,337` total tokens**, **`$0.00` per plan** on Groq Free (`pricingSource: "groq-free"`, remaining rate-limit window `6,708 / 8,000`).

## KAN-66 · Public visit map recovery · 24 December 2026

**Tool.** Codex checked the Render deployment at f2f20d6 through Chrome and two verified test sessions. No model was called by these checks.

**Changed.** [VisitMap](apps/web/app/visit-map.tsx) positions the selected place over the visible OpenStreetMap tiles and credits the contributors. Requests send the site origin as the referrer. An external map link opens the selected coordinates only on click. [Tests](apps/web/tests/visit-map.test.ts) cover a tile boundary, mobile and desktop coverage, and the map label. See [deployment evidence](docs/PA5/KAN-66.md#public-recheck).

**Rejected.** A successful journal response and a named iframe did not establish that the map was visible. Chrome showed a connection reset inside the frame. Direct requests to the embed host also failed. We replaced that dependency and kept the original rating and check-in rules.

## KAN-70 · PA5 release version SHA, ACCESS.md hygiene and rollback prep · 24 December 2026

**Tool.** Antigravity assistant with local Fastify/Vitest tests and Next.js build checks (no live deployment, tag push, or live account edits).

**Changed.** Added `ACCESS.md` to [.gitignore](.gitignore), blank `APP_COMMIT_SHA` and `RENDER_GIT_COMMIT` to [.env.example](.env.example), `resolveVersion()` in [version.ts](apps/api/src/version.ts), `GET /version` in [app.ts](apps/api/src/app.ts), non-secret commit forwarding in [web-environment.ts](apps/api/src/web-environment.ts), web version helper/proxy/rewrite/footer display in [chrome.tsx](apps/web/app/chrome.tsx), and release/rollback documentation in [deployment.md](docs/deployment.md) and [KAN-70.md](docs/PA5/KAN-70.md).

**Rejected.** Kept `GET /health` unchanged so existing smoke tests stay exact; avoided forwarding any database, mail, model, or observability secrets into Next.js; stopped short of tagging `pa5`, deploying to Render, or creating live `ACCESS.md` credentials pending user release authorization and teammate branch integration.

## KAN-73 · Human deployment measurements · 24 December 2026

**Tool.** Codex used Node.js and the [measurement functions](scripts/pa5/study.mjs) to check the tester's 20 run IDs against 70 original system events. The tester performed the runs on the deployment.

**Changed.** Replaced the preparation protocol with the [paired results, reproduction steps and original events](docs/manual-vs-agent.md). Matched every Save time to the supplied results, checked confirmations and Groq rankings, and calculated the median from unrounded per-request ratios.

**Rejected.** The 39.71% aggregate saving cannot decide the half-time target. The paired median was 0.730797. The [c07 trace](docs/manual-vs-agent.md#why-agent-took-longer-on-c07) also rules out attributing the entire delay to generation. Of the 6.324 extra seconds, 5.979 came after confirmation.

## KAN-73 · Measurement preparation · 24 December 2026

**Tool.** Codex with local Fastify, Vitest and a mock ranking provider. The [ten requests](scripts/pa5/requests.json) were authored for the group. At this stage the protocol contained no human results.

**Changed.** Built a local measurement runner with alternating modes, prefilled links, per-request prior exposure, run IDs, raw log import and an English report export. The [tests](apps/api/tests/pa5-measurement.test.ts) exercise local feasibility, trace parsing, replay rejection and the median threshold. The offline feasibility test reuses stops to establish that each request can be saved. Its timings are excluded.

**Rejected.** The initial parser accepted an inconsistent confirmation marked HTTP 422 with a successful outcome. The regression at `bd787a8` exposed it. The parser now requires a successful HTTP status, valid outcome and validation, and no warning or errors. Only a human on the deployment can supply the real comparison.

## KAN-67 · Read-only observability dashboard, SLOs and alert engine · 24 December 2026

**Tool.** Antigravity assistant with local Fastify/Vitest tests and Next.js build checks (no live model calls or paid services).

**Changed.** Added PostgreSQL persistence tables (`planner_telemetry`, `planner_alerts`) in [database.ts](apps/api/src/planner/database.ts), pure aggregation + SLO + alert engine + read-only Bearer-authenticated API in [observability.ts](apps/api/src/planner/observability.ts), wiring in [app.ts](apps/api/src/app.ts) and [routes.ts](apps/api/src/planner/routes.ts), `GET`-only proxy in [observability/[...path].ts](apps/web/pages/api/observability/[...path].ts), dashboard UI in [quan-sat/page.tsx](apps/web/app/quan-sat/page.tsx), blank env declarations in [.env.example](.env.example), and [KAN-67.md](docs/PA5/KAN-67.md).

**Rejected.** Declined enabling any paid SaaS monitoring tool or automatic paid fallback (budget is zero), avoided reading `OBSERVABILITY_TOKEN` in Next.js or embedding it in the browser bundle, and used `window.location.search` inside `useEffect` instead of un-suspensed `useSearchParams()` so static Next.js production builds remain clean. Live deployment URL, production alert timestamp, and live Groq per-plan cost remain pending deployment.

## KAN-64 · Structured run-ID observability traces · 24 December 2026

**Tool.** Antigravity assistant with local Fastify/Vitest tests and mocked Groq provider callbacks (no live model calls).

**Changed.** Added companion structured events (`planner.tool`, `planner.model`, `planner.repair`, `planner.run_event`) with `service: "ai-travel-planner-api"` and the existing server-generated `runId`, plus `lastToolValid` schema tracking in [agent.ts](apps/api/src/planner/agent.ts), `configuredGroqModelName()` in [provider.ts](apps/api/src/planner/provider.ts), telemetry models and `ObservabilitySink` in [trace.ts](apps/api/src/planner/trace.ts), and model-call wrapping in [routes.ts](apps/api/src/planner/routes.ts). Documented the contract in [KAN-64.md](docs/PA5/KAN-64.md).

**Rejected.** Avoided adding `service` to Fastify's global Pino base object or mutating `planner.trace`, `planner.ranking`, or `GroqCall` keys, because Long's `KAN-73` parser (`scripts/pa5/study.mjs`) strictly allowlists `planner.trace` and `planner.ranking` keys and `groq.test.ts` asserts exact `GroqCall` payloads. Distinguished recovered repairs from exhausted `REPAIRS` limits (`KAN-72` follow-up) without logging prompts, arguments, or PII.

## PA5 KAN-72 · Ranking incident

Codex checked three GitHub Actions run records against commit timestamps and reran 15 offline tests for the [post-mortem](docs/postmortem/2026-12-17-ranking-repairs.md). We used the measured CI interval and rejected an inference about live downtime or human response time. The production alert remains a proposal.

## KAN-71 · Report dialog review · 24 December 2026

**Tool.** Codex with React rendering, simulated dialog events and disposable PostgreSQL 17.

**Changed.** Locked report actions during calendar work, refreshed group state after a stale submission, and scoped confirmation feedback to the immediate list visit. Added database checks and a group-switch regression. See [review evidence](docs/evidence/KAN-71.md#review-follow-up).

**Rejected.** Previously a missing session-to-plan match was classified as a stale version. A queued group switch in PostgreSQL reproduced REPORT_STALE after access had been lost. The transaction now returns PRIVATE in this case. A stale report requires an explicit new submission after refresh.

## KAN-71 · Stop reports · 24 December 2026

**Tool.** Codex with Fastify, React server rendering and disposable PostgreSQL 17. No live model calls.

**Changed.** Linked four stop-report reasons to saved runs. Added the group report list, a safe run summary and reverse lookup. The [evidence](docs/evidence/KAN-71.md) covers concurrent submission, switching groups, editing and restarting the API.

**Rejected.** Matching by date and place can mix two trips. A regression checks two runs on the same day at the same stop. The backend uses the original run ID and omits private model inputs. Older schedules explicitly show when a run log is unavailable.

## KAN-68 · Shared editor review · 24 December 2026

**Tool.** Codex with a disposable PostgreSQL 17 instance and local tests.

**Changed.** Centralized conflict feedback, refreshed group membership after saving, displayed costs and violations during comparison, and enabled a new review of local edits after a group revision. The [review checks](docs/evidence/KAN-68.md#review-follow-up) cover a real cap race and read-only legacy fixtures.

**Rejected.** The original calendar exposed an edit button for a plan missing constraints. The legacy integration test in `def3535` found version 3 in the group response even though the API refused edits. The response now advertises a version only when validation context exists. Matching the member count alone was also insufficient because menu items are positional.

## KAN-68 · Shared schedule editing · 24 December 2026

**Tool.** Codex with local Fastify tests and a disposable PostgreSQL 17 container. No live model calls.

**Changed.** Added versioned group edits, preview, conflict comparison and explicit reload. Reused the stop controls and backend validator. [Evidence](docs/evidence/KAN-68.md) covers the two-writer race, group caps and restart.

**Rejected.** An initial conditional schema selection left stops typed as unknown. TypeScript caught this in routes.ts. A discriminated action schema now narrows each validated body. The design also avoids guessing missing constraints for older plans. Browser and public deployment checks remain outstanding.

## PA5 KAN-69 · Community roles

During browser review Codex found oversized checkboxes and untranslated interest tags, corrected both and reran four Chromium logins. With explicit approval we backed up the original two local commits outside Git and changed the URL initialization in the failing fixture commit. The implementation tree stayed identical. The full history scan passed without scanner changes. We kept the stop-report migration during integration.

Codex implemented account aliases, an opt-in interest matcher, posts and ad moderation. We rejected browser-supplied roles and sending social text to the planner. Four fixture accounts passed the [PostgreSQL integration checks](docs/PA5/KAN-69.md). The scanner flagged the first test's password-free loopback URL because of its variable name. The current fixture creates a separate database per run. We kept the scanner rules intact.

## KAN-65 · Review follow-up · 24 December 2026

**Tool.** Codex reproduced four failures from the review in `fc00179`. See [regression evidence](docs/evidence/KAN-65.md#review-regressions).

**Changed.** Corrected reselection counting, forecast refresh and weather errors. Added a 15-minute minimum for suggested visit lengths, a shortened-visit notice, shared multi-term search and confirmation feedback.

**Rejected.** Treating reselection as an ordinary reorder would still count reset tickets. The trace test caught five edits for two actions. The new search test also caught the assistant matching district 3 against the final digit of p003. The filter now handles codes separately.

## KAN-65 · Manual scheduling · 24 December 2026

**Tool.** Codex. No model call is needed for manual mode.

**Changed.** Added manual selection, private confirmation, menu and time editing through the existing schedule editor, and server-side run timing and edit counts. The [development evidence](docs/evidence/KAN-65.md) records the initial failures and the accepted and rejected Save requests.

**Rejected.** A separate client-side cost calculation would disagree with server caps and the final validator. Both modes use the existing backend. Biome flagged the assistant's status paragraph in the picker, so the empty result now uses a native output element. Browser drag gestures and production timing still require verification.

## PA5 KAN-75 · Submission review

Codex reconciled Jira ownership with the local release tree, checked the public museum and queried the remote tag. The draft records separate branch evidence and release dependencies. We rejected using a prior milestone score, a guessed deployment SHA or an unverified video link. [Remaining checks](docs/PA5/submission.md).

## KAN-62 · PA4 report scope · 19 December 2026

**Submission preparation.** OpenAI Codex recorded the team's self-assessment and linked the historical evaluation to its exact commit in PA4.md. The original screenshots, test outcomes and evaluator remain unchanged.

**TC1b follow-up.** OpenAI Codex preserved three screenshots of a separate VND 100,000 draft. The tester confirmed clicking Add for parking at Tao Đàn and the Central Post Office. Codex excluded the donation from the calculation because only its selector changed. The two fees would raise the total to VND 110,000. We documented the visible reset and rejected attributing it to a backend calculation error without evidence that either parking item became an active row.

**Group-entry clarification.** OpenAI Codex linked TC3 and TC7 to the same rejection shown on the group screen. The assessment applies no deduction for either check. We retained the tester's account of copying the full URL and left the reason for the rejection open. Neither the lower-cap rule nor draft visibility received a pass or fail verdict.

**Field report review.** OpenAI Codex added an [offline cross-check](docs/evidence/pa4/verify-field-report.mjs) using the shared menu, Sunday hours and travel times. It confirmed that the visible TC4 items alone exceed the cap by VND 124,000 and that the TC6 transfer fits with one minute to spare before the visit crosses closing time. The revised assessment places this evidence at 10/20 for criterion 5. We kept the TC1 adult fares hypothetical and rejected counting offline calculations or either blocked check as additional live attempts.

**Tool and scope.** OpenAI Codex checked Jira and compared the deployment supplied by the team with the target's public PA3.md.

**Changed.** Recorded the two target student IDs and the matching deployment in the [field report](docs/red-team/22127253-22127403.md). The links identify the exact documentation revision reviewed.

**Changed after review.** Preserved the team's original screenshot and recorded the visible sign-in controls. The copy matched the supplied image byte for byte.

**Rejected.** The first repository described a separate seminar. We excluded it from the report. Neither matching the URL nor seeing a sign-in form demonstrates a security outcome.

**TC1 evidence review.** Codex transcribed the two limits, excluded the invitation link and preserved four screenshots. The ticket rows still showed concessions while the add-item selectors showed adult prices. We rejected treating those options as completed purchases or using clipboard timestamps to prove a timeout. The two place lists differed, so the report separates the stalled selection from the later summary. The existing PA4 submission and score remain unchanged.

**TC2 evidence review.** Codex recorded the exact error and distinguished seven kept places from one unmarked place. The tester reported an unset personal cap. The screenshot did not show saved budget settings or a specific cause, so we left the budget verdict open and did not assume the amount from the earlier test outline.

**TC3 setup review.** The tester confirmed copying the app's entire invitation link unchanged. Codex corrected the report to distinguish this statement from the visible URL prefix and withdrew the suggestion that the tester had made an input error. The second member could not join, so the lower-cap check remains blocked.

**TC4 evidence review.** Codex checked the VND 306,000 difference and recorded a held verdict for the visible V4 warning. We excluded Save enforcement and the internal repair count from that verdict because the screenshot only shows the review screen.

**TC5 and TC6 evidence review.** Codex distinguished the tester's confirmation report from the visible Step 2 warning. It checked the Sunday hours of `p005` and `p008` against the shared catalog and identified a 15-minute overlap at the second stop. We rejected treating the visible Save button or privacy notice as evidence of backend behavior.

**TC7 and TC8 evidence review.** Codex recorded that the same group-entry failure blocked TC3 and TC7. We left draft privacy unverified. The tester later supplied an approximate wait of 18–20 seconds, excluding place review and itinerary edits. We limited the timing conclusion to that run and left timeout enforcement unverified.

### Evidence supplement · 19 December 2026

**Changed.** OpenAI Codex retrieved the team's GitHub Actions artifacts and prepared the [offline evidence index](docs/evidence/pa4/README.md). Replaying the published evaluator on seven batches with all 12 rows confirmed five passes and two failures. The partial batches were left unscored. The comparator reproduced one changed request, d09. We corrected the description of the three runs after the event records showed one push and two manual dispatches.

**Rejected.** We did not transfer the earlier main result to the tag. The first tag attempt passed dev, then stopped after two team rows with HTTP 429. We kept the published tag intact and identified the new report as a later supplement. The [revised assessment](SELF_ASSESSMENT_REPORT.md) credits the evidence actually collected and excludes both blocked checks.

**Tag rerun.** With team approval, Codex pushed KAN-62 and reran the failed [Eval job](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/50104143381/job/155678050654) on the unchanged tag. Both 12-request suites passed with 262/262 valid tool records in total. Codex checked the artifact hashes and reproduced both reports with the published scorer. We kept the partial first attempt alongside the new evidence and limited the held-out claim to an estimate.

**Guardrail verification.** Codex ran [ten temporary in-memory changes](docs/evidence/pa4/guardrail-checks.md) against our own tests. All ten caused failures. We distinguished the timeout and the unexpected 500 from cases where an invalid Save returned 200. The unmodified suites passed 27/27. The held-out estimate uses the tag dev result, with the 429 risk disclosed separately.

## PA#4 · CLI repair and submission review · 17 December 2026

**Tool and scope.** OpenAI Codex compared the six rubric criteria with the merged evidence at `5e03cba`, traced the live CLI, ran offline evaluations and revised PA4.md, README and the self-assessment.

**Changed.** The quota wrapper accepted only two arguments. The [CLI regression](apps/api/tests/held-out-cli.test.ts) at `bb7e617` observed HTTP statuses [400, 400, 400] from a mock rejecting strict generation. Forwarding the existing repair flag in `145d25f` produced [400, 200] and a validated schedule. All 28 CLI, Groq and ranking tests passed. A second regression failed when the workflow omitted `--require-model`. Both workflow tests passed after `f31ce1b` required it on dev and own runs.

**Rejected.** We rejected the inference that PR #42's green result proved the provider repair worked end to end. A provider test bypassed CLI pacing. We also rejected reporting three successful jobs from the dev summary. Run 3 needed local scoring and both other runs had own-batch failures. We retained the original runs, limits, validator and published inputs. No live call was made for this review.

## PA#4 · Eval CI, team cases, blocked PR fix & repeatability · 17 December 2026

**Tools & scope.** Trần Quốc Thiện (`KAN-53`, `KAN-54`, `KAN-55`, `KAN-57`) used Antigravity assistant, GitHub CLI (`gh`), and Atlassian MCP for the team request set, live Groq CI gate, blocked-PR agent fix, deployment checks, and 3-run repeatability analysis.

**Changed.**
- **Team-owned eval set (`KAN-53`, `474af3e`):** Added 12 requests (`o01`–`o12`) in [eval/own-requests.jsonl](eval/own-requests.jsonl) outside `data/travel-eval/` and `data/atp-data-export/`, covering Session 6 Slide 21 prompt injections (`o01`–`o04`), the benign `budget` interest case (`o05`), and boundary cases (`o06`–`o12`), plus [own-requests.test.ts](apps/api/tests/own-requests.test.ts) locking byte-for-byte SHA-256 checksums of `eval.mjs` and the published data.
- **Required live eval CI (`KAN-54`, `115c6f5` → `fd604eb` → `a6f91ba`):** Added [.github/workflows/eval.yml](.github/workflows/eval.yml), [select-eval-requests.mjs](scripts/select-eval-requests.mjs) (10-request PR subset + 24-request `pa4*` tag/main full suite), and [eval-workflow.test.ts](apps/api/tests/eval-workflow.test.ts), then enabled `eval` as a required status check on `main`.
- **Blocked PR & agent repair fix (`KAN-57`, `a17b4fa` → `0aaa6fb` → `2428c98` → `e1d2806`):** Reproduced live Groq `REPAIRS` failure (`0aaa6fb`, [run `50085099139`](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/50085099139), `d03 REPAIRS 2.099 s 0 stops`, PR #42 `mergeStateStatus: BLOCKED`), fixed [agent.ts](apps/api/src/planner/agent.ts) + [provider.ts](apps/api/src/planner/provider.ts) in `2428c98` to relax `strict` only after HTTP 400 `json_validate_failed` (`Eval` [run `50086182985`](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/50086182985) `PASS`), and documented signed-in public deployment checks in [KAN-57.md](docs/evidence/KAN-57.md).
- **3-run repeatability & comparator (`KAN-55`):** Added [scripts/compare-eval-runs.mjs](scripts/compare-eval-runs.mjs) and [compare-eval-runs.test.ts](apps/api/tests/compare-eval-runs.test.ts), and measured three `mode=full` runs of `285c11e` in [KAN-55.md](docs/evidence/KAN-55.md) (`1` request `d09` flipped between pass and fail, `100.0%`–`100.0%` tool structure, `10.85 s`–`21.046 s` `p90`, `31,932` tokens / `$0.00` per full CI job).

**Rejected.**
- **SHA-256 typo caught by integrity test (`KAN-53`):** Our initial `own-requests.test.ts` omitted one hex character in `travel_time_matrix.json`'s expected SHA-256 and failed immediately; fixed the constant against the computed digest without touching any published data file.
- **GitGuardian false positive (`KAN-54`):** Commit `115c6f5` triggered GitGuardian incident `43426110` on `${{ secrets.GROQ_MODEL || 'openai/gpt-oss-20b' }}`. Rejected rewriting PR history; moved the non-secret model name to `vars.GROQ_MODEL` in `fd604eb`.
- **Duplicate inner retry (`KAN-57`):** An initial inner retry inside `provider.ts` (`5e7a0d0`) doubled mocked `fetch` calls from `3` to `6` against `origin/main`'s `165c313` contract test; reverted cleanly in `3103942` instead of altering the test.
- **Disabling `strict: true` on all repairs (`KAN-57`):** `kan31.test.ts:131` failed when all repair rounds set `strict: false`, because HTTP 200 Zod repair loops require `strict: true`. Rejected editing `kan31.test.ts`; kept `strict: true` on HTTP 200 repairs and passed `relaxed = true` only when `runModel` returns `undefined` after HTTP 400 `json_validate_failed` (`2428c98`).
- **Quota & validator boundaries:** Never altered `data/travel-eval/`, `data/atp-data-export/`, `eval.mjs`, or validator rules; when the initial Groq key hit daily `429 remaining 0 of 0`, stopped and rotated to a funded Free Plan key rather than substituting offline results.

## KAN-58 · Held-out CLI · 17 December 2026

**Evidence.** The [restricted Docker dev run](docs/evidence/KAN-58.md) at `165c313` passed all 12 requests with 134/134 structured calls and 21.094 s p90. The three rejected generations on d04 and d09 recovered within the shared limit. Only the user-approved dev batches used Groq. Both offline sets passed with networking disabled.

**Changed.** Codex reproduced four failures in [held-out-cli.test.ts](apps/api/tests/held-out-cli.test.ts) at `a99ee1d`. The CLI rejected nullable and zero caps, allowed offline execution when a model was required, excluded quota waits from the clock and lost completed output after a provider error. The fix in `3a5e01b` passed all four cases. The first authorized dev run then stopped at d02 with HTTP 400. Its specific cause was unavailable. A separate mocked test in `e412423` showed that a rejected JSON generation stopped immediately. `165c313` routes that specific error through the existing repair limit.

**Rejected.** Retrying every HTTP 400 would repeat invalid requests. Only the explicit `json_validate_failed` code qualifies. No failed generation is forwarded to the model. The first local test commit used a literal dummy value and triggered the secret scanner. With permission, Codex replaced only that fixture with a generated value and amended the unpublished test commit. The four failures were reproduced against the original CLI with unchanged assertions before the implementation commit.

## PA#4 · Direct requests and evidence · 17 December 2026

**KAN-59 · Changed.** Codex inspected Fastify routes and added a four-role test in `f554906`. A call-through spy counted zero builds before a valid selection and one afterwards. The guest checked all four group-state responses before and after Save. The three focused tests passed.

**Rejected.** A proposal without a `stops` field could conceal an early build. We checked the actual function call count. Checking only `state` would also miss the schedules returned by session, home and cap actions.

**KAN-60 · Changed.** Codex added direct Save cases and strengthened the contract assertions in `a504284`. The initial test setup split VND 119,999 between two people, which excluded the VND 60,000 ticket during candidate selection. Two eligible stops costing VND 240,000 against 239,999 exercise the intended one-dong failure at Save. After review, `2a5c158` added complete draft comparisons. All 31 focused tests passed.

**Rejected.** We kept the affordability filter, published data and validator unchanged. We also declined to infer authenticated access from four anonymous 401 responses or a scan of 11 initial scripts. The [deployment observations](PA4.md#evidence-for-the-fixed-rules) distinguish the dates.

**KAN-61 · Changed.** Codex checked the six milestone weights, archived the tagged PA#3 reports, ran the offline CLI and published evaluator, and drafted [PA4.md](PA4.md) and the [provisional assessment](SELF_ASSESSMENT_REPORT.md). The [dev report](runs/pa4-offline/report.json) records 12 plans, 134 valid tool records and zero violations.

**Rejected.** The archived Groq run and this offline run use different conditions. They cannot establish three repeated live runs on one commit, a PA#4 job cost or a held-out result. No red-team results were inferred without an assigned target.

## KAN-56 · Planner guardrails · 17 December 2026

**Review follow-up.** Codex replaced a generic rejection assertion in [groq.test.ts](apps/api/tests/groq.test.ts) because an unrelated exception could satisfy it. All three unsolicited calls now require a Zod error and a single HTTP 200 record. Separate cases verify null and empty call fields and verify that `propose` returns the offline selection with a MODEL warning and no extra dispatch. After merging KAN-53 into this branch, 54 targeted tests passed. Offline scoring found zero violations on 12 team requests (128/128 structured calls) and 12 dev requests (134/134).

**Evidence scope.** The 12-call, two-repair and 90-second tests originated in [agent.test.ts](apps/api/tests/agent.test.ts) at `db8632b`, with the bounded planner in `75a8e73`. [kan31.test.ts](apps/api/tests/kan31.test.ts) added shared-budget checks at `f2ceecc`. [repair.test.ts](apps/api/tests/repair.test.ts) extended deadline coverage at `25000d0` with the fix in `36c6d44`. KAN-56 reran those tests. The team request set (`474af3e`) arrived after the KAN-56 fix (`43b05f8`), so the test-first evidence for that fix comes from `4d07d2f`.

**Changed.** Codex added offline [planner](apps/api/tests/guardrails.test.ts) and [provider](apps/api/tests/groq.test.ts) regressions in `4d07d2f`. Five unknown tool names threw during schema lookup. Three mocked Groq responses included a call alongside valid scores. The adapter ignored the call and accepted the ranking. No action ran. The dispatcher now stops before logging an unknown name, and the adapter rejects mixed responses.

**Rejected.** A test with empty scores and an extra field cannot isolate the extra field because the score count already fails. The new cases pair commands with eight valid scores and require rejection. The privacy tests keep a place with a legitimate budget description eligible while checking that promotional text stays out of the prompt.

**Evidence.** The two files had 8 failures and 10 passes before the fix. After the fix, all 46 tests across those files and `agent.test.ts`, `kan31.test.ts` and `repair.test.ts` passed locally with fake models or mocked HTTP. No live deployment was tested.

## KAN-37 · Presentation polish · 15 December 2026

**Changed.** Antigravity assistant audited `origin/main` (`b761370`) against the PA#3 milestone brief and rubric, removed private Render dashboard and internal Jira hyperlinks from [PA3.md](docs/PA3/PA3.md), [AI-LOG.md](AI-LOG.md), and [KAN-28](docs/evidence/KAN-28.md)–[KAN-30](docs/evidence/KAN-30.md), replaced internal checklist phrasing at the end of [PA3.md](docs/PA3/PA3.md#verification-and-packaging) with concrete verification and packaging notes, grouped the PA#3 entries in [AI-LOG.md](AI-LOG.md) above `PA#2 history`, and updated stale PA#2 stack/route notes in [README.md](README.md) and [AGENTS.md](AGENTS.md).

**Rejected.** Kept [Demo recording](docs/PA3/PA3.md#demo-recording) marked pending until the walkthrough video is uploaded, kept demo account passwords out of public Git, and left the self-assessed 97/100 score and all tests, data and validator rules untouched.

## KAN-37 · Self-assessment template · 15 December 2026

**Changed.** Codex checked the [PA#3 assessment](docs/PA3/SELF_ASSESSMENT_REPORT.md) against the lecturer’s template, matched the three student IDs and names to the team’s PA#1 documents, and restored the four-column table. The reflection covers demo access, the scheduling deadline and commit scope.

**Rejected.** We kept the seven evidence rows and the original 97/100 claim. The formatting changes do not resolve the three documented limitations.

## KAN-37 · Submission reports after PR #33 · 15 December 2026

**Changed.** Codex pulled main at [fda26c1](https://github.com/tqthienda1/AI-Travel-Planner/commit/fda26c155fb3c31325a3c03800a6e10de3a0e411) into KAN-37 and refreshed the [prototype report](docs/PA3/PA3.md) and [seven-criterion assessment](docs/PA3/SELF_ASSESSMENT_REPORT.md). The score remains 97/100. Both reports use one [recording section](docs/PA3/PA3.md#demo-recording) so the team can add the link later.

**Rejected.** We kept the signed-in production evidence tied to its original runs. A successful CI run alone cannot establish the live revision or a fresh Groq response. The current public page checks covered the Vietnamese routes, eight filter cases and eleven scripts. Both archived reports reproduced byte for byte, and the offline repeat matched the saved plans apart from timing and matched the tool log exactly.

## KAN-37 · Deployment follow-up · 15 December 2026

**Changed.** Codex merged [#29](https://github.com/tqthienda1/AI-Travel-Planner/pull/29), [#30](https://github.com/tqthienda1/AI-Travel-Planner/pull/30) and [#31](https://github.com/tqthienda1/AI-Travel-Planner/pull/31) with merge commits, deployed `1d28f80` on Render and checked two public pages, their image responses and the credit groups. The [public trace](docs/evidence/KAN-31-traces.md#public-repair-on-15-december-2026) links the same run across Groq ranking, a server-side repair and two manual reviews.

**Rejected.** A successful ranking alone would miss a later scheduling repair. We compared the response header with the stage logs and kept the private draft unsaved. We also separated today's offline two-day results from the earlier recorded Groq batch. The score remains 97/100.

## KAN-37 · Classroom rubric review · 15 December 2026

**Changed.** Codex read the seven-page [Classroom rubric](https://drive.google.com/file/d/1QDGe03cs3aPBDdjNpMAVaNsLCUjW4ldn/view) and checked the seven score bands against the repository and deployment. The self-assessment now claims 97/100. The public search respected both Sunday periods and Monday closure for p002. The browser asset check is documented in [PA3.md](docs/PA3/PA3.md#public-acceptance-checks).

**Rejected.** The prior draft discounted limited photo coverage and the absence of a live rain event. The rubric requires a detail page with a menu and permits controlled weather tests. We retained deductions for the separate demo credential handoff, a limit reached before any checked draft exists and a mixed-scope commit. The team still needs to attach the recording.

**Model cost.** Groq `openai/gpt-oss-20b`. The recorded run used 11,936 input tokens and 5,126 completion tokens. (11,936 + 5,126) ÷ 12 ≈ 1,422 tokens per plan. Within the verified Groq Free allowance, 1,422 × USD 0 per token = USD 0 per plan for model usage. No live model calls were needed for this review.

## KAN-37 · Offline evidence links · 15 December 2026

Codex replaced six GitHub links in the two reports with relative paths to the four evidence files. Each local file matched its original Git blob. The team retains the recording and final score decisions.

## KAN-36 · Public checks and test history · 15 December 2026

Long coordinated this pass with Codex. Three agents worked in separate worktrees on PostgreSQL accounts, validator cases and the self-assessment. The parent reviewed their changes, added the group and privacy tests, and ran the public requests. The earlier verification below is Thiện's original work.

**Changed.** Added regression tests and redacted evidence without changing product code. The following results cover the public service running `39c04b4` and local worktrees based on `619f3db`. The application files, shared library and agent inputs match between those revisions.

| Work | Evidence and scope |
| --- | --- |
| [KAN-28 · Accounts](https://github.com/tqthienda1/AI-Travel-Planner/blob/83d8abc6ca2542001b56bd7d78b4044a83afe892/docs/evidence/KAN-28.md) | Five PostgreSQL tests passed. New coverage forces a link to expire in the disposable database, then exercises a wrong account and a successful switch. The prior public check delivered verification and recovery emails through Apps Script and confirmed restart persistence. Link redemption and password changes were tested locally. |
| [KAN-29 · Group access](https://github.com/tqthienda1/AI-Travel-Planner/blob/2545bd96ee0cd2f48d27fac43e45908cf7431c9f/docs/evidence/KAN-29.md) | Four verified sessions read back distinct caps and a VND 1,600,000 budget. Both attempts to edit another account's cap returned 403. A bad invitation returned 404. Returning home and rejoining succeeded. The local database test checked persistence after recreating Fastify. |
| [KAN-30 · Two confirmations](https://github.com/tqthienda1/AI-Travel-Planner/blob/e16788126b3d50fd8778abf11698ffa6933b461f/docs/evidence/KAN-30.md) | A single public Groq proposal supplied 12 choices. The owner pinned p003 and removed p136. The server refused early Save (409) and another member's Save (403). The private draft stayed out of the group through correction and review. Repeating Save produced one additional six-stop plan, VND 1,360,000 total. |
| [KAN-34 · Validator](https://github.com/tqthienda1/AI-Travel-Planner/blob/0397cbe83898711cd081efb079fd7d9d1ee94610/docs/evidence/KAN-34.md) | Seven paired local review and Save cases covered V1–V5. Two additional tests isolated missing metadata in memory. Four invalid public edits produced identical review and Save errors. Direct Save returned 422 and no invalid itinerary was shared. |
| KAN-37 · Assessment | Drafted the English evidence table and a timed recording plan. The team still needs to review the proposed score and record the public walkthrough. |

**Rejected.** We kept the published data intact and used a mock catalog to test missing metadata. We did not force adverse weather on the live service or claim live rain coverage. The public run reused one approved Groq request for the group, privacy and validation checks. We also corrected an initial assumption that Bến Thành would be closed at 18:00 after checking its Sunday hours (07:00–22:00). The public filter included it at 18:00 and excluded it at 22:00.

**Test history.** Verified each earlier commit is an ancestor of its implementation and each implementation is an ancestor of `619f3db`. The pairs were `877e015` → `37ff871` for the validator, `db8632b` → `75a8e73` for the agent and `8faf261` → `bbfbec0` for the access gates. The additional tests in this pass exercise existing behavior and do not change those original commits.

**Local vs hosted.** On a detached local copy of `619f3db`, we combined KAN-28, KAN-29, KAN-30, KAN-34 and the KAN-36 history update without merging into main. The two PostgreSQL integration files passed 6/6 with dummy accounts on loopback. `pnpm check` passed lint and format on 84 files, typechecks for all three packages, 121 Vitest tests across 22 files and 24 scanner regressions. The scanner found no configured patterns. [GitHub Actions on main](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/49469889480) separately passed four jobs. PRs [#24](https://github.com/tqthienda1/AI-Travel-Planner/pull/24), [#25](https://github.com/tqthienda1/AI-Travel-Planner/pull/25), [#26](https://github.com/tqthienda1/AI-Travel-Planner/pull/26) and [#27](https://github.com/tqthienda1/AI-Travel-Planner/pull/27) passed their four workflow jobs and GitGuardian. Recheck the final merged submission before tagging.

## KAN-28 / KAN-29 / KAN-30 / KAN-36 · Local verification wave · 15 December 2026

Owner: Trần Quốc Thiện. Scope: Wave-1 local verification of accounts/PostgreSQL (`KAN-28`), group invitations/caps (`KAN-29`), two-step confirmation/pre-Save privacy (`KAN-30`), and test-history/CI alignment (`KAN-36`) against `main` (`ac5b69e`).

**Tools & contributions.** Antigravity assistant orchestrated the isolated PostgreSQL 17 test setup, automated multi-context Chromium + Mailpit verification via Playwright MCP, direct API negative/concurrency checks, Git test-history audit, and this English log update; GitHub CLI (`gh`) managed Draft PR creation and CI monitoring; Atlassian MCP synced Jira status and redacted evidence comments.

**Changed / Rejected.**
- **Isolated test cluster for `postgres.integration.ts` (`KAN-28`):** The local `atp_dev` login role rightly lacks `CREATEDB` per [account docs](docs/accounts.md), so creating a `_test` database with `database.env` failed (`42501`). Rejected granting superuser privileges to the dev role or skipping the integration suite; initialized a disposable local PostgreSQL 17 test cluster (`127.0.0.1:15433`, `ai_travel_planner_test` owned by non-superuser `atp_test`), ran the full integration suite, and stopped the test cluster afterward.
- **Same-group session & mount-hash verification (`KAN-29`, `KAN-30`):** A fresh `/planner/login` session starts in the user's own group rather than the last invited group, and `PlanFlow` parses `#join=<invite>` on mount. Rejected treating initial single-session observations as app bugs; re-ran multi-account checks with explicit `#join=` navigation on fresh mounts so `U2` verified privacy and non-owner `403` inside `U1`'s 4-member group.
- **Draft PR & git-ignored local checklist (`KAN-36`):** Rejected merging `AI-LOG.md` or closing `KAN-28`/`29`/`30`/`36` as `Done` while `KAN-27` (public URL/SMTP/4 demo accounts), `KAN-31` (public Groq), `KAN-34`, and `KAN-35` remain pending. Kept the team's post-wave recheck list in `.gitignore` (`docs/PA3-recheck-checklist.md`) and opened a Draft PR on `KAN-36`.

**Observed local evidence.**
- **`KAN-28` (PostgreSQL & Mailpit):** `apps/api/tests/postgres.integration.ts` passed **4/4** (`9.575s`), verifying registration, email verification, expired/reused link rejection, weak-password `400 PASSWORD`, reset-driven session revocation, API restart persistence, 4 concurrent sign-ups/logins, failed resend link retention + `429` rate limit, and late SMTP activation ordering. Live Chromium + Mailpit (`127.0.0.1:8025`) confirmed Account A registration/verification, duplicate link rejection, wrong-account rejection when opening Account B's link in A's session followed by **Đăng nhập bằng tài khoản khác** -> B verification with the same link, `400 PASSWORD` on short reset input, reset link reuse rejection (`400 LINK`), active-session revocation (`200` -> `401`), old-password rejection, and new-password login (`200`). Public SMTP/restart checks remain pending `KAN-27`.
- **`KAN-29` (Groups & caps):** Four isolated dummy accounts (`U1`–`U4`) joined one group via `#join=`, set individual caps (`350,000` / `250,000` / `300,000` / `200,000` VND), and persisted across page reload in PostgreSQL. Cross-member `POST /planner/cap` returned `403 OWN_CAP` with `U1`'s cap unchanged. Invalid invite (`#join=0000...`) returned `404 INVITE` and recovered cleanly; **Về nhóm của tôi** (`POST /planner/home`) returned to own group; a 13th account joining a disposable 12-member group received `409 FULL` and recovered cleanly. Public 4-demo-account check remains pending `KAN-27`.
- **`KAN-30` (Two confirmations & privacy):** On desktop (`1280×800`), `U1` proposed (`12` choices), confirmed (`5` stops), edited a stop time (`01:00` -> `HOURS,TRAVEL` blocked Save; restored valid time -> `0` errors), and saved (`200`). Member `U2` in the same group saw zero new saved plans after Confirm #1 and after review edits, and received `403 PRIVATE` on direct `POST /planner/save`; pre-confirm `POST /planner/save` by `U1` returned `409 CONFIRM`. After `U1`'s Save, `U2`'s reload displayed the shared itinerary, and an identical retry `POST /planner/save` returned `200` without duplication. Mobile viewport (`390×844`) completed the full flow with `scrollWidth <= innerWidth` on every step.
- **Test-history audit (`KAN-36`):** Verified untouched red-test -> implementation commit pairs in `git log`: `877e015` -> `37ff871` (`planner.test.ts` -> `catalog.ts`), `db8632b` -> `75a8e73` (`agent.test.ts` -> `agent.ts`/`provider.ts`), and `8faf261` -> `bbfbec0` (`gates.test.ts` -> `routes.ts`/`app.ts`), alongside PA#3 red/green commits in `KAN-32` (`e1aba40`->`d3ad3a4`, `799792b`->`31ee10d`), `KAN-31` (`f2ceecc`->`488f695`, `c0c3f93`->`3d8ca38`, `1cd96ef`->`8a829e6`, `1cee736`->`f90eed7`, `5a4991a`->`e7e978f`), and `KAN-33` (`6abf82c`->`15c4258`, `25000d0`->`36c6d44`).
- **Checks (Local vs GitHub Actions):** Local `pnpm check` exited `0` (`pnpm lint`: 75 files; `pnpm format:check`: 75 files; `pnpm typecheck`: 3/3 packages; `vitest run`: 17 files / 106 tests; `pnpm test:security`: 24/24; `node scripts/scan-secrets.mjs`: 0 findings across working files, index, and reachable history). Hosted GitHub Actions status on `main` prior to this Draft PR is run `49350650343` (PR #19); Draft PR CI results are recorded separately on the PR.

## KAN-31 · Route comparison review · 14 December 2026

**Changed.** Codex compared complete routes across stop counts and used the first reachable visit time for both fixed and flexible period suggestions. An empty ratings array contributes zero to the score. The provider schema and approval gates are unchanged.

**Rejected.** Returning the first feasible stop count discarded shorter routes before considering their end time and meal coverage. Under a 120,000 VND cap, the old seven-stop route ended at 18:41. The six-stop alternative reached 21:00 for the same cost. The earlier version could also suggest a morning visit when travel pushed arrival past noon.

**Evidence.** Five regressions failed in `5a4991a` and all ten full-day tests passed after the fix. Across 48 offline combinations of origin, interests, budget and rain, 39 routes had seven stops and nine had six. All 48 passed validation, reached at least 20:00 and stayed within 12 tool calls. The unchanged class scorer accepted all 12 plans and 134 tool records. The archived runs were left intact.

## KAN-31 · Full-day itineraries · 14 December 2026

**Changed.** Codex reproduced the 09:00–18:00 Bến Thành case that stopped at 11:51. The four initial regression tests in `1cee736` failed. The shortlist now includes later visits and dining options. A bounded server search compares timed routes within the confirmed selection. It reuses the standard item and initial journey returned by place search, then checks the selected route and server costs.

**Rejected.** Increasing the stop count alone would exhaust the tool budget. Stretching visits to fill the day would misrepresent the catalog durations. The first live trial reached 21:00 but Groq returned only eight choices and omitted dinner. A regression exposed the loose lower bound on the requested list. The provider now requests the entire balanced shortlist when it fits the response schema.

**Evidence.** The final local check through the Next.js proxy used 19 December, 09:00–21:00, Bến Thành, history and cafés, and 500,000 VND. Groq returned 12 choices in one attempt (HTTP 200, no warning). The server built seven stops from 09:05 to 21:00, including lunch and dinner, for 485,000 VND with 12 tool calls. Review found no violations. No itinerary was saved or shared. The offline class scorer also passed 12/12 plans and 134/134 tool records. Public deployment evidence is still pending.

## KAN-33 · Review follow-up · 14 December 2026

**Changed.** Codex traced an empty schedule after a cap reduction to skipped menu items. When the validator reports an empty draft after those skips, the next attempt can reuse menu lookups and select a cheaper item of the same kind. The scheduler now spots a later pin that closes before the current visit starts and validates the partial schedule before spending more tool calls.

**Rejected.** Pausing the deadline while the owner chooses places would extend the whole flow beyond the 90 seconds specified in the [brief](docs/IA2/AI-Travel-Planner-final-project-brief.pdf). The server returns the remaining time. Step 2 displays a countdown and disables confirmation on expiry. The server independently checks the deadline.

**Evidence.** Four new tests failed in `25000d0`. The first reordering implementation still exhausted the tool budget because it fetched a menu and travel time for an impossible order. After the earlier check, all 13 repair tests passed, including three pins in one repair, reduced caps with one or eight unpinned options, and a late confirmation that could not be saved.

## KAN-35 · Reproduce the full-day evaluation · 15 December 2026

- Codex verified the catalog against product-owner release 50d277c, checked the original evaluator and requests, and ran both modes in a separate worktree based on main at ac5b69e. The owner authorized one live batch after the Groq console showed Free as the current plan.
- Replaced the pre-repair results and updated [PA3.md](docs/PA3/PA3.md#kan-35-results-on-15-december-2026). Checked all 12 request IDs, the seven tool names, prompt fields, provider statuses and per-plan limits. Both reports passed with 134 valid tool records, zero violations and zero over-budget plans.
- Rejected carrying over the old 32-stop count or using CLI responses as proof of a live web request. The refreshed Groq plans have 49 stops. Final submission archive verification remains separate from this revision's checks.

## KAN-33 · Best checked draft and two-day scheduling · 15 December 2026

**Changed.** The Codex scheduling agent reproduced loss of an earlier checked draft and failure to use the reserved validation calls in `2e17801`. Commit `a277e38` compares checked attempts while retaining their own reports. Warnings still block confirmation and Save. If a deadline arrives before the first check, the private selection remains visible without presenting an unchecked itinerary.

**Rejected.** Simply raising the two-day stop count would exhaust the shared tool budget. Tests `cb7a762` and `4aeb905` cover two visits per day and the one-visit fallback under a tight cap. Commit `2964410` reuses exact first-leg and standard menu data from search. It requests an inter-stop travel time, uses a detailed menu once per pair and reserves cost and validation on both dates.

**Evidence.** A clean offline run on `2964410` passed 12/12 requests with 54 stops and 134/134 valid tool records. Both two-day cases had four distinct stops in 12 calls. The ten single-day itineraries were unchanged. The [recorded live batch](runs/pa3-groq/report.json) predates this change. No new model call was made.

## KAN-33 · Validator-driven schedule repair · 14 December 2026

**Changed.** GPT-6.3 Astra (max) wrote [nine regression cases](apps/api/tests/repair.test.ts), then connected schedule validation to the same repair, tool and time budgets as ranking. The server handles repairs without sending financial data or validator messages to the model. A cheaper drink reduced a two-pin test plan from 145,000 to 110,000 VND against a 120,000 VND limit.

**Rejected.** Checking only for missing pins allowed a draft over a newly reduced cap to be marked confirmed. The [confirmation route](apps/api/src/planner/routes.ts) now requires a clean report. A failed tool or expired clock cannot trigger an unlogged call to the validator. A repaired plan still needs the owner's Save action.

**Evidence.** All nine cases failed before the fix (test commit `6abf82c`) and passed locally afterwards. The offline class scorer passed 12 plans and 134/134 tool records. The tool log matched the committed offline log, and plans matched after excluding elapsed time. The local tsx wrapper could not open its IPC socket, so the CLI was run with `node --import tsx apps/api/src/planner/cli.ts`. No deployment or live model call was made.

## KAN-32 · Review follow-up · 14 December 2026

**Changed.** Codex reproduced the review findings and updated the draft forecast after the server checks that the draft is still current. Reviews now reflect a rejected Save without another weather request. Web and CLI share the nullable hourly schema. The scheduler checks later hours inside each opening period. Home and the planner share the holiday rules, including normalised Vietnamese labels and Propaganda's published year-round opening.

**Rejected.** Reusing the original proposal forecast after a failed Save could incorrectly clear a rain warning. Discarding all 24 readings for one missing hour also hid visits with full forecast coverage. Missing data still blocks the affected outdoor visits.

**Evidence.** Six cases failed against `d3ad3a4` with the assertions in `799792b`. All 17 tests in the weather, CLI weather and place discovery suites passed after the changes. The simulated Save sequence returned 422 for rain and then for a forecast outage. Each following review retained the corresponding error and the group had no saved schedule. The offline scorer passed all 12 plans and 134 tool calls. Plans and tool records matched the archived offline run after excluding elapsed seconds.

## KAN-31 · Per-run web traces · 15 December 2026

**Changed.** The Codex tracing agent added the [correlated Fastify events](apps/api/src/planner/trace.ts) after the initial cases in `67719c7` failed. Commit `f9eb467` traces tool order, repair rounds, timing and validation outcomes through proposal, confirmation, review and Save. The Next.js handler forwards the server's opaque run UUID. The focused suites passed 27/27 checks.

**Rejected.** Logging session tokens, private draft keys or the full tool arguments would expose user data. The implementation uses a separate UUID and an allowlist of error codes. In the [local trace example](docs/evidence/KAN-31-traces.md) the first validation reported a missing pin, then a repair succeeded on the tenth tool call. The production ranking samples from the earlier deployment did not exercise this repair.

## KAN-31 · Deployment verification · 15 December 2026

- Codex checked the current Groq Free plan and matched the configured key to the masked project key list. The owner applied the Render environment update. No upgrade or payment method was requested.
- Ran 32 mock-provider, full-day and repair tests. Rejected using a passing CLI evaluation or a successful HTTP status alone as evidence of live web ranking. [Verification details](docs/PA3/PA3.md#web-evidence-kan-31).
- The owner supplied the public selection screen and two Render ranking events. Codex converted the timestamps to Vietnam time and retained only the ranking fields. Both events recorded Groq, HTTP 200, one ranking attempt, zero repairs and no warning. The screenshot shows Groq AI for four people but does not identify a unique request.

## KAN-31 · Web ranking evidence and offline limit tests · 14 December 2026

**Review follow-up.** Codex reproduced missing status evidence for malformed JSON and an invalid response envelope in `1cd96ef`. Recording the response twice would inflate the CLI call count. The adapter now records one result in a finally block, even when decoding fails. Both simulated HTTP 200 cases produced a local fallback with the status preserved and no raw diagnostic in the response or ranking log. The original handoff commits and author metadata remain intact.

- GPT-6.3 Astra (max) added request-scoped [ranking events](apps/api/src/planner/routes.ts) and [tests](apps/api/tests/kan31.test.ts) with simulated Groq responses. The four initial evidence tests failed because the API emitted no ranking event. Both budget tests already passed.
- **Changed:** Capture the provider status per request rather than across users. The event contains only the source, last recorded HTTP status, attempt and repair counts, and warning code. The tests also check both prompts after a rejected total and recompute charges from the server menu.
- **Rejected:** Treating HTTP 200 as proof of an accepted ranking. Three simulated HTTP 200 responses with invalid scores exhausted both repairs and produced a local draft instead. The recorded CLI runs do not verify the public UI. No live provider request was made for this change.
- **Changed:** The provider schema required integer ratings but the server accepted 7.5. A fake-provider test reproduced the mismatch in one attempt. The server now rejects that value and accepts the corrected ranking on the second attempt.

## KAN-32 · Holiday hours and rain · 14 December 2026

**Changed.** OpenAI Codex compared the class catalog, scorer and project brief, traced the unused holiday field and added a server calendar, a holiday notice and shared checks for proposals, edits and Save. The CLI keeps holiday information beyond the rain window. It accepts missing hourly values and blocks outdoor stops touching those hours.

**Rejected.** Extending visits into longer holiday hours from prose would fail the scorer's weekday check. Closing every paid attraction on holidays would contradict the shared catalog. The [documented policy](docs/PA3/PA3.md#holidays-and-rain) preserves weekly periods and applies the explicit first-day-of-Tết closure for Ba Lù.

**Evidence.** Before implementation, the tests in `e1aba40` reproduced a holiday suggestion for a closed café, an absent holiday in the API response and a CLI parse failure on null rain. The [API tests](apps/api/tests/weather.test.ts) and [CLI test](apps/api/tests/weather-cli.test.ts) passed after the change. A simulated increase from 60% to 61% at Save returned 422 and left the shared list empty. TypeScript initially widened the new place field to a string. Typing the prompt explicitly fixed the check. A fresh offline run of the original class scorer passed all 12 requests with zero violations and 134 valid tool records. No live model or weather API was called.

## KAN-14 · Photos and source credits · 15 December 2026

**Changed.** Codex and the web agent added local WebP files and venue credits. The first regression in `836e026` failed before a photo resolver existed. The [coverage tests](apps/web/tests/venue-photos.test.ts) now exercise all 150 records, featured images, credits and explicit illustration labels. Of the 150 places, 92 have a photo associated with the venue or its building and 58 use a labelled category example. The [manifest](apps/web/lib/venue-photo-data.ts) references the original catalog filenames so reordering the source list cannot swap attributions.

**Rejected.** A metadata entry alone was insufficient to establish that a photo was safe to publish or depicted a specific venue. We selected Creative Commons and public-domain sources, excluded unclear or venue-specific grants, and treated the generic dish at p104 as a category illustration. The original catalog and Home images are unchanged.

## KAN-14 · SMTP and proxy review · 14 December 2026

**Local checks.** The first format check requested another pass on the reset error expression. Codex extracted the predicate and reran formatting. The secret scanner flagged the Vietnamese validation message assigned to the PASSWORD translation key in both the index and the working tree. The UI now shares one length hint between the placeholder and both validation messages. Scanner rules were unchanged.

**Tool.** OpenAI Codex checked the review against `fce4dcd`, which already guarded dialog state, bounded the rate map and indexed session expiry. It added socket-based forwarding through Next.js, an optional trusted edge, safe mail defaults and diagnostics, account switching during verification, a verification limit and a separate invalid-password response. It combined session verification and group reads into one SQL statement and added the session account index.

**Decisions.** Blindly accepting browser forwarding headers would let the browser choose the rate-limit key. Next.js now replaces them, and Fastify trusts one configured peer. See [Fastify proxy settings](https://fastify.dev/docs/latest/Reference/Server/#trustproxy). SMTP acceptance precedes token activation. The API keeps database locks out of network waits and uses a sequence to reject out-of-order successes and links issued before a reset. Failure logs include only the purpose and allowlisted codes. See [Nodemailer error fields](https://nodemailer.com/errors).

**Evidence.** Before the fixes, a simulated timeout invalidated the original verification link and a short password returned `LINK`. All four PostgreSQL tests passed after the fixes, including failed resends and delayed deliveries. Requests through the local Next.js server from two distinct loopback addresses reached Fastify with their respective addresses. Chrome and Mailpit reproduced a wrong-account rejection, then verified the correct account in the same tab with the same link. Password recovery and a fresh sign-in succeeded. No external SMTP server, production proxy or live model was used for these checks.

## KAN-14 · Account and planner review · 14 December 2026

**Tool.** OpenAI Codex applied review feedback in the PA3-home worktree. It matched the night cover to its credit, guarded dialog transitions, limited session refreshes on history navigation, added invitation cancellation and group retry, and sent the owner's cap with the proposal in one write. It added bounded draft storage, periodic cleanup, a session expiry index, gap-aware member positions and a loopback development default.

**Decisions.** Kept the existing scrypt format and p=3 at N=32768 and r=8, consistent with the [OWASP 32 MiB configuration](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#scrypt). A bounded queue now handles bursts separately from IP and email rate limits. Chrome did not reproduce a crash during six dialog switches. The open-state guard avoids redundant calls. [MDN](https://developer.mozilla.org/en-US/docs/Web/API/HTMLDialogElement/showModal#exceptions) describes an exception for dialogs already open in nonmodal mode.

**Evidence.** The initial PostgreSQL run returned 429 to the fourth registration and a generic input error for an invalid cap. On rerun all four concurrent registrations and logins succeeded. The proposal persisted the cap and advanced the group revision once. In Chrome the initial session request count dropped from two to one. Desktop and phone loaded the night cover. With simulated planner responses, the browser test cancelled invalid and full invitations, retried a failed group load, blocked invalid caps, sent one proposal without a separate cap request and closed the account dialog on cross-tab logout. No live model call was made during this review.

## KAN-14 · Email verification and password recovery · 14 December 2026

**Tool.** OpenAI Codex added the PostgreSQL migration, API endpoints, SMTP transport, Vietnamese user flows, tests and [mail setup instructions](docs/accounts.md#email-delivery). It started Mailpit on loopback for local delivery. The configured mailbox is a development fixture.

**Decisions.** Registration starts a session with limited access. Existing accounts need verification before planning. Verification requires the matching signed-in account and a confirmation click. The recovery flow uses a uniform acknowledgement, single-use token digests and transactionally revokes sessions. The API builds links from the configured origin and keeps tokens out of API responses. External mailbox delivery was not attempted.

**Evidence.** The initial integration check found a missing verification status. The expanded PostgreSQL test then passed, including attempts to use a replaced link, a different account, an expired reset link and concurrent resets. The test still exercises both confirmations, group caps and durable saves. Chrome received verification and recovery links via the local SMTP capture, confirmed the account in a second tab, reset the password at a 360 px viewport and signed in with the new password.

## KAN-14 · PostgreSQL accounts · 14 December 2026

**Tool.** OpenAI Codex added Fastify authentication, PostgreSQL storage, Vietnamese account controls, per-account browser drafts, tests and [setup notes](docs/accounts.md). It initialized an isolated PostgreSQL 17.12 cluster on loopback with separate application and test databases. Windows reserved the first candidate port, so the cluster uses 15432.

**Decisions.** The API uses salted scrypt and stores session digests. The account email stays out of group and model inputs. The implementation keeps anonymous fixtures out of server startup. It rejects stale group writes after validation and keeps unconfirmed proposals private. No anonymous records were assigned to newly registered users.

**Evidence.** Before implementation the [integration test](apps/api/tests/postgres.integration.ts) received 200 instead of 401 for an anonymous session. The PostgreSQL rerun passed with two users, one saved plan after concurrent saves, a recreated Fastify instance and a revoked session. A local Chrome check through Next.js registered two dummy accounts, switched between them, verified browser draft isolation and restored the first draft after login and reload. The registration dialog fit a 360 px viewport. The first combined password test timed out twice. Separate cases retain the original assertions and check unknown hash versions with the same scrypt parameters. No live model call was needed for these checks.

## PA#3 · 14 December 2026 · KAN-14

**Tool.** OpenAI Codex inspected the rubric and revised Classroom deadline, wrote tests before the shared-data validator, model limits and group routes, implemented the CLI and connected the trip form to Fastify.

**Changed.** The first data check rejected all 150 places because the local export lacked `checked_at`. Codex retrieved the original [50d277c release](https://github.com/DuyITLOR/ai-travel-planner/commit/50d277c98b1d2ab16016517033f3188ac5a56fa6). The first offline run then returned `EMPTY_DAY` on d04. An expensive admission used the remaining menu and travel calls. Filtering unaffordable standard admissions before ranking left room for a stop on day two. The [re-run](runs/pa3-offline/report.json) passed all 12 requests with 134 valid tool records. The environment inventory regression also caught the missing server opt-in variable. The blank example and README now document it.

**Rejected.** Reusing the PA#2 ticket subtotal would charge admission twice when a menu item already represents the ticket. The PA#3 calculator sums only the items each person selects. The test for two standard museum tickets expects 120,000 VND. The owner chose Groq after personal configuration and declined a local Qwen run.

**Evidence.** Red test commits `877e015`, `db8632b` and `8faf261` precede their implementations. Direct requests through the local Next.js proxy with four cookie sessions showed zero published schedules before Save and one after two concurrent saves. The production build passed. Browser automation was unavailable for visual inspection. The intended Groq model is `openai/gpt-oss-20b`. Under a verified free quota, three attempts × USD 0 would cost USD 0. No live model, deployment or paid service was used.

### Groq CLI evaluation · 14 December 2026

**Tool and change.** After the owner configured the private key and authorized a live run, Codex ran the CLI with Groq `openai/gpt-oss-20b`. Three HTTP 200 results on d01 failed the ranking checks. The next request reached HTTP 429. Codex replaced generic JSON output with a strict shortlist and rating schema, kept the backend checks, and added quota-aware spacing and one bounded retry for a short rate limit. The [provider tests](apps/api/tests/groq.test.ts) mock the HTTP transport.

**Rejected.** HTTP success alone could not demonstrate a valid ranking. The interrupted trial was excluded from the submission run. The classroom requests, weather, scorer and validator were unchanged.

**Evidence.** The [successful live batch](runs/pa3-groq/audit.jsonl) returned 14 valid rankings across 12 requests and used 14,870 + 4,106 = 18,976 tokens. The earlier failed trial separately reported 3 × 2,925 tokens. The successful batch would cost USD 0 per plan under a verified free quota. Billing status was not inspected. The [report](runs/pa3-groq/report.json) passed twice, including a second check with the original classroom scorer. The running web prototype remains in offline ranking mode.

### Groq web prototype · 14 December 2026

Codex started a separate loopback Fastify process with the private Groq profile on port 3003 and routed Next.js on port 3002 to it. The offline demo on port 3000 was left running. The screen labels a successful live proposal **Groq AI**. An HTTP check through the web origin returned eight candidates with live ranking enabled and no warning. Confirming one pin and one removal produced a private three-stop schedule. Review passed after 11 calls across the seven tools. The test did not publish the draft.

## KAN-14: Home and place discovery

- Codex used Impeccable and the team's approved wireframe to build the Home page and place details. The visual reference informed the photo-led opening and staggered discovery section. The implementation uses credited Wikimedia Commons photos of Ho Chi Minh City.
- Rejected a flattened opening-hours window because a venue can close between two periods. The date/time filter checks each published period and considers periods that carry over from the previous weekday.
- Added tests for unaccented search, menu lookup, split opening hours, and overnight hours. The trip entry stores a browser draft; group persistence and itinerary generation belong to later work.
- Verified the workspace checks, a production Next.js build, and browser flows at desktop and phone sizes. Browser checks covered combined filters, menu details, return navigation, and saving and reopening a trip draft.

### Home visual revision

- The owner rejected the original typography and soft photography and supplied a new visual reference. Codex adapted the framed photograph, two-line headline, inset place preview and search bar to the Saigon guide. The category links show counts from the local dataset.
- Replaced the 1,024 px cover with a photograph by Đan Thy Nguyễn Mai. The 6,019 × 4,013 original supplies two landscape sizes and a separate phone crop. Updated the three venue images from larger source files and bundled the Vietnamese subsets of Fraunces and Manrope locally.
- Checked the layout in Chrome from 320 to 2,048 CSS pixels wide and exercised search, opening-time filters, place details, return navigation and trip entry on desktop and phone.
- After reviewing the edge-to-edge cover and an 8 px desktop frame, the owner requested a 12 px desktop preview. Codex set the outer margin to 12 px above 900 px, 8 px on tablets and 4 px on phones.
- The owner then chose a 32 px desktop frame and a raised, glass-like finish. Codex sized the headline, inset photo and vertical spacing against the available viewport height, and moved the place index beside the headline on short landscape screens. Chrome measurements covered the entire opening section, including the search bar and both outer margins.
- Codex matched the Home navigation to the translucent search bar. The centered navigation groups the brand, discovery link, trip action and menu. The phone layout keeps discovery in the menu, with the trip action visible.
- At the owner's request, Codex replaced the sunset cover with Pham Huynh Tuan Vy's night photograph of the Saigon riverfront, prepared landscape and portrait WebP crops, and updated the image description and credit.

- Refined the Home discovery section after visual feedback. Moved the filters above the featured photos, used frosted panels for controls and captions, and made the featured strip swipeable on mobile to keep the results within reach.
- Reworked the Home discovery section after a visual reference was provided. Added an editorial photo layout with captions below the images and a working search, with filters in the results section.
- Combined the featured photos and place listings under one Home heading after the second visual review. Replaced the always-visible filter panel with a disclosure and kept place details available from every result.
- Replaced underlines with a subtle hover tint in place discovery, removed the row arrows, and added a sliding indicator and panel transition to the Home tabs. Both forms retain their input when switching modes. Verified keyboard navigation and reduced motion in the browser.
- Replaced the site typography with locally hosted Literata and Inter, including Vietnamese subsets, and adjusted display weights across Home and the subpages.
- Aligned the Home cover and discovery panel with one responsive frame so their edges match at every viewport size.
- Reduced the width and padding of the Home hero search and planning controls, with a compact layout on phones.

## Documentation maintenance after PA#2

- Codex verified both PA#2 reports against the submission tag, moved the working copies to [docs/PA2/](docs/PA2/), and updated their evidence links.
- Antigravity removed unused local font families (Be Vietnam Pro, Fraunces, Manrope, Source Serif 4), superseded `saigon-river-*` cover images, and obsolete PA#2 notes/rubric files from `docs/IA2/`, moved an unrelated Seminar handoff archive outside the repository, and verified `pnpm check` (106 Vitest tests, 24 secret-scanner tests, 0 findings).

## KAN-27 · Single-service demo

- Codex added a production launcher, a private four-account provisioning command and [deployment instructions](docs/deployment.md). The environment test failed before the helper existed and passed after the launcher supplied Next.js with an explicit list of settings.
- Rejected storing demo passwords in the checkout and using Render's expiring free database. The operator keeps a separate private file for each environment. The approved target is Neon Free with Groq disabled.
- Local evidence included a Next.js production build, four PostgreSQL integration tests, two runs of account provisioning and a passing `pnpm check`. HTTP checks exercised Home search, the Bến Thành detail page, photo, menu, map link, credits, four verified sign-ins, private planning, review and Save. All four accounts could retrieve the saved plan after both processes restarted.
- On 15 December, Codex deployed `15aeb5b` to [Render Free](https://ai-travel-planner-pa3-hcmus.onrender.com/) and provisioned four synthetic accounts on Neon PostgreSQL 17 in Singapore. Chrome showed the search results and market detail page. Four independent HTTPS sessions checked secure cookies, group access, the private draft and saved schedule. All four retrieved the schedule after a confirmed Render restart. Live Groq and external email delivery were pending at this stage.
- The owner selected Google Apps Script after Brevo's phone verification SMS did not arrive. Codex added an HMAC-signed account mail transport and a fixed-purpose MailApp script. Tests initially failed because the script and adapter were missing. The local tests use a simulated Google runtime, cover tampering and replay, and preserve token activation only after an explicit delivery acknowledgement. SMTP remains available for local development.
- After the owner authorized MailApp, Codex configured Script Properties and Render, confirmed revision `5be30c4` was live, and tested registration (HTTP 201) and password recovery (HTTP 202) with a dedicated alias of the approved mailbox. Both messages arrived in the inbox. The public link targets and active database records were checked without consuming either link. The test session was signed out. See [public demo evidence](docs/PA3/PA3.md#public-demo-access).
- After the owner enabled Groq and supplied the matching UI label and Render ranking results, Codex updated the public demo instructions to reflect the live deployment at `39c04b4`. The earlier offline run and mail delivery checks remain historical evidence.

## KAN-14 · Planner interaction and navigation review

- Codex reproduced stale pins when starting a trip from the calendar, a discarded search query when replacing an origin, an off-screen keyboard selection and low-contrast pinned labels. The fixes reset draft-specific selections on date and group changes, preserve the typed query, expose all 150 options, and keep selected controls legible on hover.
- Simplified the mobile controls and step indicator, reused the site icon set, and kept the timer and confirmation together. Formatted VND inputs retain raw digits. A Next.js server function provides the budget preview. Saved titles stay in account-specific browser storage because the existing API does not store them.
- Rejected a global loading boundary after an unknown place returned HTTP 200 with a 404 page. Scoped loading to individual routes and link transitions. Production checks then returned 404 for both an unknown place and an unknown route, 200 for the four main pages and 307 for all three legacy routes.
- An isolated React DOM harness with simulated planner responses reproduced eight failing checks before the fixes. All 23 checks in the expanded run passed. Added four budget preview tests. Local checks passed with 139 Vitest tests and 24 scanner regressions. No live model, database write or remote publication was involved.

## KAN-14 · Stop count and time allocation

- Codex added an automatic option and a target of one to seven stops to the private trip draft. The API validates the preference and keeps it out of model input. Seven visits leave room for six inter-stop travel calls, one menu, cost and final validation after the three proposal calls.
- New web plans start from the actual arrival time, allow a short break and can end early. The search considers faster and cheaper routes and can drop optional breaks before reducing the requested count. Requests without the new field retain the previous full-day coverage contract. Saved timelines show travel and free time separately without rewriting existing trips.
- Rejected stretching visits to fill the day or raising the tool budget. The initial eight regression cases failed, including a 79-minute wait after the first visit. All 14 final cases passed, including all seven targets, group caps, a weather delay and saved-plan replay.
- In an offline simulation of the six venues shown by the user, the route used p004 as the origin, pinned p034 and assumed no weather restrictions. With a 400,000 VND budget, both automatic and six-stop runs cost 399,000 VND and finished at 17:10 with 41 minutes between visits excluding travel. The screenshot had 267 such minutes. The existing saved plan was untouched.
- Local evidence included 153 Vitest tests, 24 scanner regressions, 33 simulated UI checks, an isolated React and Fastify flow through Save and the calendar, and a production web build. No live model was used.

## KAN-14 · Twelve-stop web itineraries

- Codex raised the shared preference limit to 12, enabled two-digit input, and adjusted the candidate ranking for longer lists. The server reuses directed leg durations from route search. One independent travel lookup checks the longest inter-stop leg. Cost calculation and final validation retain their own calls.
- Rejected passing an array to `get_travel_time`. The published evaluator only accepts string arguments `from` and `to`. The tool schemas, scorer, published data and 12-call budget are unchanged.
- Seven new regression cases initially failed. The API refused counts above seven, scheduling stopped at seven and short-window suggestions stopped at ten. The previous invalid-count boundary moved from 8 to 13 with the requested range. All 23 stop-count tests passed, including a 12-food-stop stress case using exactly 12 calls.
- A local React and Fastify run selected, confirmed, saved and reopened 12 visits with eight logged calls. The unchanged evaluator separately accepted a synthetic 12-stop plan with eight calls and no violations, plus all 12 published offline requests with 134 valid tool records. The production web build passed. No live model was used.

## KAN-14 · Pin limits

- Codex aligned the pin limit with the requested stop count and the available suggestions. Automatic mode allows all suggested places to be pinned. The API still rejects duplicate, excluded and unknown IDs and prevents saving a route that omits a pin.
- Five API regressions reproduced the previous three-pin ceiling. A sixth showed that a feasible 12-pin automatic route could fail when optional breaks consumed the remaining time. The scheduler now retries without those breaks only if no automatic route covers all pins. It never silently drops a pin.
- All 29 stop-count tests passed. An isolated React and Fastify check exercised the six-pin limit, replacing a pin, automatic sizing and all 12 pins through confirmation, Save and calendar display with eight tool calls.

## KAN-14 · Reordering a private itinerary

- Codex added drag handles, drop indicators, edge scrolling, Escape cancellation and keyboard-accessible up and down buttons to the review step. After a move the server recalculates times in the requested order, preserving each visit's duration and menu items. It checks the original set of confirmed stops, directed travel, opening hours, weather and the final validator. The normal Save gate still controls sharing.
- Rejected reordering only the visible labels and silently shortening visits. An impossible order leaves the previous itinerary intact. Reordering uses manual review without another ranking run or any extra model tools.
- The first two API regressions failed because review rejected the reorder field. All four reorder tests passed after implementation. An isolated React and Fastify run with simulated pointer input exposed a focus issue after an arrow move. Restoring focus after the DOM update resolved it. All 20 interaction checks passed, including mouse and touch events, cancellation, a rejected move, recovery, Save and calendar order.

## KAN-14 · Compact review times

- Codex moved the two editable time inputs into each stop header. They share a small range control with the site's arrow icon and place-specific accessible names. On narrow screens the range shares a row with the reorder controls. The trip setup form retains its original time inputs.
- The production web build and 23 simulated interaction checks passed, including editing arrival and departure times, reordering and saving the itinerary.

## KAN-14 · Separating itinerary stops

- Codex replaced the continuous review panel with individual numbered cards. Travel and break times sit between cards. Single-person menus retain their accessible names without repeating a visible participant label.
- The drop target now accounts for the travel segment above each card. The production web build and 27 simulated checks passed, including dropping into a gap and retaining the order after Save.

## KAN-14 · Render deployment after PR #32 · 15 December 2026

- Codex published [PR #32](https://github.com/tqthienda1/AI-Travel-Planner/pull/32) after local checks passed with 172 Vitest tests and 24 scanner regressions. The owner merged the PR. [CI on main](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/49540311938) passed for merge commit `83a81b2`.
- Render still followed `KAN-27`, with automatic deployments disabled and `1d28f80` live. At the owner's request, Codex switched the service to `main` and selected **After CI Checks Pass**. Codex used **Deploy latest commit** because selecting a specific commit in the dashboard would disable automatic deployments again.
- Render marked `83a81b2` live after 1 minute 4 seconds. Codex verified the saved branch and trigger after deployment. The four public pages returned 200, the three legacy URLs returned 307, and both an unknown route and a missing place returned 404. This release was triggered manually. A subsequent automatic deployment has yet to be observed.

## PA#2 history

Date: 2026-11-25 (GMT+7). Owner: Long Ngo Bao.
Scope: KAN-8 (rules), KAN-9 (permissions/secrets), KAN-10 (AI log).
All entries below describe observed work. Internal agent handoffs and detailed
session transcripts are kept outside the repository.

## Tools and contributions

| Tool | Actual contribution |
| --- | --- |
| Codex coordinator | Read the brief/rubric and Jira tasks; integrated peer changes; reviewed fixes and ran checks |
| Codex rules sub-agent | Drafted AGENTS rules; independently reviewed security changes |
| Codex security sub-agent | Implemented permissions, env/ignore files, scanner and regression tests |
| Codex log/review sub-agent | Recorded actual decisions; independently reviewed parsing, coverage and evidence |
| Atlassian MCP | Read assignments and acceptance criteria; no ticket mutation |

## Changed / Rejected

### LOG-001: Quoted env comments

<a id="log-001-quoted-env-comments"></a>

- Observed: quoted dotenv passwords followed by `#` were missed; a later review
  also reproduced misses for opposite quote delimiters inside quoted values.
- Rejected: a parser covering only simple quoted values or provider prefixes.
- Changed: support the actual quote delimiter, escaped characters and comments.
- Evidence: `quoted dotenv passwords with inline hash comments are detected`,
  opposite/escaped-quote regressions in [security tests](tests/security/scan-secrets.test.mjs).
  Original comment case returned 0; the fixed scanner returns 1.
- Lesson: test generic passwords and valid dotenv syntax, not only token shapes.

### LOG-002: Staged content

<a id="log-002-staged-content"></a>

- Observed: a synthetic password remained in Git's index after its working file
  was cleaned; the first scanner returned 0 and missed the next commit's data.
- Rejected: treating current files plus committed history as sufficient.
- Changed: inspect `git ls-files --stage -z` blobs separately.
- Evidence: `staged secret remains visible after the working copy has been cleaned`;
  the fixed scanner returns 1. No live credential was used.
- Lesson: inspect the index, working files and reachable history before a commit.

### LOG-003: Placeholder exemptions

<a id="log-003-placeholder-exemptions"></a>

- Observed: literal passwords beginning `your_` or `replace_` bypassed detection.
- Rejected: assuming those prefixes prove a value is a placeholder.
- Changed: remove broad literal exemptions; retain narrow dynamic references.
- Evidence: `your_ prefix does not exempt an arbitrary literal password` changed
  from an observed scanner exit 0 to the expected exit 1.

### LOG-004: Shallow history

<a id="log-004-shallow-history"></a>

- Observed: shallow history could return a misleading clean result.
- Changed: reject a shallow repository with incomplete-inspection exit 2.
- Evidence: `shallow history fails closed instead of claiming an entire-history scan`.
- Integration: the test job uses `fetch-depth: 0` because `pnpm test` includes
  the history scan. The compatibility patch is on KAN-9 as well as KAN-8.

### LOG-005: Groq token coverage

<a id="log-005-groq-raw-keys"></a>

- Observed: a raw Groq-shaped key outside an assignment was not recognized.
- Changed: add the `groq-key` pattern and a synthetic raw-token/redaction test.
- Evidence: `raw Groq token outside an assignment is detected and redacted`.
  Reviewers reproduced the initial miss and verified the fixed finding.

### Additional review decisions

- Changed overlapping quoted-parser alternatives to exclude backslashes from
  the ordinary-character branch. A malformed-input regression with 1,000
  backslashes completes within its five-second subprocess timeout. No pre-fix
  hang was executed or claimed.
- Rejected an env-inventory test limited to `apps/api/src/index.ts`. It now
  checks application/shared modules, literal dot/bracket reads and conventional
  config parameters named `env`. Three added cases cover missing variables and
  excluded fixtures/build output. This is a text guard; aliases, computed keys
  and other limits still require review as explained in [security scope](docs/security.md).
- Preserved teammate KAN-5/KAN-6 code and existing Vitest checks when integrating
  security tests. No dependency or lockfile change was needed.

## Preserved failure/fix evidence

- Red: `2d79895e908bc9c4d7a79c733f50964f4ef092bb`.
- Code-only fix: `f3810db5f6c1851cd73b2c796e634a0b2b9b68ce`.
- The coordinator observed four regression failures before the fix and 15/15
  passing afterward. Only `scripts/scan-secrets.mjs` changed in the fix; the test
  blob was `7a8755a5dce22c603d137cdf8dec9df32fec8371` in both commits.
- These are local scanner regressions, not the endpoint's deliberate-break PR
  or proof of blocked GitHub merging. Do not rewrite this evidence.

## Latest validation

Reviewed source: KAN-9 `a708850072152b77fa52737b580117c98c64340a`, including
peer main `5c02ddf77d1066424e64e96dfcb58729bf3bd3d5`. The coordinator checked
that the combined KAN-8 executable/configuration files match this source.
Toolchain: Node 22.22.2, pnpm 9.12.0.

| Check | Actual local result |
| --- | --- |
| `pnpm lint` / `pnpm format:check` | Pass; 17 files each |
| `pnpm typecheck` | Both workspaces pass |
| `pnpm test` | 6 API tests and 24 security tests pass; history scan exits 0 |
| `pnpm check` | Aggregate exit 0 |

The scanner found no configured patterns within its documented scope. It is
heuristic and does not extract compressed PDF/archive content. Local success
is not hosted CI, required-check, branch-protection or production-build proof.
These local checks made no live model/database request or Jira update.
GitHub publication evidence is recorded below.

## Published evidence

- [KAN-5 PR #1](https://github.com/tqthienda1/AI-Travel-Planner/pull/1) was merged
  into main at `4a2c4e4` (scaffold + one-command checks).
- [KAN-6 PR #2](https://github.com/tqthienda1/AI-Travel-Planner/pull/2) was merged
  into main at `21ee0a2` (`.github/workflows/ci.yml`), [PR #3](https://github.com/tqthienda1/AI-Travel-Planner/pull/3)
  demonstrated a blocked red CI check (`45650169855`) and code-only fix (`a541f32` /
  green CI `45650304151`), and [PR #4](https://github.com/tqthienda1/AI-Travel-Planner/pull/4)
  added `docs/evidence/branch-protection.jpg`.
- [KAN-11 PR #5](https://github.com/tqthienda1/AI-Travel-Planner/pull/5) merged
  `docs/contract/post-plans-save.md`, [KAN-12 PR #8](https://github.com/tqthienda1/AI-Travel-Planner/pull/8)
  merged the endpoint and 23 contract tests, [KAN-13 PR #10](https://github.com/tqthienda1/AI-Travel-Planner/pull/10)
  demonstrated a deliberate contract break (`ae6f47b` -> red CI `45657450555` /
  `45657558258`, code-only fix `8ca561b` -> green CI `45657847229`), and
  [PR #11](https://github.com/tqthienda1/AI-Travel-Planner/pull/11) added red/green CI screenshots.
- [KAN-9 PR #6](https://github.com/tqthienda1/AI-Travel-Planner/pull/6) was merged
  into main at `e4086020c20925a57cd5eabbd5da6d12d256bd7b`.
- [CI run #12](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/45654519535)
  completed successfully for PR head `a618ff6505f95beeacb3be7c22188fec1a0ce4bb`.
- [KAN-10 PR #7](https://github.com/tqthienda1/AI-Travel-Planner/pull/7) merged
  `AI-LOG.md` and [KAN-8 PR #9](https://github.com/tqthienda1/AI-Travel-Planner/pull/9)
  merged `AGENTS.md`.
- These are observed GitHub results, separate from the local checks above.
  They do not establish provider billing settings.

## Teammate contributions — Trần Quốc Thiện (KAN-5, KAN-6, KAN-7)

Date: 2026-11-25 to 2026-11-26 (GMT+7). Owner: Trần Quốc Thiện.

### Tools and contributions

| Tool | Actual contribution |
| --- | --- |
| Antigravity assistant (Gemini models) | Scaffolded pnpm/TypeScript monorepo (`KAN-5`), drafted `.github/workflows/ci.yml` and Blocked PR demo (`KAN-6`), drafted `PA2.md` and `SELF_ASSESSMENT_REPORT.md` (`KAN-7`) |
| GitHub CLI (`gh`) | Created PRs #1–#4, configured and verified `main` Branch Protection rules via REST API, monitored CI runs |
| Atlassian MCP | Read Jira tasks (`KAN-4`..`KAN-13`), posted KAN-6 evidence comments, transitioned `KAN-5` and `KAN-6` to Done |

### Changed / Rejected

#### LOG-006: Windows CRLF line endings broke Biome on fresh clones (`KAN-5`)

- Observed: `biome format .` passed on initial local creation, but `biome.json` enforces `"lineEnding": "lf"` and fresh Windows checkouts normalized files to CRLF, failing `pnpm format:check`.
- Rejected: ignoring line-ending checks or formatting manually before each commit.
- Changed: added `.gitattributes` (`* text=auto eol=lf`) in commit `222181d` (PR #1) so fresh clones keep LF across Windows and Ubuntu CI runners.

#### LOG-007: CI workflow structure, `pnpm/action-setup` version conflict, and Branch Protection evidence (`KAN-6`)

- Observed: combining all checks into one CI job would produce only one status check context, and passing `version:` to `pnpm/action-setup@v4` conflicts with `"packageManager": "pnpm@9.12.0"` in `package.json`. Additionally, the first user screenshot of `Settings -> Branches` showed only the summary row without expanded rule checkboxes.
- Rejected: single-job CI, redundant `version:` input on `pnpm/action-setup@v4`, leaving `enforce_admins` disabled, and keeping the summary-only screenshot as Branch Protection evidence.
- Changed: split CI into 4 parallel required jobs (`lint`, `format-check`, `typecheck`, `test`) matching `README.md` 1-to-1, enabled `enforce_admins: true` (verified via Blocked PR #3: red commit `d271755` / run `45650169855` -> code-only fix `a541f32` / run `45650304151`), and captured the expanded rule view (`docs/evidence/branch-protection.jpg`, PR #4).

#### LOG-008: Honest self-assessment calibration & pre-tag sequencing (`KAN-7`)

- Observed: Groq's configurable spending cap applies only to paid tiers, and `AI-LOG.md` still awaited Thịnh's contract-track entries after PR #11 merged.
- Rejected: claiming `10/10` on Criterion 2 without dashboard spending-cap evidence, or prematurely tagging `pa2` and packaging `.zip` before Thịnh appends his `AI-LOG.md` entries.
- Changed: calibrated `SELF_ASSESSMENT_REPORT.md` to `95/100` (deducting `-2` honestly on Criterion 2 and `-1` calibration buffers on C1, C5, C6) and deferred `pa2` tagging / `.zip` packaging until Thịnh's `AI-LOG.md` PR lands on `main`.

## Teammate contributions — Thịnh Nguyễn Đặng Đức (KAN-11, KAN-12, KAN-13)

Date: 2026-11-25 to 2026-11-26 (GMT+7). Owner: Thịnh Nguyễn Đặng Đức.

### Tools and contributions

| Tool | Actual contribution |
| --- | --- |
| Antigravity assistant (Gemini models) | Drafted the RFC 9457 endpoint contract `docs/contract/post-plans-save.md` (`KAN-11`), implemented the minimal `POST /plans/{planId}/save` endpoint (`apps/api/src/plans-save/*`) and 23 contract tests (`apps/api/tests/contract/post-plans-save.test.ts`) (`KAN-12`), created the deliberate contract break commit and code-only fix (`KAN-13`), and audited final PA#2 submission deliverables |
| Atlassian MCP | Read assigned Jira tasks (`KAN-11`, `KAN-12`, `KAN-13`) and acceptance criteria; write transitions returned `Unauthorized: rejected by transport`, so ticket statuses were updated directly in Jira |

### Changed / Rejected

#### LOG-009: Control-character regex lint failure, strict header typing, and secret-scanner compatibility (`KAN-12`)

- Observed: Before committing `KAN-12`, `pnpm lint` failed with 4 Biome `lint/suspicious/noControlCharactersInRegex` errors on the regex validating forbidden control characters in `note` (`apps/api/src/plans-save/schema.ts`), and `pnpm typecheck` failed with `TS2345` in `apps/api/tests/contract/post-plans-save.test.ts` because Node's `OutgoingHttpHeaders` permits numeric header values in `assertProblemDetails`. Additionally, `scripts/scan-secrets.mjs` inspects literal assignments `>= 8` characters on names matching `token|secret|api_key`, which can trigger false findings on naively named test JWT fixtures.
- Rejected: suppressing Biome lint errors with ignore comments, relaxing TypeScript strictness, or editing `scripts/scan-secrets.mjs` to exclude test files.
- Changed: replaced the regex with an explicit `hasForbiddenControlChars()` char-code loop in `apps/api/src/plans-save/schema.ts`, typed `assertProblemDetails` headers as `Record<string, string | number | string[] | undefined>`, and used non-sensitive fixture names (`DEFAULT_LOCAL_HMAC_KEY`, `bearerHeader`) so `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `vitest run` (`29/29`), `pnpm test:security` (`24/24`), and `pnpm secrets:check` (`0` findings) all passed cleanly in PR #8 (`7b92458`).

#### LOG-010: Closure ordering failure in concurrent `409 idempotency-in-progress` contract test (`KAN-12`)

- Observed: On the initial local Vitest run for `KAN-12`, `28/29` tests passed while the concurrent duplicate request test threw `ReferenceError: Cannot access 'gatePromise' before initialization` because the test barrier closure referenced a `let` binding before initialization.
- Rejected: skipping the concurrent in-flight lock contract assertion or falling back to flaky `setTimeout` delays.
- Changed: rewrote the test synchronization helper in `apps/api/tests/contract/post-plans-save.test.ts` with two explicit promises (`firstEntered` and `waitGate`) so the overlapping second request deterministically hits the in-flight idempotency lock and verifies `409 idempotency-in-progress` with `Retry-After: 1` before releasing the first request.

#### LOG-011: Two-phase push sequencing for deliberate contract break & separate screenshot PR (`KAN-13`)

- Observed: Pushing both the contract-breaking commit and the fix commit to `KAN-13` before opening PR #10 would cause GitHub Actions to run only on the final green head, losing the required red CI proof for Criterion 6. Committing PNG screenshots directly into PR #10 would also pollute the code-only break/fix diff. Furthermore, GitHub's "Update branch" merged `main` into `origin/KAN-13` (`eea3dd0`) while PR #10 was open.
- Rejected: pushing both commits together, rebasing or force-pushing over `eea3dd0`, or mixing screenshot files into PR #10.
- Changed: pushed Commit 1 (`ae6f47b`, modifying only `apps/api/src/plans-save/route.ts` with zero test changes) first and verified GitHub Actions failed exclusively on `test` (`45657450555` / `45657558258`, with `lint`, `format-check`, and `typecheck` green), then fast-forwarded `origin/KAN-13` (`eea3dd0`) and pushed code-only Commit 2 (`8ca561b` -> green CI `45657847229`, merged `c6d28fa`), and submitted the 3 screenshots separately via PR #11 (`KAN-13-evidence`, `86bcf6f`).

## Model and spending policy

- Selected provider/model: Groq API, `openai/gpt-oss-20b`, intended Free Plan.
- Estimated provider cost per plan: $0 while eligible for the verified Free Plan,
  excluding hosting/infrastructure. No runtime cost benchmark was performed.
- Paid API budget: $0/month; no paid upgrade or automatic paid fallback.
- This policy is not a configured provider cap. [Groq spend limits](https://console.groq.com/docs/spend-limits)
  are a paid-tier control. Free Plan account/quota evidence and acceptance of
  that alternative for the spending-cap rubric remain external requirements.

## Remaining evidence

- Final team sign-off on `SELF_ASSESSMENT_REPORT.md`, final `pa2` tag on `main` + green tag CI run, and external redacted Groq Free Plan dashboard evidence if available.

## PA5 KAN-66 · Private visits

Codex integrated the latest route changes while preserving stop reports and exercised a real Chromium sign-in against disposable PostgreSQL. The browser confirmed persisted preferences, a 403 before check-in, all five ratings and the visited map. Local screenshots are labeled separately from public observations.

Codex added account-scoped PostgreSQL visits, a journal, map and review tests. The first API regression failed on the unknown venue. Filtering the source catalog broke candidate-eligibility.test.ts, so we kept source records and filtered candidates only. Local pnpm check and a PostgreSQL 17 reconnect passed. [Public checks and release gaps](docs/PA5/KAN-66.md).
