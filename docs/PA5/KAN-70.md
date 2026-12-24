# KAN-70 · PA5 HTTPS release, version SHA, grading access and rollback

Local preparation completed on 24 December 2026, based on `origin/main` at `65c80d4`. **No live deployment, tag push, or production account change was performed.**

## Environment configuration matrix

| Setting | Local dev | CI / test | Production (Render Free + Neon Free PG17) |
| --- | --- | --- | --- |
| `NODE_ENV` | `development` | `test` | `production` |
| `DATABASE_URL` | loopback `*_test` / dev | disposable or unset | direct Neon URI with `?sslmode=verify-full` |
| `APP_ORIGIN` | `http://127.0.0.1:3000` | unset | assigned public `https://` origin |
| `APP_COMMIT_SHA` / `RENDER_GIT_COMMIT` | optional (`git rev-parse HEAD` fallback) | optional | injected automatically by Render (`RENDER_GIT_COMMIT`) or pinned explicitly |
| `ATP_LIVE_MODEL` | `0` (unless approved) | `1` only in live eval job | `1` only when live ranking is authorized |
| `GROQ_API_KEY` / `GROQ_MODEL` | server-only, never in Git | GitHub Actions secrets / vars | Render private env, never exposed to Next.js |
| `OBSERVABILITY_TOKEN` | optional random key | random test key | Render private env (read-only access key) |
| `OBSERVABILITY_COST_CEILING_USD` | optional (default `1`) | test value | configured ceiling in USD |
| `ALERT_WEBHOOK_URL` | unset | unset | optional free webhook endpoint |

Only `APP_COMMIT_SHA` and `RENDER_GIT_COMMIT` are added to `webEnvironment(...)`. Database credentials, mail secrets, Groq keys, and `OBSERVABILITY_TOKEN` are never passed into the Next.js process or any `NEXT_PUBLIC_` variable.

## Version SHA verification

- `GET /version` returns `{ service: "ai-travel-planner-api", commit, shortCommit }` with `Cache-Control: no-store`.
- Resolution order: `APP_COMMIT_SHA` → `RENDER_GIT_COMMIT` → `git rev-parse HEAD` → `"unknown"`.
- Next.js rewrites `/version` to `/api/version`, which proxies `GET /version` from Fastify (with local `resolveWebVersion()` fallback).
- `SiteFooter` displays `Build <shortCommit>` with `data-commit="<full-sha>"`, alongside the existing OpenStreetMap, Wikimedia, Open-Meteo, and photo-credit links.
- After deploying tag `pa5`, confirm:
  1. `curl -sf https://<host>/version` returns the exact SHA matching `git rev-parse pa5^{commit}`.
  2. The rendered footer `data-commit` matches the same 40-character SHA.
  3. `GET /health` still returns `{ "status": "ok", "service": "ai-travel-planner-api" }`.

## Grading accounts and `ACCESS.md` (gitignored)

`ACCESS.md` is added to `.gitignore` and verified with `git check-ignore -v ACCESS.md`.

Before submitting the ZIP:
1. Create `ACCESS.md` locally outside Git (never commit it, never use personal passwords).
2. Provision dedicated credentials for all four roles on the public HTTPS deployment:
   - Two verified `member` (traveler) accounts for group invites, caps, concurrent editing, and Save privacy.
   - One verified `business` account for promotional ad submission (`community_profiles.role = 'business'`).
   - One verified `admin` account for ad approval and report counts (`community_profiles.role = 'admin'`).
3. Include the read-only observability URL (`/quan-sat`) and its read-only access key (from `OBSERVABILITY_TOKEN`).
4. Deliver `ACCESS.md` privately to the ZIP packager; verify each role manually before tagging `pa5`.

## Rollback procedure

1. **Identify target SHA**: select the last verified compatible commit SHA (for example, `git rev-parse pa4^{commit}` or the previous green `main` merge).
2. **Verify database compatibility**: confirm all migrations since that SHA are additive (`create table if not exists`, nullable columns, compatible checks) so rolling back application code will not fail against existing PostgreSQL tables.
3. **Redeploy pinned SHA**: on Render, disable auto-deploy, deploy the exact target commit SHA manually, and wait for startup (up to 60 s on Render Free cold start).
4. **Verify after rollback**:
   - Check `GET /version` returns the rollback SHA.
   - Verify sign-in, place search, group load, and Save succeed without error.
   - Record the rollback timestamp (UTC+7), previous SHA, target SHA, reason, and verification outcome in the incident/release log.

## Pending release steps (requires approval & live access)

- Merge approved PA5 branches (`KAN-64`, `KAN-66`, `KAN-67`, `KAN-69`, `KAN-70`, `KAN-72`, `KAN-73`, `KAN-75`) into `main`.
- Push tag `pa5` and deploy exact SHA to Render Free with public HTTPS.
- Provision and verify the four grading role accounts and read-only observability access in gitignored `ACCESS.md`.
- Notify Long (`KAN-76`) to record the continuous ≤12-minute walkthrough on the exact deployed `pa5` SHA.
