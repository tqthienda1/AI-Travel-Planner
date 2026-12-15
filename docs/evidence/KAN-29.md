# KAN-29 · Invitations, spending limits and shared budget

## Public check on 15 December 2026

Four independent signed-in HTTPS sessions used the [public planner](https://ai-travel-planner-pa3-hcmus.onrender.com/) at 12:38 ICT. All accounts were verified. Three guests joined the owner's group through the invitation endpoint. No credentials, cookies or invitation values are included here.

| Action | Result |
| --- | --- |
| Guest used an unknown invitation | HTTP 404 `INVITE`. The active group did not change. |
| Guest returned to the personal group and rejoined the shared group | Both requests returned 200. The group still had four members. |
| Each account set its own cap | VND 550,000, 500,000, 450,000 and 400,000 in account order. All four sessions read back the same values. |
| Guest tried to change the owner's cap and owner tried to change the guest's cap | Both returned 403 `OWN_CAP`. No cap changed. |
| Owner requested a proposal with a VND 1,600,000 group budget | All four sessions read back the same budget and caps. The saved total was VND 1,360,000 (VND 340,000 each). |

The check used the existing demo group, preserved the earlier schedule and signed out all four test sessions. One Groq proposal covered the group, privacy and validator checks. An [earlier local browser test](https://longthinhthien.atlassian.net/browse/KAN-29?focusedCommentId=10039) also covered a full group. No extra accounts were added to the public group.

## Repeat locally

Use the [disposable test database](../accounts.md#integration-test) on loopback with a database name ending in `_test`. The [integration test](../../apps/api/tests/groups.integration.ts) uses four new dummy accounts, captured mail and offline ranking. It checks forbidden guest changes to the group budget and reloads state after recreating Fastify.

```powershell
pnpm install --frozen-lockfile
node --env-file="$HOME/.config/ai-travel-planner/test-database.env" --import tsx --test apps/api/tests/groups.integration.ts
```

One test passed on the worktree based on `619f3db`. The test leaves only its dummy fixtures in the test database.
