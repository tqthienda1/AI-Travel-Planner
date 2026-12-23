# KAN-68 · Group caps and concurrent editing

Local development evidence, 24 December 2026. The base was `4c4dd6a` on main. The four original API cases in `2edd36f` failed, including a concurrent request pair that returned 403 and 404. No public deployment or live model was used.

## What changed

Members can open a saved schedule from **Lịch đã lưu** and change visit times, order and items. They must keep the confirmed set of places. Each new plan starts at version 1. The original origin, hours and budget are stored in the existing JSONB record for validation. Group responses omit the private constraints object. Plans created before this change lack the original constraints and remain read-only.

The API looks up the saved plan in the caller's active group. `edit-open` returns a version and editable data. `edit-review` and `edit-save` require that version. Preview does not publish changes. The backend checks the stop set, live forecast, original budget, current caps and V1–V5 before committing. If new members have joined, reopen to review default items for them.

PostgreSQL locks the session and group, checks the plan version and group revision, and updates one existing row in the transaction. The losing writer receives HTTP 409 with CONFLICT. Membership or cap changes during validation can require a fresh review. Original Save retries still return the stored plan.

## Checks

- [API regressions](../../apps/api/tests/shared-edits.test.ts) exercise simultaneous saves, stale review, retry after reload, guest permissions, current cap changes, group growth, original budget, weather and travel gaps. The in-memory race produced one 200 and one 409.
- [Group integration](../../apps/api/tests/groups.integration.ts) used four verified test accounts, an invitation, a 1,600,000 VND group budget and individual limits of 550,000, 500,000, 450,000 and 400,000 VND. Attempts to change another person's cap returned 403. Two clients submitted changes from version 1. One reached version 2 and the other received CONFLICT. After an API restart all four accounts saw exactly the winning plan.
- All eight integration tests passed on disposable PostgreSQL 17 with test mail delivery. Reproduce only against a loopback database with a name ending in `_test` and a privately configured `DATABASE_URL` using `node --import tsx --test --test-concurrency=1 apps/api/tests/groups.integration.ts apps/api/tests/postgres.integration.ts`.

## Review follow-up

The group integration suite holds the group row until a cap change and an edit are both queued. The cap change commits first. The second request receives 409 CHANGED and leaves the saved version intact. Reviewing the local 10:45 departure again retains that time and shows CAP at 50,000 VND. After the cap is restored, review succeeds and an explicit Save reaches version 3.

The comparison panel shows individual costs and violations. After CHANGED, the editor offers to recheck the local changes only when the version and the ordered member IDs match. A different order would associate items with the wrong people. A real CONFLICT still requires loading the winning schedule. See the [recovery tests](../../apps/web/tests/shared-editor.test.ts).

The legacy fixtures omit either version or constraints. All three edit endpoints return 409 LEGACY. The calendar omits the edit action in both cases.

## Public walkthrough still to verify

1. Use two separate signed-in profiles. Have the owner copy the invite link and the second member join. Set each member's own cap and the group budget.
2. Save a new validated plan. In each profile open **Lịch đã lưu** and **Chỉnh sửa lịch nhóm** on the same version.
3. Change different fields. Preview both edits, save the first and try saving the second. Verify the warning and the second member's local changes remain visible.
4. Choose **So sánh với lịch mới**. Check the first member's times and items. Explicitly discard the stale copy, reapply the intended change to the latest version, validate and save. Check that both profiles see one updated schedule.
5. Record only the app UI. Keep credentials, invite codes and personal details outside the recording.
