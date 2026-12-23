# PA5 · AI Travel Planner

**Release status on 24 December 2026 ICT** · Draft for integration. The reference revision is [87c9cbb](https://github.com/tqthienda1/AI-Travel-Planner/commit/87c9cbb214154175abecf65012d9ab118e739506). The local ticket branches are separate. No pa5 tag was returned by the remote tag lookup. The deployed SHA remains unverified.

[Public planner](https://ai-travel-planner-pa3-hcmus.onrender.com/chuyen-di) · [Museum](https://ai-travel-planner-pa3-hcmus.onrender.com/dia-diem/p001) · [Assessment](SELF_ASSESSMENT_REPORT.md) · [AI log](AI-LOG.md)

## Deployment and rollback

The [existing deployment guide](docs/deployment.md) describes Render, PostgreSQL, private mail delivery and the launch command. Install with Node 22+ and pnpm 9.12.0 using `pnpm install --frozen-lockfile --prod=false`, run `pnpm build` and start with `node --import tsx apps/api/src/production.ts`. Keep database, mail and model configuration on the server. Local checks use mock providers and disposable data. Production requires the assigned HTTPS origin and a direct TLS database connection.

Before release, record the deployed revision from the public version endpoint or footer and compare it with `git rev-parse pa5^{commit}`. Verify two travelers, business, admin and read-only monitoring access. If rollback is authorized, redeploy the last verified compatible SHA, check the public version, sign-in and Save, then record the observed result. Check database compatibility first. No rollback drill or PA5 deployment is claimed here.

## Scope and evidence

No PO decision permalink was supplied or found in the reviewed PA5 issues. All ten features remain in scope.

| Area | Evidence available or required |
| --- | --- |
| F1–F2 | Local KAN-66, docs/PA5/KAN-66.md. The museum returned HTTP 200. The new journal returned 404 publicly. |
| F3, F8 | [Group edit checks](docs/evidence/KAN-68.md). Confirm the public group flow and conflicts. |
| F4–F7 | [Manual implementation](apps/api/src/planner/manual.ts) and [publication test](apps/api/tests/review-privacy.test.ts). Verify both modes through Save on the release. |
| F9 | [Report and trace evidence pending](https://longthinhthien.atlassian.net/browse/KAN-71). |
| F10 | Local KAN-69, docs/PA5/KAN-69.md. Four fixture accounts exercised moderation and privacy. The public community page returned 404. |

## Observability and comparison

[Trace stages](apps/api/src/planner/trace.ts) provide local context. [Dashboard evidence](https://longthinhthien.atlassian.net/browse/KAN-67) still needs a read-only URL, a measured SLO, an actual alert with matching timestamp and a run ID showing model and cost. No observed values are available here.

[Comparison handoff](https://longthinhthien.atlassian.net/browse/KAN-73) is pending. The expected report is docs/manual-vs-agent.md with 10 paired requests, 20 open-to-Save event records, correction counts, blocked violations and median agent/manual time ratio against 0.5. No ratio is claimed.

## Incident and walkthrough

The [post-mortem ticket](https://longthinhthien.atlassian.net/browse/KAN-72) identifies local commit a704904 and docs/postmortem/2026-12-17-ranking-repairs.md. The [repair evaluation](https://github.com/tqthienda1/AI-Travel-Planner/actions/runs/50086182985) passed.

The stable viewing URL from [Long](https://longthinhthien.atlassian.net/browse/KAN-76) is pending. Insert it before tagging. After release, verify playback without owner privileges, the matching public revision, continuous recording and the 12-minute limit.

## Submission

Follow the [release checklist](docs/PA5/submission.md). The group AI log, measured cost, final assessment, private access file, ZIP and Classroom receipt remain open.
