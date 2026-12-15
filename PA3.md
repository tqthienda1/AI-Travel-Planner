# PA#3 · AI Travel Planner

**[Public prototype](https://ai-travel-planner-pa3-hcmus.onrender.com/), 15 December 2026.** The revised Classroom deadline is 15 December at 22:00 ICT. The [extension announcement](https://classroom.google.com/c/ODg3NzU2NDgwNjA1/p/OTAyODIxODk0NzUx) supersedes earlier dates. The recording is pending. The [self-assessment](SELF_ASSESSMENT_REPORT.md) totals **97/100**. Use the suffix `_97.zip` after the three student IDs in ascending order.

## Public demo access

The [deployed revision](https://github.com/tqthienda1/AI-Travel-Planner/commit/1d28f801fb6eee0f0222775799eac9f8e125e453) runs Next.js and Fastify on Render Free with PostgreSQL 17 on Neon Free in Singapore. Allow about a minute for the first request after inactivity. The public site uses Groq for ranking. The [latest public trace](docs/evidence/KAN-31-traces.md#public-repair-on-15-december-2026) shows one successful ranking and one schedule repair. Account email uses [Google Apps Script](docs/deployment.md#google-apps-script). Use the four verified demo accounts for group testing.

1. Obtain the assigned demo credentials privately from the operator. Use separate browser profiles. Account 1 owns the shared group.
2. Sign in and open [the trip page](https://ai-travel-planner-pa3-hcmus.onrender.com/trips/new). Accounts 2–4 should open the owner's invitation and accept it after each fresh sign-in to return to that group.
3. Check the saved plans for 26 and 27 December 2026. Only the owner can prepare a new proposal. Check its visibility from another profile before and after Save.

On 15 December, Chrome displayed the Bến Thành search results, [place details](https://ai-travel-planner-pa3-hcmus.onrender.com/places/p079), photograph, menu, map link and source credits. Four independent HTTPS sessions verified sign-in, group membership, draft privacy and access after Save. After a Render service restart, all four signed in again and retrieved the saved plan. See [deployment and account setup](docs/deployment.md).

On revision `5be30c4`, registration and password recovery sent two messages to a separate test address in the sender's Gmail inbox. Both links pointed to the public origin and had active records in PostgreSQL. This check covered delivery to that mailbox. It did not redeem the links or change a password.

## Public acceptance checks

On 15 December 2026 the team checked the public application using four independent HTTPS sessions. [Detailed account evidence](docs/evidence/KAN-28.md) distinguishes email delivery on Render from the local PostgreSQL reset and session tests.

- **Photo coverage.** The [catalog test](apps/web/tests/venue-photos.test.ts) and local HTTP checks cover all 150 detail pages. Of these, 92 use a venue or building photo and 58 use a labelled illustration. On the deployed site we checked [the city museum](https://ai-travel-planner-pa3-hcmus.onrender.com/places/p004), [the labelled food illustration](https://ai-travel-planner-pa3-hcmus.onrender.com/places/p104) and [all 12 credit groups](https://ai-travel-planner-pa3-hcmus.onrender.com/photo-credits). Both source WebP files matched the repository byte for byte and the optimized image requests returned HTTP 200.
- **Search.** [Bến Thành at 09:00](https://ai-travel-planner-pa3-hcmus.onrender.com/?category=market&district=Qu%E1%BA%ADn+1&price=2&at=2026-12-27T09%3A00) matched market, District 1 and price level 2 on 27 December. Changing just one filter to museum, District 3, price level 4 or the 22:00 closing time excluded it.
- **Opening periods.** With the name, district, price and category held constant, the deployed search returned `p002` at 09:00 and 13:00 on Sunday 27 December, excluded it at 11:30 and noon during its break, and excluded it at 09:00 on Monday 28 December when closed.
- **Browser assets.** A read-only check on 15 December examined the HTML for Home, trip creation and the market detail page and the ten distinct same-origin scripts referenced by those pages. Neither the configured Groq key nor a matching key pattern was found in those responses. This check covers the assets loaded by those pages.
- **[Invitations and budgets](docs/evidence/KAN-29.md).** The group recovered from an invalid invitation. Caps of VND 550,000, 500,000, 450,000 and 400,000 survived reloading the group. Both cross-member cap changes returned 403 and left the amounts unchanged.
- **[Privacy and Save](docs/evidence/KAN-30.md).** The owner obtained 12 live choices with no warning, pinned p003 and excluded p136. Early Save returned 409. A guest could neither confirm nor save the owner's draft. The group saw no new itinerary after selection, edits or review.
- **[Backend validation](docs/evidence/KAN-34.md).** Invalid hours, unknown places, unknown menu items and missing travel time produced matching review errors and 422 responses on direct Save. After correction, the owner saved a six-stop plan for 27 December. The VND 1,360,000 total was within the VND 1,600,000 budget. All four sessions saw exactly one additional schedule after a retry.

## Run the prototype

Use Node 22 and pnpm 9.12.0. Run `pnpm install --frozen-lockfile` and `pnpm check`. Configure [PostgreSQL](docs/accounts.md), then start `pnpm dev:api` and `pnpm dev:web` in two terminals. Open [the planner](http://localhost:3000/trips/new). The website proxies JSON requests to Fastify on port 3001.

1. From Home, try searching for Bến Thành. Check the details and menu. Start a trip and select a specific place for the starting point.
2. Register using **Đăng nhập** and **Đăng ký**. Verify the email using the [configured inbox](docs/accounts.md#email-delivery). Open the group invitation in three separate browser profiles. Sign in with a different verified account in each, accept the invitation and set a cap, then refresh the owner's member list.
3. Choose a date, hours and total budget. Request suggestions, pin one place, remove another and confirm. Review the generated times, menu choices and cost per person. Change one time, recheck and correct any violation.
4. Refresh the second browser before and after Save. Only the saved schedule should appear. The browser's local form draft never publishes a schedule.

Accounts, sessions, group preferences and saved schedules survive API restarts in PostgreSQL. Private proposals expire after one hour or an API restart. The current web form covers a single day. The CLI supports the one- and two-day dev requests. The web and CLI use the same [schedule repair loop](apps/api/src/planner/agent.ts).

### Full-day coverage

The local web planner accepts `stopCount` as `"auto"` or an integer from 1 to 12. For 8–12 requested visits, the shortlist favors shorter, affordable stops. The [scheduler](apps/api/src/planner/day.ts) works forward from arrival times and can finish early. A target is a preference. Pins must be included, and removed places never re-enter the route. Opening hours, rain, participant caps, limited choices and travel can shorten a plan.

The server reuses exact directed travel times already computed while comparing routes. It checks the longest inter-stop leg with a single `get_travel_time` call using the published `from` and `to` arguments. For a 12-stop route, three proposal calls and this travel lookup leave up to six detailed menu calls and two final calls for cost and validation. The validator independently checks every leg. The [stop-count tests](apps/api/tests/stop-count.test.ts) exercise all twelve targets and the shared call limit.

The CLI and older requests without a stop preference retain the previous scheduling policy. For a single-day window of at least eight hours, it aims for five to seven distinct stops spread across the requested hours. Period suggestions include travel from the origin. Groq ranks the candidates. The server retains up to 96 partial routes per step for each stop count and compares completed routes across counts. A shorter route can win on evening coverage, meal timing, ranking, variety, travel or idle time.

Place search retains each default item and the travel time from the starting point on the server. Scheduling reuses the first leg, looks up subsequent legs and prioritises detailed menus for meals. It reserves calls for cost calculation and validation. Seven stops can fit in 12 calls. Short windows keep the compact flow. The two-day CLI path shares profile and place search across dates. Each day can use one weather lookup, one detailed menu, one directed inter-stop travel lookup, cost calculation and validation. Two dates therefore fit in 2 + 2 × 5 = 12 calls. The first leg and the other default item come from the same search. If the second stop cannot fit the time or spending limit, the scheduler can retain a single checked stop.

Run `pnpm exec vitest run apps/api/tests/full-day.test.ts` for [coverage tests](apps/api/tests/full-day.test.ts), including the Bến Thành regression and the private web draft.

### Schedule repair (KAN-33)

One request shares **two repair rounds, 12 tool calls and 90 seconds** across ranking and scheduling, including multiple CLI dates. On the web, the run clock starts before the weather request and continues while the owner selects places. A failed ranking consumes a repair before the next model attempt. Only an explicit selection starts scheduling. The server checks the first draft, then uses the errors to shorten visits, try missed pins first or choose a cheaper food or drink of the same kind. It never substitutes a concession ticket. Repairs may omit optional stops but cannot confirm a draft with a missing pin or a removed place.

Each revised draft gets a new `validate_plan` call, which recalculates costs on the server. Identical menu and directed travel lookups can be reused within that build. If the remaining calls cannot cover the required lookups and validation, the agent stops. A warning or unresolved error blocks confirmation and Save. A corrected itinerary is still private until the owner presses Save and the backend checks it again. Manual edits and Save do not trigger automatic rewrites.

When a repair fails, the server keeps the [best checked draft](apps/api/tests/best-draft.test.ts) with its own costs and errors. It prefers a valid plan, then nonempty attempts with fewer errors, more pins, more stops and lower cost in that order. A warning keeps the result private. If no check finished, the owner can still see the selected places and restart.

Step 2 shows the approximate time left for both selection and scheduling. The server enforces the deadline even if the browser timer lags. If it expires, use **Làm lại** to request fresh suggestions. The one-hour draft lifetime does not extend the 90-second limit.

Run `pnpm exec vitest run apps/api/tests/repair.test.ts` for the [fake ranking and Fastify tests](apps/api/tests/repair.test.ts). They cover reordering a morning pin before an afternoon visit, finding a cheaper drink after a cap cut with no pins, shared limits and both confirmation gates.

## Data and reproducibility

The checked release is [50d277c](https://github.com/DuyITLOR/ai-travel-planner/tree/50d277c98b1d2ab16016517033f3188ac5a56fa6/data). It contains 150 places, 602 items and 150 directed travel nodes. The frozen weather file is copied from the [class dev set](https://classroom.google.com/c/ODg3NzU2NDgwNjA1/m/OTAyODI5NzAyODA3/details). The CLI verifies the three pinned catalog files and reads weather from the supplied folder. It never fetches a forecast. The web API requests Open-Meteo within the seven-day window and excludes outdoor stops if the forecast cannot be loaded.

```sh
node data/travel-eval/eval.mjs --data data/atp-data-export --check-data
pnpm agent data/atp-data-export data/travel-eval/dev-set/requests.jsonl runs/local
node data/travel-eval/eval.mjs --data data/atp-data-export --requests data/travel-eval/dev-set/requests.jsonl --plans runs/local/plans.jsonl --tools runs/local/tool-log.jsonl --json runs/local/report.json
```

### KAN-35 results on 15 December 2026

The refreshed [offline run](runs/pa3-offline/report.json) used a clean worktree at `2964410`. The recorded Groq run used [main at ac5b69e](https://github.com/tqthienda1/AI-Travel-Planner/commit/ac5b69eee5b118b6e25d16180eb425a8a6c27d59) with Node 22.22.2 and pnpm 9.12.0. We compared the Git blobs for places, menu items and the travel matrix with [release 50d277c](https://github.com/DuyITLOR/ai-travel-planner/tree/50d277c98b1d2ab16016517033f3188ac5a56fa6/data). All three matched. The evaluator and requests were unchanged from the [class input import](https://github.com/tqthienda1/AI-Travel-Planner/commit/67bef1e). The data check found 150 places, 602 menu items, 150 travel nodes, nine days of weather and no warnings.

| Run | Plans | Stops | Valid tool calls | Violations | Over budget | p90 | Slowest | Max calls per plan |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Offline](runs/pa3-offline/report.json) | 12/12 | 54 | 134/134 | 0 | 0 | 0.032 s | 0.058 s | 12 |
| [Groq](runs/pa3-groq/report.json) | 12/12 | 49 | 134/134 | 0 | 0 | 2.072 s | 2.183 s | 12 |

Use a fresh output directory for each run. These results supersede the earlier 32-stop runs. The scorer measures validity and tool structure. It does not assess recommendation quality or the web confirmations. The [two-day regression](apps/api/tests/two-day-cli.test.ts) checks that d04 and d10 each have two stops per day offline. The earlier live Groq batch still records one stop per day for those requests. Its scores describe that revision only. Recheck the merged submission and its extracted archive before hand-in.

### Holidays and rain

The CLI reads each date's `holiday` from the supplied `weather.json`, even outside the rain window. The Home filters, opening badges and planner API share the same holiday rules. The web server uses the [class calendar](data/atp-data-export/weather.json) first. For other dates it recognises selected fixed holidays plus the first day of Tết and Hùng Kings' Day in 2026 and 2027. The [calendar](packages/shared/src/holidays.ts) covers the named dates only. It does not infer substitute days off or entire holiday breaks. Sources include the government notices for [Tết 2026](https://xaydungchinhsach.chinhphu.vn/danh-sach-dia-diem-ban-phao-hoa-cua-34-tinh-thanh-chao-nam-moi-binh-ngo-2026-119260212095133877.htm), [Hùng Kings' Day 2026](https://xaydungchinhsach.chinhphu.vn/chi-tiet-thoi-gian-ke-hoach-to-chuc-gio-to-hung-vuong-le-hoi-den-hung-va-tuan-van-hoa-du-lich-dat-to-2026-119260329161504959.htm) and the [2027 calendar](https://xaydungchinhsach.chinhphu.vn/lich-nghi-tet-nghi-le-2027-119261115134738791.htm).

The agent and final validator use the same opening periods. The [class catalog](data/atp-data-export/README.md) stores exceptions as prose. The reviewed closure for Ba Lù (`p141`) excludes it on the first day of Tết. If no special hours are documented, the usual weekday hours, breaks and closures apply. Longer hours mentioned only in notes cannot extend the periods accepted by the [scorer](data/travel-eval/eval.mjs). On holidays the model receives a per-place indication of whether holiday opening is documented. Users see a reminder to check the hours.

Day one is the request's `asOf` date or today in Ho Chi Minh City. Through day seven, each hour touched by an outdoor visit must have a forecast of at most 60%. A visit ending at 10:00 excludes the 10:00 hour. A missing hour blocks outdoor visits that overlap it. The scheduler retries at the next hour within the same opening period, subject to the trip end and minimum visit length. Save refreshes the forecast. If validation fails, subsequent reviews use that latest result, including an unavailable forecast. From day eight the rain rule is inactive. The [API tests](apps/api/tests/weather.test.ts) use simulated forecasts and the [CLI test](apps/api/tests/weather-cli.test.ts) uses temporary files with network requests blocked. The class dev set alone has no holiday or hour above 60%.

## Live Groq evaluation

### Web evidence (KAN-31)

**Local verification, 15 December 2026.** The [ranking tests](apps/api/tests/kan31.test.ts) replace the HTTP transport. They check that the model receives only catalog places and allowed interests, that a model-supplied total fails the strict response schema, and that the server recomputes costs from the menu. The [agent](apps/api/src/planner/agent.ts) restricts the run to get_profile, search_places, get_menu, get_travel_time, get_weather, compute_cost and validate_plan.

Run `pnpm exec vitest run apps/api/tests/kan31.test.ts apps/api/tests/full-day.test.ts apps/api/tests/repair.test.ts`. All 32 tests passed on ac5b69e, including rejection of a thirteenth tool call, fallback after two failed repairs, and cancellation at the original 90-second deadline. These cases use fake providers.

**Public verification.** On 15 December, the owner updated the Render environment for [39c04b4](https://github.com/tqthienda1/AI-Travel-Planner/commit/39c04b459f2cbf0f869be5dd67f36c560af14cf7) and tested the [public planner](https://ai-travel-planner-pa3-hcmus.onrender.com/trips/new). The selection screen showed **Groq AI** with four ratings per candidate and no fallback warning. The request used origin p014, 26 December 2026, 08:00–18:00 and a group budget of VND 2,000,000. The first suggestion was the Ho Chi Minh City Museum of Fine Arts.

The owner supplied two Fastify `planner.ranking` events from Render on 15 December 2026. Both show that the server accepted Groq rankings without fallback. The screenshot does not display a request ID, so it cannot distinguish the two events.

| Time in Vietnam (UTC+7) | source | lastHttpStatus | attempts | repairs | warning |
| --- | --- | ---: | ---: | ---: | --- |
| 11:38:36.988 | `groq` | 200 | 1 | 0 | `null` |
| 11:42:56.536 | `groq` | 200 | 1 | 0 | `null` |

The [API for these earlier events](https://github.com/tqthienda1/AI-Travel-Planner/blob/39c04b4/apps/api/src/planner/routes.ts) records `source=groq` only when the provider is enabled, the agent has submitted a prompt, at least eight candidates are available and the run has no warning. The [selection screen](https://github.com/tqthienda1/AI-Travel-Planner/blob/39c04b4/apps/web/app/trips/new/plan-flow.tsx) uses the same live flag for its label.

To reproduce, sign in as the demo group owner, request suggestions and compare the displayed source with the Fastify `planner.ranking` event for that request. In Render, open **Logs** under **Monitor** and search for `planner.ranking` around the time of the request. Record only the timestamp, source, HTTP status, attempt count, repair count and warning. Exclude account details, prompts, credentials and cookies.

| Web result | Event `source` | Interpretation |
| --- | --- | --- |
| Groq AI | `groq` | The server accepted a provider ranking. Verify a successful `lastHttpStatus`, at least one attempt and no warning. |
| Gợi ý cục bộ, with a warning | `fallback` | The local shortlist replaced an unsuccessful provider result. Even HTTP 200 can return an invalid ranking. |
| Gợi ý cục bộ, no warning | `offline` | Groq was disabled. |
| Too few choices | `unavailable` | No usable shortlist was returned. |

`attempts` counts ranking attempts. An HTTP retry within one attempt does not increase that count. `lastHttpStatus` is the latest status recorded by the adapter, or null if none was recorded. A malformed HTTP 200 response retains its status and triggers fallback. The event describes ranking only. Validation and Save are separate steps.

### Correlating web requests

On `1d28f80`, the same `x-planner-run-id` header linked the proposal, confirmation and two reviews to the Render `planner.ranking` and `planner.trace` events. The [15 December public run](docs/evidence/KAN-31-traces.md#public-repair-on-15-december-2026) ranked eight choices on the first attempt. A `PIN` error at tool call 7 triggered one scheduling repair. Call 10 passed with both pins retained and the removed place excluded. This run stopped before Save.

### Local demo and recorded CLI run

To run the Groq website alongside the offline demo, open two PowerShell terminals at the repository root. Use the private profile below. Only the API process loads it.

```powershell
# Terminal 1
$env:PORT = "3003"
pnpm dev:api:groq
```

```powershell
# Terminal 2
$env:PLANNER_API_ORIGIN = "http://127.0.0.1:3003"
pnpm --filter @ai-travel-planner/web exec next dev --hostname 127.0.0.1 --port 3002
```

Visit [the local Groq planner](http://localhost:3002/trips/new). Successful live suggestions carry the label **Groq AI**. Use a separate browser profile if you also need a session on the offline demo. Cookies are shared across ports on the same host.

The [published scorer](data/travel-eval/eval.mjs) passed the [live plans](runs/pa3-groq/plans.jsonl) and [tool records](runs/pa3-groq/tool-log.jsonl). The [audit](runs/pa3-groq/audit.jsonl) records 14 HTTP 200 responses for 14 requested days, with no warning or offline substitution. The batch used 11,936 input tokens and 5,126 completion tokens, or 17,062 tokens in total. The mean was about 1,422 tokens per plan. Per-plan times exclude quota waits between independent requests. The CLI and the public website are separate evidence.

Use the server-side model `openai/gpt-oss-20b`. For a local run, store only `GROQ_API_KEY` and `GROQ_MODEL` in `~/.config/ai-travel-planner/groq.env` outside this repository. Keep the credential out of chat, Git and the web environment. Verify the account is free before use. The budget is USD 0. At a verified free rate, up to three ranking attempts for a one-day request cost at most 3 × USD 0. Paid usage is outside scope. No live cost has been measured.

After approval, use `pnpm dev:api:groq` in place of the offline API. For a live dev run use a fresh directory and inspect every warning and prompt before including any output in Git.

```sh
pnpm agent:groq data/atp-data-export data/travel-eval/dev-set/requests.jsonl runs/groq-repeat
node data/travel-eval/eval.mjs --data data/atp-data-export --requests data/travel-eval/dev-set/requests.jsonl --plans runs/groq-repeat/plans.jsonl --tools runs/groq-repeat/tool-log.jsonl --json runs/groq-repeat/report.json
```

Re-score the saved files after extracting the submission. Run these commands at the project root without model credentials. Compare the generated reports with the committed reports in the corresponding run directories. No network request is needed.

```sh
node data/travel-eval/eval.mjs --data data/atp-data-export --check-data
node data/travel-eval/eval.mjs --data data/atp-data-export --requests data/travel-eval/dev-set/requests.jsonl --plans runs/pa3-groq/plans.jsonl --tools runs/pa3-groq/tool-log.jsonl --json runs/recheck-groq.json
node data/travel-eval/eval.mjs --data data/atp-data-export --requests data/travel-eval/dev-set/requests.jsonl --plans runs/pa3-offline/plans.jsonl --tools runs/pa3-offline/tool-log.jsonl --json runs/recheck-offline.json
```

## Evidence and outstanding work

| Criterion | Maximum | Evidence | Before submission |
| --- | ---: | --- | --- |
| Search and groups | 20 | [Place tests](apps/web/tests/places.test.ts), [group API](apps/api/src/planner/routes.ts) | [Public checks passed](#public-acceptance-checks). Show the filters and group in the recording. |
| Agent | 25 | [Loop](apps/api/src/planner/agent.ts), [provider](apps/api/src/planner/provider.ts), [holiday and weather tests](apps/api/tests/weather.test.ts), [fake model tests](apps/api/tests/agent.test.ts), [live requests](runs/pa3-groq/audit.jsonl) | [Live repair verified](docs/evidence/KAN-31-traces.md#public-repair-on-15-december-2026). Include the result in the walkthrough. |
| Two confirmations | 15 | [Screen](apps/web/app/trips/new/plan-flow.tsx), [two-session tests](apps/api/tests/gates.test.ts) | Record both confirmations and the member’s view before and after Save. |
| Validator | 20 | [Five checks](apps/api/src/planner/catalog.ts), [rule tests](apps/api/tests/planner.test.ts) | [Public edits and Save checks passed](#public-acceptance-checks). Include a correction in the recording. |
| Command and eval | 10 | [CLI](apps/api/src/planner/cli.ts), [live run](runs/pa3-groq/) | Re-score from the final submission archive |
| Test history | 5 | Validator tests `877e015`, limit tests `db8632b`, access tests `8faf261` | Keep original commits through review |
| AI log | 5 | [AI log](AI-LOG.md) | Add any subsequent deployment changes |

The planner uses JSON POST requests under `/planner`. The `cap` action returns 403 for a different member. The `save` action returns 401 without a session, 403 for another user's draft, 409 before confirmation and 422 with rule codes for invalid changes. A retry of a saved draft returns its existing result. PA#2's contract route uses a separate fixture store.

Before hand-in, review the [PA#3 self-assessment](SELF_ASSESSMENT_REPORT.md), record the demo in at most five minutes, then review the PR and checks. Tag the approved submission `pa3`, push the tag and package the repository including `.git`. Use the sorted student IDs and the self-assessed total in the ZIP name. Keep the deployment available until PA#4 marks are released.
