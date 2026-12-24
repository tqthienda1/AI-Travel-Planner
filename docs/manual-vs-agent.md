# Manual versus agent planning

**Protocol only · 0 of 20 human deployment runs recorded.** No observed timings, median or target verdict are available yet. The offline API checks verify feasibility only.

Build the local runner with `node scripts/pa5/build.mjs`, open `out/pa5/PA5-Runner.html` and follow the [collection instructions](../scripts/pa5/README.md). Replace this protocol with the reviewed export after all ten pairs are complete.

## Requests and method

Ten team-authored, one-day requests use the shared Ho Chi Minh City catalog. Each task is to plan three distinct visits within the stated window and budget, with one item or ticket per member at each stop. Use food and café interests for every member. Leave individual caps blank. The amount is the total in VND. The tester is the owner. For a pair of travelers the second account joins before either run.

| ID | Date | Hours (ICT) | Start | VND | People | First |
| --- | --- | --- | --- | ---: | ---: | --- |
| c01 | 2027-01-11 | 08:00–14:00 | p014 · Bưu điện Trung tâm Sài Gòn | 300000 | 1 | manual |
| c02 | 2027-01-12 | 13:00–20:00 | p079 · Chợ Bến Thành | 350000 | 1 | agent |
| c03 | 2027-01-13 | 09:00–16:00 | p001 · Bảo tàng Chứng tích Chiến tranh | 250000 | 1 | manual |
| c04 | 2027-01-14 | 07:30–13:30 | p020 · Hồ Con Rùa (Công trường Quốc tế) | 200000 | 1 | agent |
| c05 | 2027-01-15 | 15:00–21:00 | p017 · Phố đi bộ Nguyễn Huệ | 400000 | 1 | manual |
| c06 | 2027-01-16 | 08:00–16:00 | p030 · Chùa Bà Thiên Hậu (Tuệ Thành Hội Quán) | 600000 | 2 | agent |
| c07 | 2027-01-17 | 10:00–18:00 | p004 · Bảo tàng Thành phố Hồ Chí Minh | 500000 | 2 | manual |
| c08 | 2027-01-18 | 12:00–20:00 | p016 · Nhà hát Thành phố Hồ Chí Minh | 750000 | 2 | agent |
| c09 | 2027-01-19 | 08:30–15:30 | p002 · Bảo tàng Lịch sử Thành phố Hồ Chí Minh | 450000 | 2 | manual |
| c10 | 2027-01-20 | 14:00–21:00 | p005 · Bảo tàng Phụ nữ Nam Bộ | 650000 | 2 | agent |

One human completes both modes. Alternate the first mode across requests. Use a new run for each mode. Set the agent stop count to three, confirm the places and inspect the schedule before Save. In manual mode choose three places yourself. Keep the same group, profile and request for each pair. Never count a fallback ranking, a failed Save or a replay as a completion.

The server starts timing at acceptance of the prefilled request (manual or propose), before weather lookup. The successful Save response finishes the interval. Parsing uses elapsedMs from that planner.trace line. Form setup and collecting evidence are outside the interval. Both modes include selection, review, edits and retries within the run. A blocked code is counted on each failed validation. Edits reflect field changes observed by the server, with one change per reordering or change of membership. Automatic retiming and unchanged retries do not add edits.

For a repeat, open a request, match its settings and complete both modes. Find each run ID in the saved run log or the x-planner-run-id response header. Filter the deployment logs by that ID and match the opening, confirmation and successful Save. The trace does not contain the full input, so the tester records the request-to-run mapping.
