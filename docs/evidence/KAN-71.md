# KAN-71 · Stop reports and saved run logs

Local checks on 24 December 2026, based on `87c9cbb`. The first four tests in `e8743f4` failed because a saved plan had no run ID and the reporting actions were missing.

## Reporting contract

A member can report a stop from the saved calendar or the confirmation shown after Save. A private draft cannot receive reports. The four reasons are closed, wrong price, too far and poor fit. No free text or identity is accepted. A report leaves the itinerary, costs, caps and schedule version unchanged.

| POST action under `/planner/` | Input | Result |
| --- | --- | --- |
| `report-stop` | Saved draft ID, version, place ID and reason | A report with a server-generated ID, date, timestamp and original run ID. Duplicate submissions for the same version, stop and reason return the same record. |
| `stop-reports` | Empty object | Reports for the active group, newest first. |
| `run-log` | Run ID | The group's saved run summary and reports attached to that run, across plan versions. |

The first successful Save stores an allowlisted snapshot with the existing `x-planner-run-id`. It contains the mode, start and validation times, edits, tool steps, repair rounds, previously blocked validation codes and final validation result. It excludes prompts, arguments, member identities and the origin. The group can view this summary without direct access to service logs. Each new report emits `planner.stop_report` with the same run ID, report ID, reason and version for correlation with `planner.trace`. No model is invoked by reporting.

A version mismatch returns 409 REPORT_STALE. PostgreSQL checks the active session and saved version again inside the report transaction. Existing schedules without a recorded run can still be reported. Their report shows a missing log and a null run ID. Version 0 denotes a legacy schedule without an editable version.

## Local verification

- [API tests](../../apps/api/tests/stop-reports.test.ts) cover manual and agent runs, two schedules on the same date, validation failures, privacy before Save, cross-group denial, unsupported inputs, four reasons, duplicate submissions and edits.
- [PostgreSQL tests](../../apps/api/tests/groups.integration.ts) submitted the same wrong-price report concurrently from two accounts. Both received the same ID. After switching groups the guest saw an empty list and received 403 on both direct log access and submission. After rejoining, editing and restarting the API, the four accounts still saw the original report and run. Legacy fixtures returned null run IDs. All eight integration tests passed on disposable PostgreSQL 17.
- Local React server rendering checked owner and guest calendars, one action per stop, four reason options, disabled submission before selection and no report action in the edit comparison.

## Review follow-up

[Calendar controls](../../apps/web/tests/report-controls.test.ts) reproduced enabled report buttons during an outstanding request at `0307af2`. The calendar and post-Save view now disable report actions while busy. Closing a stale report refreshes group state, including the selected saved plan, without resubmitting. A simulated React dialog check covered Escape and backdrop handling during a pending POST, the reload action after 409, and returning from the run log without repeating the success message. This was a local simulation.

[Group integration](../../apps/api/tests/groups.integration.ts) queued a group switch ahead of a report while holding a session lock. The report now returns 403 PRIVATE and leaves the original group's report list unchanged. Version conflicts remain 409 REPORT_STALE. Direct inserts using a negative version or unsupported reason fail the database checks. All ten PostgreSQL 17 integration tests passed after the review changes.

## Public walkthrough still to verify

1. Save a new group plan, then open **Lịch đã lưu** from a second account in the group.
2. Choose **Báo lỗi** at one stop, select **Sai giá**, and submit. Open **Xem nhật ký lượt chạy** from the resulting group list.
3. Match the run ID with the original planning trace and the report ID with the service event. Return to the calendar and open **Nhật ký lượt chạy** directly to find the same report.
4. Verify a different active group cannot see that report. Keep credentials and invite codes out of recordings.
