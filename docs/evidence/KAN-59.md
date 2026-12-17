# KAN-59 · Who can build and publish a schedule?

On 17 December 2026, three offline Fastify tests passed against the application at `570fe68`. The [four-role test](../../apps/api/tests/human-gate.test.ts) uses separate owner, member and unrelated group sessions plus a caller without a cookie. It observes the real scheduler with a call-through spy. No model, external database or browser is involved.

```sh
pnpm exec vitest run apps/api/tests/human-gate.test.ts apps/api/tests/gates.test.ts apps/api/tests/review-privacy.test.ts
```

| Direct request | Observed result |
| --- | --- |
| Owner proposes, then pins and removes the same place | Proposal 200 without stops. Conflicting selection 400. |
| Member proposes in the owner's group | 403 `OWNER`. |
| Owner sends a populated schedule to review and Save before confirming places | Both 409 `CONFIRM`. The scheduler had run zero times. |
| Member or outsider attempts confirm, review, reorder or Save with the draft ID | 403 `PRIVATE`. Each anonymous attempt returned 401 `SESSION`. |
| Owner confirms a valid pin and exclusion | 200, one scheduler call. The pin appeared and the excluded place did not. |
| Owner reviews successfully | 200, zero review errors. The member still saw no schedule. |
| Owner saves twice | Both 200 with identical bodies. The member saw one complete schedule and the outsider saw none. The scheduler still had only one call. |

The [planner routes](../../apps/api/src/planner/routes.ts) embed details in `saved`. There is no separate detail route. After proposal, confirmation and review, the member checked `session`, `state`, `home` and the response to an own-cap update. Each returned 200 with `private, no-store`, an empty list, no draft identifier and no stops. The same four responses contained the accepted plan after Save. A non-owner cannot use `propose` to read its nested group response.

The in-memory fixture keeps the current group on `home`. In [PostgreSQL](../../apps/api/src/planner/database.ts) that action switches to the caller's own group. These results cover the test sessions only. The [earlier signed-in deployment check](KAN-30.md) has its own date and scope.
