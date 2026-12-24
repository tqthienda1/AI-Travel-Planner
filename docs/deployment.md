# PA#3 deployment

Run one [Render Free web service](https://render.com/docs/free) for the demo. Use a [Neon Free](https://neon.com/pricing) PostgreSQL 17 database for persistent data. Render's free disk is temporary and its free PostgreSQL instance expires after 30 days. Keep the demo available through PA#4 grading. Check quotas before the demo and allow about a minute for a cold start after 15 minutes of inactivity. Use free plans without a payment method or paid fallback.

## Service configuration

1. Deploy the reviewed revision from the repository root using Node 22 and pnpm 9.12.0. Keep automatic deploys off while testing the ticket branch. Build with `pnpm install --frozen-lockfile --prod=false && pnpm build`. Start with `node --import tsx apps/api/src/production.ts`. The runtime needs the workspace's pinned tooling.
2. Configure the service's private environment. Set `DATABASE_URL` to a dedicated direct Neon connection URI with the database name and `?sslmode=verify-full`. Use the project database role with table creation rights. Set `APP_ORIGIN` to the assigned HTTPS origin without a path. Set `HOST` to `0.0.0.0` and let Render supply `PORT`.
3. Configure [Google Apps Script](#google-apps-script) for account mail. Leave SMTP settings unset on this service.
4. Keep `ATP_LIVE_MODEL=0` and Groq credentials unset until separately authorized. Follow the [live ranking checks](PA3/PA3.md) after approval.

Fastify initializes PostgreSQL before Next.js opens the public port. Fastify listens on an ephemeral loopback port. The launcher sets the internal origin and trusts only the local Next.js hop. Leave `TRUSTED_EDGE_IP` unset unless the immediate proxy address and its forwarding behavior are verified. Requests behind a shared edge can share a rate limit. See [request limits](accounts.md#request-limits).

## Google Apps Script

Use the approved sender's Google account. Create a private standalone Apps Script project and copy [account-mail.gs](../scripts/account-mail.gs) into the editor. Set a random signing key of at least 32 characters as `APPS_SCRIPT_SECRET` in Script Properties and the API's private environment. Never put its value in the script source, project notes or browser code.

Deploy a [web app](https://developers.google.com/apps-script/guides/web) that runs as the owner and accepts requests from anyone. The script independently requires a valid signature. Grant permission to send mail. Set `APPS_SCRIPT_URL` on the API to the deployed HTTPS URL ending in `/exec`. Deploy a new version after script changes. Check the [daily recipient quota](https://developers.google.com/apps-script/guides/services/quotas) before testing.

Fastify signs the recipient, purpose, token, website origin and timestamp. The script rejects requests outside a two-minute window and records accepted signatures under a lock to prevent replay. It builds only verification and password reset messages. The API requires an explicit acknowledgement before activating a link. A transport failure preserves the previous valid link. There is no automatic SMTP retry. Verify receipt and link behavior with an authorized mailbox.

## Four demo accounts

Use an owner-only directory outside Git on the operator's computer. With explicit approval for the target database, store only its connection setting in a private environment file. Run the following from the repository root.

```sh
node --env-file="$HOME/.config/ai-travel-planner/neon.env" --import tsx apps/api/src/demo-accounts.ts --neon
```

The command creates or reuses four random credentials in `~/.config/ai-travel-planner/demo-neon.json`. The first account owns the group. A private in-process mailbox collects verification links only for those synthetic addresses under `example.test`. The command uses the application's registration, verification, invitation and logout routes. It opens no listener. It never resets existing passwords. Rerun with the same file to resume. These accounts cannot receive real email. Test recovery separately with an accessible inbox.

For local rehearsal, use the [test database](accounts.md#integration-test) file instead and omit `--neon`. The command requires a loopback database ending in `_test` and uses a separate `demo-test.json`.

## Acceptance checks

- Open the HTTPS URL in a clean browser. Search for Bến Thành and check the description, photograph, menu price, OpenStreetMap link and all three footer credits.
- Sign in with the first account and open the trip page. Share its invitation privately with the other three profiles. Each new sign-in starts in the account's own group. Open the owner's invitation and accept it to return to the shared group.
- Check four members, set individual caps, request a plan, confirm the selection and review the schedule. Verify privacy before Save and group visibility after Save. Restart the service and check the saved plan again.
- Send the URL and individual credentials only through an approved private channel. Record the tested revision, date and redacted results. Keep passwords, invitation links and tokens out of Git, Jira and the recording.

## PA5 release, version verification and rollback

See [KAN-70 release runbook](PA5/KAN-70.md) for:
- Environment matrix (local dev, CI/test, Render Free + Neon Free PostgreSQL 17 production).
- Verifying the deployed SHA via `GET /version` and the footer `Build <short>` indicator against `git rev-parse pa5^{commit}`.
- Preparing the gitignored `ACCESS.md` (two member accounts, one business account, one admin account, and one read-only observability access key) outside Git before ZIP packaging.
- Step-by-step rollback procedure (compatibility check, pinned SHA redeploy, post-rollback verification).
