# KAN-65 · Manual and agent planning

Local checks on 24 December 2026, based on `origin/main` at `6afe2d1`. These are development checks using mock accounts and no live model. They do not supply the twenty deployed runs required for PA#5 criterion 4.

## Reproduction

1. Open `/chuyen-di` as a verified group owner. A group of one uses the same flow.
2. Choose **Thủ công**, a date, a time window, an origin and a budget. Press **Tự chọn địa điểm**. Search by name, district or place ID. Each result lists the usable hours and the first menu option.
3. Add up to twelve distinct places in visit order. Confirm the selection. The server seeds times and one item per person in that order. If necessary it shortens visits to fit. Check durations before saving.
4. Drag a stop or use its up/down buttons. Choose items for each person, adjust visit hours and select **Kiểm tra lại**. To replace places, use **Chọn lại địa điểm** and reconfirm. This resets times and items.
5. Inspect the server's totals, then save. Verify from a second session that only the saved schedule is visible.

## Observed checks

The three [manual API tests](../../apps/api/tests/manual.test.ts) failed before implementation at `ee30673` because the owner received HTTP 403 opening manual mode. All three passed after implementation. They cover privacy, no model invocation, invalid selection, item ownership, timing, changed caps, rain at Save, reordering and duplicate Save.

A local Next.js proxy smoke test used the Fastify in-memory session implementation and a test-only account stub. The request started at p001 on 2035-12-15, 08:00–18:00, with a 500,000 VND budget. No production data or credentials were used.

| Request | Observed result |
| --- | --- |
| Open manual mode and confirm p001 then p004 | HTTP 200, 120,000 VND total |
| Submit 01:00 arrivals | HTTP 422 with HOURS and TRAVEL |
| Review the reverse order with automatic timing | HTTP 200, no violations |
| Save and repeat the same Save | Both HTTP 200, state contained one plan |

The same server-generated run ID appeared on every planning response. The browser automation session was unavailable for pointer testing. The smoke test exercised HTTP reordering, not pointer gestures.

## Measurement contract for KAN-64 and KAN-73

Use `planner.trace` grouped by `runId`. The opening stage is `manual` or `propose`. The server records `mode`, `openedAtMs` at request acceptance before weather lookup, and `elapsedMs` through response completion. Use the first Save with outcome `saved`. Ignore `replayed` retries. This timing excludes initial form entry. Associate the task ID with the returned `x-planner-run-id` when collecting pairs.

The cumulative `edits` counter compares server-observed versions. A changed order or membership counts once. A changed arrival, departure or member item counts once per changed field. Automatic time shifts after a reorder and identical retries add nothing. Changes reverted before submission are invisible. [Trace regressions](../../apps/api/tests/trace.test.ts) check both modes. No stop snapshots are logged.

The existing [agent](../../apps/api/tests/agent.test.ts), [weather](../../apps/api/tests/weather.test.ts), [human gate](../../apps/api/tests/human-gate.test.ts), [reordering](../../apps/api/tests/reorder.test.ts) and [validator](../../apps/api/tests/planner.test.ts) tests cover the shared restrictions. Run `pnpm check` at the workspace root.
