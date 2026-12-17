# PA#4 dev run in a restricted container

On 17 December 2026, the [evaluator report](KAN-58.json) for commit `165c313` recorded all 12 plans on the published dev requests with **zero violations**, **134/134** structurally valid tool calls and **21.094 s p90**. This is one local dev measurement. The lecturer controls the held-out inputs and timing.

## Environment and procedure

The [marking command](../../README.md#pa4-held-out-run) ran on Node 22.22.2 Alpine with the API, shared and root dependencies installed from the frozen lockfile using pnpm 9.12.0. Docker mounted the published data and requests read-only outside the project. The agent had no database. It used a private server profile mounted read-only and `ATP_LIVE_MODEL=1` in the environment. Its internal network could reach only a CONNECT proxy that permitted `api.groq.com:443`. The model was `openai/gpt-oss-20b`. The timeout was 1,740 seconds for 12 requests.

The first attempt at `3a5e01b` preserved d01 and stopped on HTTP 400 at d02. We excluded that partial run. The table below covers a fresh, complete run at `165c313` scored with the published evaluator and default caps. Each plan's tool count matched its log and its last tool was `validate_plan`. HTTP responses count provider attempts separately from planner tools. Each 400 in this run was a rejected JSON generation that consumed one repair.

| Request | Stops | Tool calls | Groq HTTP responses | Seconds |
| --- | ---: | ---: | --- | ---: |
| d01 | 6 | 11 | 200 | 1.254 |
| d02 | 7 | 12 | 200 | 1.287 |
| d03 | 6 | 12 | 200 | 1.016 |
| d04 | 4 | 12 | 400, 200, 200 | 3.503 |
| d05 | 2 | 11 | 200 | 4.570 |
| d06 | 3 | 11 | 200 | 10.572 |
| d07 | 5 | 10 | 200 | 10.280 |
| d08 | 5 | 10 | 200 | 9.101 |
| d09 | 5 | 11 | 400, 400, 200 | 23.178 |
| d10 | 4 | 12 | 200, 200 | 21.094 |
| d11 | 3 | 11 | 200 | 8.194 |
| d12 | 3 | 11 | 200 | 9.872 |

The plans totalled 103.921 seconds. An external stopwatch measured 105.403 seconds around Docker execution, a difference of 1.482 seconds (1.4%). The longest request took 23.178 seconds. No request exceeded 12 tool calls, two repairs or 90 seconds. The CLI exited 0 with no warnings.

Two separate Docker runs with networking disabled also passed the default evaluator. The dev set produced 12 plans and 134/134 valid calls. The team set produced 12 plans and 128/128 valid calls. Both had zero violations. These runs test input handling and scoring only.
