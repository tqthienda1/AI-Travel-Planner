# Community verification

The public [community page](https://ai-travel-planner-pa3-hcmus.onrender.com/cong-dong) returned HTTP 404 on 24 December 2026 ICT. The following observations come from the local branch and disposable PostgreSQL 17. No production accounts or roles were changed.

## Reproduce

### Chromium evidence on 24 December 2026

Four isolated browser contexts signed in through the production Next.js build served on loopback with Fastify and PostgreSQL 17. The [two travelers](69-travelers.png) shared a history interest, matched at 100%, and interacted with a moment. The [business queue](69-business.png) and [admin screen](69-admin.png) show the pending ad. A traveler reload found zero matching ads until approval. After approval the traveler reported and blocked the peer. [The remaining feed](69-blocked.png) shows the approved ad without the blocked post or match.

Use a fresh disposable PostgreSQL 17 container on loopback port 55493 with a local test login. The [integration script](../../apps/api/tests/community.integration.mjs) creates a unique database for each run. Discard the container after testing.

```sh
docker run --rm -d --name thinh-pa5-db -e POSTGRES_HOST_AUTH_METHOD=trust -p 127.0.0.1:55493:5432 pgvector/pgvector:0.8.1-pg17
node --import tsx apps/api/tests/community.integration.mjs
docker stop thinh-pa5-db
```

Wait for PostgreSQL to accept connections before the Node command.

| Actor | Observed through Fastify |
| --- | --- |
| Signed out | The feed returned 401. |
| Traveler | Posting a moment succeeded. A role override returned 400 and creating an ad returned 403. |
| Second traveler | Two identical likes counted once. The comment appeared. The feed contained no fixture email. A pending ad was invisible and could not receive a comment. |
| Business | A submitted ad appeared in the private queue. Self-approval returned 403. |
| Admin | Approval published a labeled ad. Reports appeared as counts per alias. |
| Two companions | One opt-in yielded no match. Identical selections scored 100%. Opting out removed both results. Blocking removed both results and hid the author's posts. Interacting after the block returned 403. |

## Boundaries

The first verified visit creates a traveler profile. An authorized database operator can assign business or admin in community_profiles.role. Clients cannot set roles. The [community module](../../apps/api/src/planner/community.ts) uses random public aliases. Free text is shared with signed-in members, so the UI warns against posting personal details. Matching uses cosine similarity over explicitly selected interest tags. The score is deterministic, with no model call. The [trip search](../../apps/api/src/planner/day.ts) reads venue data only. There is no path from community ads, comments or profiles into planner prompts.

No scope cut is assumed. Public role verification still requires deployment and authorized test accounts.
