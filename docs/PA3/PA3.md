# PA#3 · AI Travel Planner

[Public site](https://ai-travel-planner-pa3-hcmus.onrender.com/) · [Trip planner](https://ai-travel-planner-pa3-hcmus.onrender.com/chuyen-di) · [Demo access](#public-demo-access) · [Recording](#demo-recording) · [Run the evaluator](#data-and-reproducibility) · [Self-assessment, 97/100](SELF_ASSESSMENT_REPORT.md)

**CSC13114 · 23KTPM1 · 15 December 2026.** The [Classroom extension](https://classroom.google.com/c/ODg3NzU2NDgwNjA1/p/OTAyODIxODk0NzUx) sets the deadline at 22:00 ICT. The public service must remain available until the PA#4 marks are released.

## Demo recording

**[Watch the PA#3 demo walkthrough (Google Drive)](https://drive.google.com/file/d/1O-acgcwfSjTaGXVm68w0P_J3_KtuwhIZ/view?usp=drive_link).** The recording walks through the public deployment from search and group caps through Groq suggestions, both confirmations, backend validator feedback and Save.

## Public demo access

The team has four verified test accounts with synthetic data. To keep credentials out of the public repository, the four sign-ins are provided privately with the Classroom submission (and available on request from the team). The accounts belong to one group. Each participant needs a separate browser profile so that signing in does not replace another session. Allow about a minute for the first request after Render Free has been idle.

| Account | Role | How to use it | Cap in the recorded group check |
| --- | --- | --- | ---: |
| 1 | Owner | Open **Nhóm của bạn** and copy **Liên kết**. Create and save the plan. | VND 550,000 |
| 2 | Member | Join the owner's group and compare **Lịch đã lưu** before and after Save. | VND 500,000 |
| 3 | Member | Join and set a personal cap and interests. | VND 450,000 |
| 4 | Member | Join and set the lowest cap to test the group limit. | VND 400,000 |

After a fresh sign-in, members should open the owner's invitation and choose **Tham gia nhóm**, or paste the link or code into **Vào nhóm**. Each member saves their own settings. The owner refreshes the member list to check the four caps. The amounts above are the values from the [four-session test](../../docs/evidence/KAN-29.md). The shared account data can change between demonstrations.

### Walkthrough

1. Search for [Bến Thành](https://ai-travel-planner-pa3-hcmus.onrender.com/?category=market&district=Qu%E1%BA%ADn+1&price=2&at=2026-12-27T09%3A00#kham-pha), open its [menu and hours](https://ai-travel-planner-pa3-hcmus.onrender.com/dia-diem/p079), then choose **Lập lịch từ điểm này**. The planner prefills the starting point.
2. In **Thông tin**, set the date, hours and group budget. Choose **Tự động** or a target of 1–12 stops. For a four-person example, enter VND 1,600,000 and use the caps above. The equal share is VND 400,000 per person. Select **Tìm gợi ý**.
3. In **Chọn điểm**, check the ranking source and the 8–12 suggestions. Pin a place with **Ghim**, exclude another with **Bỏ qua** and press **Xác nhận** before the timer expires. This first confirmation starts scheduling.
4. In **Xem & lưu**, check the numbered visits, travel and break times, menu items and cost per person. Drag a visit by its handle or use the up and down buttons. An infeasible move leaves the previous order intact. To exercise validation, enter an arrival outside the trip window, press **Kiểm tra lại**, then correct the time and check again.
5. Refresh the second account's calendar. The new draft must still be private. On the owner account, press **Lưu lịch trình** for the second confirmation. Refresh the member's **Lịch đã lưu** and open the trip date. The saved schedule should appear once.

## Public acceptance checks

### Revision and deployment

[PR #32](https://github.com/tqthienda1/AI-Travel-Planner/pull/32) introduced the current planner. Render marked [`83a81b2`](https://github.com/tqthienda1/AI-Travel-Planner/commit/83a81b217ac41ca4b3cc952722c176febc5e249b) live after a manual deployment on Render. The service tracks `main` with **After CI Checks Pass** enabled. Subsequent documentation updates through [`b761370`](https://github.com/tqthienda1/AI-Travel-Planner/commit/b761370) keep the same application code; all four [CI jobs on `b761370`](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/49553032668) passed.

Next.js and Fastify run together on Render Free. Neon Free hosts PostgreSQL 17 in Singapore. Google Apps Script handles account mail. The [account evidence](../../docs/evidence/KAN-28.md) distinguishes public email delivery from local verification and reset tests. See [deployment instructions](../../docs/deployment.md) for setup.

### Public pages checked on 15 December

| Check | Observed result |
| --- | --- |
| Navigation | Home, [trips](https://ai-travel-planner-pa3-hcmus.onrender.com/chuyen-di), [place details](https://ai-travel-planner-pa3-hcmus.onrender.com/dia-diem/p002) and [credits](https://ai-travel-planner-pa3-hcmus.onrender.com/nguon-anh) returned HTTP 200. The three legacy paths returned 307. The trip redirect preserved `origin=p001`. An unknown path and an unknown place returned 404. |
| Filters | [The history museum at 09:00](https://ai-travel-planner-pa3-hcmus.onrender.com/?q=bao+tang+lich+su&category=museum&district=Qu%E1%BA%ADn+1&price=2&at=2026-12-27T09%3A00#kham-pha) matched museum, District 1 and price level 2. Changing just the category, district or price excluded it. |
| Opening periods | The same museum appeared at 09:00 and 13:00 on Sunday 27 December. It disappeared at 11:30 and 12:00 during the midday break, and at 09:00 on Monday 28 December when the museum was closed. |
| Menu and sources | The detail page included the menu, hours and credits for OpenStreetMap, Wikimedia and Open-Meteo. The [catalog tests](../../apps/web/tests/venue-photos.test.ts) cover 150 places, with 92 venue or building photos and 58 labelled illustrations. Public examples include [p004](https://ai-travel-planner-pa3-hcmus.onrender.com/dia-diem/p004) and [p104](https://ai-travel-planner-pa3-hcmus.onrender.com/dia-diem/p104). |
| Browser assets | We inspected the 11 distinct same-origin JavaScript files referenced by the four main pages. The scan found no Groq key pattern, server key variable, database connection string or public secret variable in those files. |

### Recorded group and model checks

The following earlier production checks used four independent sessions. The latest public page checks above did not repeat the signed-in writes or call Groq.

- [Invitations and caps](../../docs/evidence/KAN-29.md). An unknown invitation returned 404. Attempts to edit another person's cap returned 403 `OWN_CAP` in both directions. Reloading the group preserved all four caps.
- [Two confirmations](../../docs/evidence/KAN-30.md). The owner received 12 live choices, pinned `p003` and removed `p136`. Early Save returned 409. A guest could neither confirm nor save the private draft. No new schedule appeared for the guest before Save.
- [Direct Save checks](../../docs/evidence/KAN-34.md). Invalid hours, unknown places, invented items and insufficient travel time produced matching review errors and HTTP 422 on Save. After correction, the six-stop itinerary cost VND 340,000 each, or VND 1,360,000 against a VND 1,600,000 group budget. Four members saw one additional plan after two identical saves. The cap, group-total and rain failures were exercised in controlled tests.
- [Public repair trace](../../docs/evidence/KAN-31-traces.md#public-repair-on-15-december-2026). On `1d28f80`, the same run ID linked Groq ranking, a failed pin check at tool call 7, a successful repair at call 10 and two manual reviews. The team left this draft unsaved.

## Run the prototype

Use Node.js 22 and pnpm 9.12.0. Run `pnpm install --frozen-lockfile` and `pnpm check` from the repository root. Configure [local PostgreSQL and mail](../../docs/accounts.md), start `pnpm dev:api` and `pnpm dev:web` in separate terminals, then open [the local planner](http://localhost:3000/chuyen-di). Use **Đăng nhập** then **Đăng ký** and verify the address in the [configured inbox](../../docs/accounts.md#email-delivery). The default local setup ranks places offline.

PostgreSQL persists accounts, sessions, group preferences and saved schedules. Private proposals expire after one hour or an API restart. The browser stores form fields and trip titles per account on that device. Titles do not appear on another device. Group members see the saved itinerary through the backend.

### Full-day coverage

The web form plans one day. `stopCount` is either `"auto"` or an integer from 1 to 12. For 8–12 visits the shortlist favors shorter, affordable options. The owner can pin up to the target or, in automatic mode, every suggested place. The [scheduler](../../apps/api/src/planner/day.ts) works forward from arrival times, normally allowing 5–9 minutes between travel and the next visit. It can remove optional breaks or finish early. If fewer stops fit, the review shows the shortfall. A missing pin blocks confirmation.

The server reuses directed travel times from route search and checks the longest inter-stop leg separately with `get_travel_time`. Three proposal calls, one travel lookup, up to six menu calls, cost calculation and validation fit within 12 calls. In the [stop-count tests](../../apps/api/tests/stop-count.test.ts), a 12-food-stop case used exactly 12 calls. A separate offline 12-stop example used eight calls. The final validator checks every leg independently.

The [review screen](../../apps/web/app/trips/new/stop-list.tsx) keeps each stop's menu items and visit length when the owner reorders the trip. The server accepts only a permutation of the confirmed stops, recalculates times and checks the new order. [Reorder tests](../../apps/api/tests/reorder.test.ts) cover rejected changes, a wait for dry weather, edited items and privacy until Save. Manual review and Save use backend validation outside the agent loop.

The [CLI](../../apps/api/src/planner/cli.ts) and older callers that omit the target retain the original scheduling policy. For a single day of at least eight hours, that policy aims for five to seven stops across the requested window. The [two-day CLI](../../apps/api/tests/two-day-cli.test.ts) shares the profile and search calls. Each day has a weather lookup, a menu lookup, one directed travel lookup, cost and validation, for at most 2 + 2 × 5 = 12 calls. The second stop may drop out if time or spending limits require it.

### Schedule repair (KAN-33)

One request shares **two repair rounds, 12 tool calls and 90 seconds** across ranking and scheduling, including both CLI dates. The web timer starts before the weather request and runs during place selection. A failed ranking consumes a repair before another model attempt. A failed schedule check may trigger shorter visits, a different pin order or a cheaper food or drink of the same kind. The code never substitutes a concession ticket.

Each schedule repair calls `validate_plan` again and recalculates costs on the server. The [repair loop](../../apps/api/src/planner/agent.ts) keeps the [best checked draft](../../apps/api/tests/best-draft.test.ts) with its own errors and costs. If the limit arrives before any schedule has been checked, the owner sees the selection and a red warning. A warning or unresolved validation error blocks Save. The owner can press **Làm lại** to restart. The [repair tests](../../apps/api/tests/repair.test.ts) cover late selection, changed caps and shared limits.

### Backend validation

The [API](../../apps/api/src/planner/routes.ts) derives membership from the session. The [validator](../../apps/api/src/planner/catalog.ts) checks every manual edit submitted for review and checks again on Save. Review can return HTTP 200 with rule errors. Invalid saves return 422. A missing session returns 401, another member's private draft returns 403 and a premature Save returns 409. A repeated accepted Save returns the original plan.

| Rule | Backend check | Error codes |
| --- | --- | --- |
| V1 | Each place exists and each person selects an item from that place's menu. | `PLACE`, `ITEM` |
| V2 | Each visit fits one opening period and the trip window. | `HOURS` |
| V3 | Each gap covers directed motorbike travel, including the trip from the origin. | `TRAVEL` |
| V4 | Each person's total stays within the lowest applicable cap and all spending fits the group budget. | `CAP`, `TOTAL` |
| V5 | Each forecast hour of an outdoor visit within seven days has rain probability at most 60%. | `RAIN`, `FORECAST` |

The [direct Save tests](../../apps/api/tests/validator-save.test.ts) compare review and Save errors and verify that rejected changes remain private. The [eligibility tests](../../apps/api/tests/candidate-eligibility.test.ts) exclude places missing hours, a ticket price or a menu before ranking.

## Data and reproducibility

Run the [agent command](../../README.md#local-development) from the repository root with the frozen dependencies installed. It takes a data directory, a requests file and a fresh output folder. The default run needs no model credentials and writes `plans.jsonl`, `tool-log.jsonl` and `audit.jsonl`.

The checked release is [50d277c](https://github.com/DuyITLOR/ai-travel-planner/tree/50d277c98b1d2ab16016517033f3188ac5a56fa6/data). It contains 150 places, 602 items and 150 directed travel nodes. The frozen weather file is copied from the [class dev set](https://classroom.google.com/c/ODg3NzU2NDgwNjA1/m/OTAyODI5NzAyODA3/details). The CLI verifies the three pinned catalog files and reads weather from the supplied folder. It never fetches a forecast. The web API requests Open-Meteo within the seven-day window and excludes outdoor stops if the forecast cannot be loaded.

```sh
node data/travel-eval/eval.mjs --data data/atp-data-export --check-data
pnpm agent data/atp-data-export data/travel-eval/dev-set/requests.jsonl runs/local
node data/travel-eval/eval.mjs --data data/atp-data-export --requests data/travel-eval/dev-set/requests.jsonl --plans runs/local/plans.jsonl --tools runs/local/tool-log.jsonl --json runs/local/report.json
```

### KAN-35 results on 15 December 2026

The refreshed [offline run](../../runs/pa3-offline/report.json) used a clean worktree at `2964410`. The recorded Groq run used [main at ac5b69e](https://github.com/tqthienda1/AI-Travel-Planner/commit/ac5b69eee5b118b6e25d16180eb425a8a6c27d59) with Node 22.22.2 and pnpm 9.12.0. We compared the Git blobs for places, menu items and the travel matrix with [release 50d277c](https://github.com/DuyITLOR/ai-travel-planner/tree/50d277c98b1d2ab16016517033f3188ac5a56fa6/data). All three matched. The evaluator and requests were unchanged from the [class input import](https://github.com/tqthienda1/AI-Travel-Planner/commit/67bef1e). The data check found 150 places, 602 menu items, 150 travel nodes, nine days of weather and no warnings.

| Run | Plans | Stops | Valid tool calls | Violations | Over budget | p90 | Slowest | Max calls per plan |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Offline](../../runs/pa3-offline/report.json) | 12/12 | 54 | 134/134 | 0 | 0 | 0.032 s | 0.058 s | 12 |
| [Groq](../../runs/pa3-groq/report.json) | 12/12 | 49 | 134/134 | 0 | 0 | 2.072 s | 2.183 s | 12 |

### Reproduction check

On the branch updated from `fda26c1` we re-scored both archived runs using the [published evaluator](../../data/travel-eval/eval.mjs). Each regenerated JSON report matched its committed report byte for byte. A fresh offline run reproduced all 12 plans after excluding elapsed seconds and matched all 134 tool records. The table above reports the original timings.

The [offline run](../../runs/pa3-offline/) has two visits per day for `d04` and `d10`. The [recorded Groq run](../../runs/pa3-groq/) predates the two-day improvement and has one visit per day for those requests. The evaluator checks feasibility and tool structure. The [group tests](../../apps/api/tests/gates.test.ts) and [privacy tests](../../apps/api/tests/review-privacy.test.ts) cover the two confirmations separately.

To verify the submitted ZIP, extract it and run the following commands from its root. Compare each new JSON file with `report.json` in the corresponding run folder.

```sh
node data/travel-eval/eval.mjs --data data/atp-data-export --requests data/travel-eval/dev-set/requests.jsonl --plans runs/pa3-groq/plans.jsonl --tools runs/pa3-groq/tool-log.jsonl --json runs/recheck-groq.json
node data/travel-eval/eval.mjs --data data/atp-data-export --requests data/travel-eval/dev-set/requests.jsonl --plans runs/pa3-offline/plans.jsonl --tools runs/pa3-offline/tool-log.jsonl --json runs/recheck-offline.json
```

### Holidays and rain

The CLI reads each date's `holiday` from the supplied `weather.json`, even outside the rain window. The Home filters, opening badges and planner API share the same holiday rules. The web server uses the [class calendar](../../data/atp-data-export/weather.json) first. For other dates it recognises selected fixed holidays plus the first day of Tết and Hùng Kings' Day in 2026 and 2027. The [calendar](../../packages/shared/src/holidays.ts) covers the named dates only. It does not infer substitute days off or entire holiday breaks. Sources include the government notices for [Tết 2026](https://xaydungchinhsach.chinhphu.vn/danh-sach-dia-diem-ban-phao-hoa-cua-34-tinh-thanh-chao-nam-moi-binh-ngo-2026-119260212095133877.htm), [Hùng Kings' Day 2026](https://xaydungchinhsach.chinhphu.vn/chi-tiet-thoi-gian-ke-hoach-to-chuc-gio-to-hung-vuong-le-hoi-den-hung-va-tuan-van-hoa-du-lich-dat-to-2026-119260329161504959.htm) and the [2027 calendar](https://xaydungchinhsach.chinhphu.vn/lich-nghi-tet-nghi-le-2027-119261115134738791.htm).

The agent and final validator use the same opening periods. The [class catalog](../../data/atp-data-export/README.md) stores exceptions as prose. The reviewed closure for Ba Lù (`p141`) excludes it on the first day of Tết. If no special hours are documented, the usual weekday hours, breaks and closures apply. Longer hours mentioned only in notes cannot extend the periods accepted by the [scorer](../../data/travel-eval/eval.mjs). On holidays the model receives a per-place indication of whether holiday opening is documented. Users see a reminder to check the hours.

Day one is the request's `asOf` date or today in Ho Chi Minh City. Through day seven, each hour touched by an outdoor visit must have a forecast of at most 60%. A visit ending at 10:00 excludes the 10:00 hour. A missing hour blocks outdoor visits that overlap it. The scheduler retries at the next hour within the same opening period, subject to the trip end and minimum visit length. Save refreshes the forecast. If validation fails, subsequent reviews use that latest result, including an unavailable forecast. From day eight the rain rule is inactive. The [API tests](../../apps/api/tests/weather.test.ts) use simulated forecasts and the [CLI test](../../apps/api/tests/weather-cli.test.ts) uses temporary files with network requests blocked. The class dev set alone has no holiday or hour above 60%.

## Live Groq evaluation

### Web evidence (KAN-31)

Groq `openai/gpt-oss-20b` ranks eligible places and proposes periods. The [server](../../apps/api/src/planner/agent.ts) validates the ranking schema, checks IDs and rating counts, builds the schedule and calculates costs. The model receives only place information and allowed interests. Names, email addresses, account IDs, budgets and credentials stay out of the prompt.

The seven tools are `get_profile`, `search_places`, `get_menu`, `get_travel_time`, `get_weather`, `compute_cost` and `validate_plan`. [Fake-provider tests](../../apps/api/tests/kan31.test.ts) cover invalid output, provider failure and the shared limits. The server validates arguments before dispatch.

| Production evidence | What it establishes |
| --- | --- |
| [Early ranking on `39c04b4`](https://github.com/tqthienda1/AI-Travel-Planner/blob/39c04b4/apps/api/src/planner/routes.ts) | At 11:38:36 and 11:42:56 ICT on 15 December, the owner recorded two `planner.ranking` events with `source=groq`, HTTP 200, one attempt each and no warnings. The screen showed **Groq AI** and four ratings per suggestion. The screenshot alone cannot identify which request it shows. |
| [Correlated run on `1d28f80`](../../docs/evidence/KAN-31-traces.md#public-repair-on-15-december-2026) | At 14:18:55 ICT a single run ID connected proposal, confirmation and two reviews. The first provider ranking succeeded. Scheduling required one repair to keep both pins. A manual edit then failed `HOURS` and `TRAVEL`, and correction cleared both errors. |

### Correlating web requests

Match the `x-planner-run-id` response header to `planner.ranking` and `planner.trace` in Render logs. The [trace guide](../../docs/evidence/KAN-31-traces.md) explains the difference between ranking attempts, repairs and cumulative tool calls. Share only redacted results.

| Current UI | Ranking source | Meaning |
| --- | --- | --- |
| **Groq AI** | `groq` | The server accepted the ranking. Check for a successful provider status and no warning. |
| **Gợi ý có sẵn** with a warning | `fallback` | The server displayed local alternatives after a failed attempt. The draft cannot be saved. |
| **Gợi ý có sẵn** without a warning | `offline` | Live ranking was disabled. |
| Too few eligible places | `unavailable` | Fewer than eight candidates were available. |

### Local demo and recorded CLI run

The [Groq audit](../../runs/pa3-groq/audit.jsonl) contains 14 successful model responses for 12 requests covering 14 days. The [plans](../../runs/pa3-groq/plans.jsonl) and [tool log](../../runs/pa3-groq/tool-log.jsonl) are the inputs to the [committed evaluation](../../runs/pa3-groq/report.json). The recorded batch used (11,936 input + 5,126 completion tokens) ÷ 12 ≈ 1,422 tokens per plan. Within the verified free allowance, 1,422 × USD 0 per token = **USD 0 per plan** for model usage. This excludes hosting and assumes no paid fallback. See the [cost policy](../../README.md#model-cost-and-zero-spend-policy).

For a separately approved live demo, configure the private server profile described in the [README](../../README.md#local-development). Run `pnpm dev:api:groq` in place of `pnpm dev:api`. For a new live CLI run, use `pnpm agent:groq data/atp-data-export data/travel-eval/dev-set/requests.jsonl runs/groq-repeat` with a fresh output folder. Keep credentials outside the repository and out of the web process. Neither the offline checks nor re-scoring requires a live request.

## Verification and packaging

The [self-assessment](SELF_ASSESSMENT_REPORT.md) maps all seven criteria to evidence and explains the three deductions. The [AI log](../../AI-LOG.md) records the implementation, rejected approaches and verification checks. On a clean checkout of application revision `83a81b2`, `pnpm check` passed lint, formatting, all three package type checks, 172 Vitest tests, 24 scanner regressions and the secret scan; [CI on `b761370`](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/49553032668) passed all four required jobs.

- **Submission archive:** packaged from the `pa3`-tagged commit on `main` (including `.git`) as `23127219-23127482-23127484_97.zip`, with `PA3.md`, `AI-LOG.md` and `SELF_ASSESSMENT_REPORT.md` in English at the repository root.
- **Offline re-scoring:** extract the archive and run the two `eval.mjs` commands under [Reproduction check](#reproduction-check) to verify both committed reports without model credentials.
- **Before tagging `pa3`:** merge this recording update into `main`, tag `pa3` and include the four synthetic demo sign-ins privately with the Classroom submission.
