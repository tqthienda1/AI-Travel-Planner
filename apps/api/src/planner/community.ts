import type postgres from "postgres";
import { z } from "zod";
import { catalog } from "./catalog.js";

export const topics = [...new Set([...catalog.values()].flatMap((p) => p.interests))].sort();
const id = z.string().uuid();
const content = z.string().trim().min(1).max(500);
export const command = z.union([
  z.object({}).strict(),
  z.object({ moment: content }).strict(),
  z.object({ ad: content }).strict(),
  z.object({ approve: id }).strict(),
  z.object({ post: id, like: z.boolean() }).strict(),
  z.object({ post: id, comment: content }).strict(),
  z
    .object({
      tags: z
        .array(z.string().refine((t) => topics.includes(t)))
        .max(17)
        .transform((t) => [...new Set(t)]),
    })
    .strict(),
  z.object({ block: id }).strict(),
  z.object({ report: id }).strict(),
]);

export async function createCommunity(tx: postgres.TransactionSql) {
  await tx`create table if not exists community_profiles(
account uuid primary key references planner_accounts on delete cascade,
alias uuid unique not null default gen_random_uuid(),
role text not null default 'traveler' check(role in ('admin','business','traveler')),
tags text[] not null default '{}')`;
  await tx`create table if not exists community_posts(
id uuid primary key default gen_random_uuid(),author uuid not null references community_profiles(alias) on delete cascade,
body text not null,ad boolean not null,approved boolean not null,created timestamptz not null default now())`;
  await tx`create table if not exists community_comments(
id bigserial primary key,post uuid references community_posts on delete cascade,
author uuid references community_profiles(alias) on delete cascade,body text not null)`;
  await tx`create table if not exists community_likes(
post uuid references community_posts on delete cascade,author uuid references community_profiles(alias) on delete cascade, primary key(post,author))`;
  await tx`create table if not exists community_flags(
actor uuid references community_profiles(alias) on delete cascade,target uuid references community_profiles(alias) on delete cascade,
kind text check(kind in ('block','report')),primary key(actor,target,kind))`;
}

// Binary interest vectors, ranked by cosine similarity. Never send community data to the trip model.
export function compatibility(a: string[], b: string[]) {
  return a.length && b.length
    ? Math.round((100 * a.filter((t) => b.includes(t)).length) / Math.sqrt(a.length * b.length))
    : 0;
}
export function community(sql: postgres.Sql, account: string, input: z.infer<typeof command>) {
  return sql.begin(async (tx) => {
    await tx`insert into community_profiles(account) values(${account}) on conflict do nothing`;
    const [me] = await tx<
      { alias: string; role: string; tags: string[] }[]
    >`select alias,role,tags from community_profiles where account=${account} for update`;
    if (!me) return null;
    const { alias, role } = me;
    const hidden = tx`select case when actor=${alias} then target else actor end from community_flags where kind='block' and (target=${alias} or actor=${alias})`;
    if ("tags" in input) {
      me.tags = input.tags;
      await tx`update community_profiles set tags=${tx.array(me.tags, 25)} where alias=${alias}`;
    } else if ("moment" in input || "ad" in input) {
      const ad = "ad" in input;
      if (ad && role !== "business") return null;
      await tx`insert into community_posts(author,body,ad,approved) values(${alias},${ad ? input.ad : input.moment},${ad},${!ad})`;
    } else if ("approve" in input) {
      if (role !== "admin") return null;
      const result =
        await tx`update community_posts set approved=true where id=${input.approve} and ad and not approved and author<>${alias}`;
      if (!result.count) return null;
    } else if ("post" in input) {
      const [visible] =
        await tx`select id from community_posts where id=${input.post} and approved and author not in (${hidden})`;
      if (!visible) return null;
      if ("comment" in input)
        await tx`insert into community_comments(post,author,body) values(${input.post},${alias},${input.comment})`;
      else if (input.like)
        await tx`insert into community_likes(post,author) values(${input.post},${alias}) on conflict do nothing`;
      else await tx`delete from community_likes where post=${input.post} and author=${alias}`;
    } else if ("block" in input || "report" in input) {
      const target = "block" in input ? input.block : input.report;
      const [peer] =
        await tx`select alias from community_profiles where alias=${target} and alias<>${alias}`;
      if (!peer) return null;
      await tx`insert into community_flags(actor,target,kind) values(${alias},${target},${"block" in input ? "block" : "report"}) on conflict do nothing`;
    }
    const posts = await tx`select p.id,p.author,p.body,p.ad,
(select count(*)::int from community_likes where post=p.id and author not in (${hidden})) as likes,
exists(select 1 from community_likes where post=p.id and author=${alias}) as liked,
coalesce((select jsonb_agg(c order by c.id) from (select id,author,body from community_comments where post=p.id and author not in (${hidden}) order by id desc limit 30) c),'[]') as comments
from community_posts p where approved and author not in (${hidden}) order by created desc limit 50`;
    const pending =
      await tx`select id,body from community_posts where ad and not approved and (${role}='admin' or author=${alias}) order by created desc limit 50`;
    const reports =
      role === "admin"
        ? await tx`select target as alias,count(*)::int as total from community_flags where kind='report' group by target`
        : [];
    const peers = me.tags.length
      ? await tx<
          { alias: string; tags: string[] }[]
        >`select alias,tags from community_profiles where cardinality(tags)>0 and alias<>${alias} and alias not in (${hidden})`
      : [];
    const matches = peers
      .map((peer) => ({ alias: peer.alias, score: compatibility(me.tags, peer.tags) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 20);
    return { role, alias, posts, pending, reports, matches, tags: me.tags, topics };
  });
}
