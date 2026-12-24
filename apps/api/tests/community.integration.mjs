import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import postgres from "postgres";
import { buildApp } from "../src/app.ts";
// Only run against a throwaway PostgreSQL instance on this loopback port.
const server = "postgres://postgres@127.0.0.1:55493";
const bootstrap = postgres(`${server}/postgres`);
const name = `test_${randomBytes(8).toString("hex")}`;
try {
  await bootstrap`create database ${bootstrap(name)}`;
} finally {
  await bootstrap.end();
}
const databaseUrl = `${server}/${name}`;
const sql = postgres(databaseUrl);
const app = buildApp({ databaseUrl });
try {
  await app.ready();
  const send = async (cookie, payload, status = 200) => {
    const r = await app.inject({
      method: "POST",
      url: "/planner/community",
      headers: { cookie },
      payload,
    });
    assert.equal(r.statusCode, status, JSON.stringify([payload, r.statusCode, status]));
    return r.json();
  };
  await send("", {}, 401);
  async function actor(role) {
    const token = randomBytes(32).toString("hex");
    const digest = createHash("sha256").update(token).digest("hex");
    const [a] =
      await sql`insert into planner_accounts(email,password_hash,verified_at) values(${`${randomUUID()}@example.invalid`},'fixture',now()) returning id`;
    const [g] = await sql`insert into planner_groups(owner_id) values(${a.id}) returning invite`;
    await sql`insert into planner_members(invite,account_id,position) values(${g.invite},${a.id},1)`;
    await sql`insert into planner_sessions(digest,account_id,invite,expires_at) values(${digest},${a.id},${g.invite},now()+interval '10 minutes')`;
    const call = (body, code) => send(`atp_account=${token}`, body ?? {}, code);
    assert.equal((await call()).role, "traveler");
    await sql`update community_profiles set role=${role} where account=${a.id}`;
    return call;
  }
  const a = await actor("traveler");
  const b = await actor("traveler");
  const shop = await actor("business");
  const admin = await actor("admin");
  await a({ role: "admin" }, 400);
  await a({ ad: "Offer" }, 403);
  const ad = (await shop({ ad: "Offer" })).pending[0];
  assert(!(await b()).posts.some((p) => p.id === ad.id));
  await shop({ approve: ad.id }, 403);
  await a({ comment: "early", post: ad.id }, 403);
  assert((await admin()).pending.some((p) => p.id === ad.id));
  await admin({ approve: ad.id });
  assert((await b()).posts.some((p) => p.id === ad.id && p.ad));
  const post = (await a({ moment: "Morning walk" })).posts[0];
  await b({ like: true, post: post.id });
  await b({ like: true, post: post.id });
  const feed = await b({ post: post.id, comment: "Lovely" });
  assert.equal(feed.posts[0].likes, 1);
  assert.equal(feed.posts[0].comments[0].body, "Lovely");
  assert(!JSON.stringify(feed).includes("@example.invalid"));
  const join = { tags: ["history", "culture"] };
  assert.deepEqual((await a(join)).matches, []);
  const match = (await b(join)).matches[0];
  assert.equal(match.score, 100);
  assert.deepEqual((await a({ tags: [] })).matches, []);
  assert.deepEqual((await b()).matches, []);
  await a(join);
  await b({ report: match.alias });
  assert((await admin()).reports.some((r) => r.alias === match.alias));
  assert.deepEqual((await b({ block: match.alias })).matches, []);
  assert.deepEqual((await a()).matches, []);
  assert(!(await b()).posts.some((p) => p.id === post.id));
  await b({ post: post.id, like: false }, 403);
  console.log("PASS traveler, peer, business, admin, moderation, privacy and bilateral block");
} finally {
  await app.close();
  await sql.end();
}
