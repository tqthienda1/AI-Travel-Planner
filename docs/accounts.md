# Accounts and PostgreSQL

The API needs PostgreSQL before it can listen. The CLI, unit tests and catalog pages do not need a running database.

## Development setup

1. Create an empty PostgreSQL 17 database owned by a dedicated login role. The role needs permission to create tables in the database. It does not need superuser or cluster management privileges.
2. Set `DATABASE_URL` in the API environment or in `~/.config/ai-travel-planner/database.env` for local development. Keep this file outside the checkout and readable only by its owner. Use a PostgreSQL connection URI with the database name. Never send this setting to Next.js.
3. Start [mail delivery](#email-delivery). Run `pnpm dev:api` or the approved `pnpm dev:api:groq` and `pnpm dev:web` in separate terminals. Fastify initializes the planner tables and adds the verification timestamp to existing accounts under an advisory lock. The normal API startup requires a working connection. The in-memory fixture used by unit tests is isolated from this path.
4. Open the web app. Choose **Đăng nhập**, then **Đăng ký**. Enter an email and a password of 8 to 128 characters twice. Registration signs you in and sends a verification email. Open the link and confirm **Xác thực email** with the matching account. Existing accounts start unverified. Use **Tài khoản** and **Gửi lại email xác thực** to get a link. A new sign-in starts in your own group. Use a group's invite link to return to that group.

On Windows machines with the local project cluster installed under the user profile, restart it after a reboot from PowerShell before starting Fastify.

```powershell
$pg = "$HOME/.config/ai-travel-planner/pg17"
$ctl = "$pg/node_modules/@embedded-postgres/windows-x64/native/bin/pg_ctl.exe"
& $ctl -D "$pg/data" -w -l "$pg/server.log" start
```

This cluster listens on loopback port 15432. Standard PostgreSQL installations can use their own service and port. Production requires an explicit server environment variable, HTTPS and a same-origin proxy for `/planner`.

## Email delivery

For public deployment follow the [Google Apps Script configuration](deployment.md#google-apps-script). Setting either Apps Script variable requires both. Leave both unset to use the SMTP configuration below for development.

For development, run [Mailpit](https://mailpit.axllent.org/docs/install/) on loopback. On the Windows development machine with Mailpit installed under the private profile, run the following in a separate PowerShell terminal after a reboot.

```powershell
& "$HOME/.config/ai-travel-planner/mailpit/mailpit.exe" --listen 127.0.0.1:8025 --smtp 127.0.0.1:1025 --disable-version-check --quiet --max-age 24h
```

Use the [local inbox](http://127.0.0.1:8025) with dummy addresses. Anyone with access to this inbox can read all local account links. Keep it private and isolated from public accounts. Mailpit captures outgoing messages locally.

The API reads development settings from `~/.config/ai-travel-planner/mail.env`. Environment values take precedence. Restart the API after changes. Keep the website hostname consistent across the browser and `APP_ORIGIN` so the session cookie works in tabs opened from email. The standard website port is 3000. The local Groq instance uses 3002. Blank development fields fall back to localhost on port 3000, Mailpit on port 1025 and the example sender. Production requires an explicit HTTPS origin, SMTP host and sender. Its default SMTP port is 587.

```dotenv
APP_ORIGIN=http://localhost:3002
SMTP_HOST=127.0.0.1
SMTP_PORT=1025
SMTP_FROM=planner@example.test
SMTP_USER=
SMTP_PASSWORD=
```

For delivery to real inboxes, configure an authorized SMTP server, its port, a verified sender, and the provider's SMTP login and credential in the private settings. Remote SMTP requires TLS. Production reads the server environment only and needs an HTTPS website origin. Never reuse a public deployment database for Mailpit testing.

## Data lifetime

- Public discovery stays open. Planning and accepting an invitation require a verified session. The auth endpoints accept JSON POST requests to `/planner/register`, `/planner/login`, `/planner/me` and `/planner/logout`.
- Passwords use salted scrypt. The database stores a digest of each random session token. The HttpOnly cookie expires after seven days. Sign-out revokes that session.
- Verification links expire in 24 hours. POST `/planner/resend-verification` to replace one and `/planner/verify-email` to confirm it. Only a signed-in account matching the link can verify. Choose **Đăng nhập bằng tài khoản khác** to retry in the same dialog. Closing the dialog or reloading the page discards the in-memory link.
- Choose **Đăng nhập** and **Quên mật khẩu?** to request recovery. POST `/planner/forgot-password` gives the same acknowledgement for known and unknown addresses. A reset link expires in 15 minutes. POST `/planner/reset-password` with the token and a new password to confirm mailbox ownership, revoke all sessions and invalidate outstanding links. Sign in again to continue.
- Each link is single use. The browser removes the URL fragment before submitting the token in a JSON body. PostgreSQL stores token digests. A replacement becomes active after SMTP accepts the message and the activation transaction commits. A failed send leaves the previous unexpired link usable. A delivery sequence prevents late completions from overriding a newer successful send or undoing a password reset. If the API stops after SMTP acceptance but before activation, request a new link. Logs include only the purpose, recognized transport error codes and numeric SMTP failure status.
- Group responses expose group-specific member IDs, caps and interests. The model receives no account data. Saved plans survive a restart. Writes check the group revision to catch concurrent changes after validation.
- A manual form draft stays in browser storage keyed by account. A private proposal stays in API memory for up to one hour and expires on restart. Only a successful Save after both confirmations publishes the validated plan. The old anonymous prototype has no account mapping or data migration.

## Request limits

Next.js routes `/planner/:action` through a server handler that replaces `X-Forwarded-For` with the connecting socket IP. Local development with Fastify bound to 127.0.0.1 trusts one hop from that address. This assumes a private development machine.

For production, restrict access to Fastify to the web server and set `TRUSTED_PROXY_IP` in Fastify to the exact Next.js IP seen on the API socket. Without it the API uses the direct peer, which shares a rate budget across clients behind the same proxy. Configure `PLANNER_API_ORIGIN` in Next.js to point to Fastify. If there is a separate edge proxy in front of Next.js, set `TRUSTED_EDGE_IP` on Next.js to the immediate edge IP only if that proxy overwrites or appends the actual client address. Only the rightmost valid address from that peer is accepted. Leave this option unset for direct browser traffic. Limits are per process.

Each API process limits sign-in attempts over one minute to 40 per IP and eight per IP and email pair. Registration has a separate limit of 20 per IP and eight per pair. Requests beyond a rate limit return 429. Up to three scrypt operations run at once, nine more can wait and additional jobs receive 503 with a retry hint. The [OWASP scrypt parameters](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#scrypt) for 32 MiB are N=32768, r=8 and p=3.

Email confirmation permits ten attempts per IP and session pair and thirty per IP per minute. Invalid new passwords return `PASSWORD` separately from expired or invalid links. The API keeps at most 500 private proposals per process, evicting the oldest when full. A timer reclaims expired proposals every minute. The server checks expiry on read as well.

## Integration test

Use a disposable, separate database with a name ending in `_test`. Put its connection URI in `DATABASE_URL` in a private file. Run this command from the workspace root in PowerShell.

```powershell
node --env-file="$HOME/.config/ai-travel-planner/test-database.env" --import tsx --test apps/api/tests/postgres.integration.ts
```

The test generates unique dummy accounts and leaves those fixtures in the test database. It recreates the API and checks verification, expiry, concurrent recovery, revoked sessions, cap ownership, sharing and concurrent saves. An in-memory mail sender captures links. Live model calls are disabled.
