# PA5 measurement kit

Open **PA5-Runner.html** locally in a modern browser. To rebuild from the repository root, run `node scripts/pa5/build.mjs` with Node 22. Output goes to `out/pa5/`. The runner is self-contained. Do not open the source template directly.

## Before timing

1. Confirm the HTTPS deployment supports both modes, shows the original run ID, and produces the server events below. The prefilled Render address came from PA4. Update it if the group uses another host. Use a release with authorized live ranking and a team member who can read the service logs. Check one separate pilot before collecting the ten pairs.
2. Use dedicated test accounts. One named person performs all 20 planning runs. Start with a one-person group. After c05 invite one more account for c06–c10. Choose food and café for each profile, leave individual caps empty, and keep these settings fixed. Use the same deployment throughout.
3. To avoid previewing the requests, leave protocol.md closed until the end. If you already saw a request, mark it as seen. A prior look is allowed.

## Collect a pair

1. Choose the ID in the runner and record prior exposure. Follow the numbered links in order. Both links prefill the same trip. Manually choose the indicated mode. Check the date, time, origin and VND budget before starting. Use three distinct stops with an item per person per stop.
2. The timer starts on the server when the tester submits the prefilled request via **Tự chọn địa điểm** or **Tìm gợi ý**. The latter must show **Groq AI**. Retain both confirmations. Save a valid schedule. The system includes thinking and edits between opening and Save. Never time by hand.
3. In **Nhật ký lượt chạy**, copy the run ID to the runner. The response header `x-planner-run-id` also carries it. Do not enter the draft ID. Repeat for the other mode. Save a JSON backup after each pair. Record any abandoned attempts separately. If a pair is interrupted, repeat the entire pair in order, mark prior exposure truthfully and disclose the reason. Keep slow valid runs.
4. Collect logs promptly before retention expires. Keep one local file per pair if useful. Keep backups and source logs outside Git. The runner stores the form in local browser storage when available. It does not store imported log files or send data to a service.

## Match logs and export

- In the API service logs, search each UUID. Collect every original compact JSON line for `planner.trace` and the `planner.ranking` line for each agent run, from opening through the first successful Save. Include failed validations. One object per line. Leading timestamp text is accepted. Use raw JSON, without a wrapping CSV or JSON array. Avoid all unrelated HTTP logs and private account data.
- Select all local files together or paste the full set of lines. The runner checks the current KAN-65 trace format. A ranking source other than `groq`, missing stages, duplicate run assignments, reversed pairs and overlapping runs block completion. A run summary alone lacks the raw events. Input-to-ID mapping and completeness of intermediate events must be checked by the tester.
- Review the per-pair times, edits and blocked codes. Add a factual English explanation for at least one request where the agent was slower or required more edits, if any. The median uses all ten unrounded ratios. A miss is a valid result. Never invent a loss or a success.
- Confirm the evidence, then download `manual-vs-agent.md`. Check every line for sensitive data and use the reviewed report to replace `docs/manual-vs-agent.md`. Only the named tester, deployment and public evidence belong in the submission. The grader can repeat a pair from the report's links and find both runs by ID.

## Troubleshooting

- No manual mode or saved run ID means the deployment needs updating before measurement.
- Missing ranking often indicates the web logs were exported instead of the Fastify service logs, or the agent used fallback. Check the service source and request ID.
- An unfamiliar schema or extra fields stop export. Check the deployment revision and available log format. Do not alter or reconstruct evidence to make it pass.
- A browser can restrict local file storage. Keep a backup JSON and the raw log files separately. Restore the JSON, then import the logs again.
