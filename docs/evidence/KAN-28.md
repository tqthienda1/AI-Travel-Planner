# KAN-28 · Accounts and recovery

On 15 December 2026, the [PostgreSQL integration suite](../../apps/api/tests/postgres.integration.ts) passed 5/5 tests on a loopback PostgreSQL 17.12 database with a non-superuser role. This run used the KAN-28 worktree based on `619f3db`, Node 22.22.2 and pnpm 9.12.0. The four original tests passed before the additional verification-expiry and account-switch case.

## Reproduce locally

Follow the [test database setup](../accounts.md#integration-test). Use a disposable local database ending in `_test` and a fresh shell without an inherited `DATABASE_URL`. These commands use dummy accounts and an in-memory inbox. They leave test fixtures in the database.

```powershell
pnpm install --frozen-lockfile
$env:ATP_LIVE_MODEL = "0"
$env:NODE_ENV = "test"
node --env-file="$HOME/.config/ai-travel-planner/test-database.env" --import tsx --test apps/api/tests/postgres.integration.ts
pnpm exec vitest run apps/api/tests/auth.test.ts apps/api/tests/mail.test.ts apps/api/tests/apps-script.test.ts
```

| Check | Observed result |
| --- | --- |
| Registration and persistence | Four concurrent registrations and logins succeeded. After recreating Fastify, an existing session recovered the saved schedule and member cap. |
| Email verification | An expired link returned 400 and the account stayed unverified. A different account received 400 for the replacement. Switching to the recipient revoked the previous session (401) and the same link worked once (200), then returned 400 on reuse. |
| Password recovery | Known and unknown addresses received the same 202 response. Expired links and weak passwords returned 400. Concurrent attempts with one valid link returned 200 and 400. Both old sessions and the old password returned 401. The new password restored access to the saved schedule. |
| Mail handling | A failed resend preserved the previous link. Late delivery could not supersede a newer link. The verification limit returned 429. All 11 focused Vitest cases passed, including simulated Apps Script responses. |

## Earlier browser and deployment evidence

[The initial local browser check](https://longthinhthien.atlassian.net/browse/KAN-28?focusedCommentId=10038) recorded switching accounts in the verification dialog with Mailpit. The [public demo notes](../../PA3.md#public-demo-access) document delivery of both messages through Apps Script to one test mailbox, and four demo accounts retrieving the same schedule after a Render restart. The public mail check stopped before redeeming either link. The recovery and session-revocation results above were measured locally.
