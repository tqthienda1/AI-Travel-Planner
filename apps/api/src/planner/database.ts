import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { parseEnv } from "node:util";
import postgres from "postgres";
import type { Stop } from "./catalog.js";

export type Member = { member: string; cap: number | null; interests: string[] };
export type Saved = {
  draft: string;
  date: string;
  stops: Stop[];
  perPerson: number[];
  total: number;
};
export type Group = {
  invite: string;
  members: Member[];
  saved: Saved[];
  budget?: number;
  revision?: number;
};
type Account = { id: string; email: string; verified: boolean };
export type Purpose = "verify" | "reset";
export const minutes = { verify: 1440, reset: 15 };
export const lifetime = 7 * 24 * 60 * 60;

export function databaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  if (process.env.NODE_ENV !== "production") {
    try {
      const config = readFileSync(
        join(homedir(), ".config", "ai-travel-planner", "database.env"),
        "utf8",
      );
      const url = parseEnv(config).DATABASE_URL;
      if (url) return url;
    } catch {
      /* Report configuration errors without including private values. */
    }
  }
  throw new Error("Configure PostgreSQL using DATABASE_URL before starting the API.");
}

export async function openDatabase(url: string) {
  const sql = postgres(url, { max: 6, connect_timeout: 5, onnotice: () => {} });
  try {
    await sql.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(431417)`;
      await tx`create table if not exists planner_accounts (
        id uuid primary key default gen_random_uuid(),
        email text not null unique check(email=lower(email)),
        password_hash text not null,
        created_at timestamptz not null default now()
      )`;
      await tx`alter table planner_accounts add column if not exists verified_at timestamptz`;
      await tx`create table if not exists planner_email_tokens (
        account_id uuid not null references planner_accounts on delete cascade,
        purpose text not null check (purpose in ('verify','reset')),
        digest text not null unique, expires_at timestamptz not null,
        primary key(account_id,purpose)
      )`;
      await tx`create table if not exists planner_groups (
        invite uuid primary key default gen_random_uuid(),
        owner_id uuid not null unique references planner_accounts,
        budget integer check (budget>0),
        revision integer not null default 0
      )`;
      await tx`create table if not exists planner_members (
        invite uuid not null references planner_groups,
        account_id uuid not null references planner_accounts,
        member uuid not null unique default gen_random_uuid(),
        position smallint not null check(position between 1 and 12),
        cap integer check(cap>0), interests text[] not null default '{}',
        primary key(invite, account_id), unique(invite,position)
      )`;
      await tx`create table if not exists planner_sessions (
        digest text primary key, account_id uuid not null, invite uuid not null,
        expires_at timestamptz not null,
        foreign key(invite,account_id) references planner_members(invite,account_id)
      )`;
      await tx`create index if not exists planner_sessions_by_expiry on planner_sessions(expires_at)`;
      await tx`create table if not exists planner_saved (
        draft uuid primary key, invite uuid not null references planner_groups,
        plan jsonb not null, saved_at timestamptz not null default now()
      )`;
      await tx`create index if not exists planner_saved_by_group on planner_saved(invite,saved_at)`;
    });
  } catch (error) {
    await sql.end();
    throw error;
  }
  return {
    close: () => sql.end(),
    async credentials(email: string) {
      const [row] = await sql<
        { password_hash: string }[]
      >`select password_hash from planner_accounts where email=${email}`;
      return row?.password_hash;
    },
    async signIn(
      email: string,
      hash: string | undefined,
      digest: string,
      previous: string,
      checkedHash: string | undefined,
    ) {
      return sql.begin(async (tx) => {
        const [account] = hash
          ? await tx<
              Account[]
            >`insert into planner_accounts(email,password_hash) values(${email},${hash}) on conflict do nothing returning id,email,false as verified`
          : await tx<
              Account[]
            >`select id,email,verified_at is not null as verified from planner_accounts where email=${email} and password_hash=${checkedHash ?? null} for update`;
        if (!account) return;
        if (hash) {
          await tx`with added as (insert into planner_groups(owner_id) values(${account.id}) returning invite)
            insert into planner_members(invite,account_id,position) select invite,${account.id},1 from added`;
        }
        await tx`delete from planner_sessions where digest=${previous} or expires_at<=now()`;
        await tx`insert into planner_sessions(digest,account_id,invite,expires_at)
          select ${digest},owner_id,invite,now()+${lifetime} * interval '1 second' from planner_groups where owner_id=${account.id}`;
        return account;
      });
    },
    async me(digest: string) {
      const [account] = await sql<
        Account[]
      >`select a.id,a.email,a.verified_at is not null as verified from planner_accounts a join planner_sessions s on s.account_id=a.id
        where s.digest=${digest} and s.expires_at>now()`;
      return account;
    },
    logout: (digest: string) => sql`delete from planner_sessions where digest=${digest}`,
    async issue(email: string, purpose: Purpose, digest: string) {
      return sql.begin(async (tx) => {
        const [account] =
          await tx`select id,verified_at from planner_accounts where email=${email} for update`;
        if (!account || (purpose === "verify" && account.verified_at)) return false;
        await tx`insert into planner_email_tokens(account_id,purpose,digest,expires_at)
          values (${account.id},${purpose},${digest},now()+${minutes[purpose]}*interval '1 minute')
          on conflict(account_id,purpose) do update set digest=excluded.digest,expires_at=excluded.expires_at`;
        return true;
      });
    },
    async verifyEmail(digest: string, session: string) {
      return sql.begin(async (tx) => {
        const [account] =
          await tx`select a.id from planner_accounts a join planner_sessions s on s.account_id=a.id
          where s.digest=${session} and s.expires_at>now() for update of a`;
        if (!account) return false;
        const [token] = await tx`delete from planner_email_tokens where account_id=${account.id}
          and digest=${digest} and purpose='verify' and expires_at>now() returning account_id`;
        if (!token) return false;
        await tx`update planner_accounts set verified_at=now() where id=${account.id}`;
        return true;
      });
    },
    async canReset(digest: string) {
      const [row] =
        await sql`select 1 from planner_email_tokens where digest=${digest} and purpose='reset' and expires_at>now()`;
      return Boolean(row);
    },
    async resetPassword(digest: string, hash: string) {
      return sql.begin(async (tx) => {
        const [account] =
          await tx`select a.id from planner_accounts a join planner_email_tokens t on t.account_id=a.id
          where t.digest=${digest} and t.purpose='reset' and t.expires_at>now() for update of a`;
        if (!account) return false;
        const [claimed] =
          await tx`delete from planner_email_tokens where digest=${digest} and purpose='reset' and expires_at>clock_timestamp() returning account_id`;
        if (!claimed) return false;
        await tx`update planner_accounts set password_hash=${hash},verified_at=coalesce(verified_at,now()) where id=${account.id}`;
        await tx`delete from planner_email_tokens where account_id=${account.id}`;
        await tx`delete from planner_sessions where account_id=${account.id}`;
        return true;
      });
    },
    async switchGroup(digest: string, invite?: string) {
      return sql.begin(async (tx) => {
        const [session] = await tx<
          { account_id: string }[]
        >`select account_id from planner_sessions where digest=${digest} and expires_at>now() for update`;
        if (!session) return "SESSION";
        const account = session.account_id;
        const [group] = await tx<
          { invite: string }[]
        >`select invite from planner_groups where ${invite ? tx`invite=${invite}` : tx`owner_id=${account}`} for update`;
        if (!group) return "INVITE";
        const members = await tx<
          { account_id: string; position: number }[]
        >`select account_id,position from planner_members where invite=${group.invite}`;
        if (!members.some((m) => m.account_id === account)) {
          const used = new Set(members.map((m) => m.position));
          let position = 2;
          while (used.has(position)) position++;
          if (position > 12) return "FULL";
          await tx`insert into planner_members(invite,account_id,position) values(${group.invite},${account},${position})`;
          await tx`update planner_groups set revision=revision+1 where invite=${group.invite}`;
        }
        await tx`update planner_sessions set invite=${group.invite} where digest=${digest}`;
      });
    },
    async load(digest: string) {
      return sql.begin(async (tx) => {
        const [session] = await tx<
          { invite: string; account_id: string }[]
        >`select invite,account_id from planner_sessions where digest=${digest} and expires_at>now() for share`;
        if (!session) return;
        const { invite, account_id } = session;
        const [row] = await tx<
          { budget: number | null; revision: number }[]
        >`select budget,revision from planner_groups where invite=${invite} for share`;
        if (!row) return;
        const rows = await tx<
          (Member & { mine: boolean })[]
        >`select member,cap,interests,account_id=${account_id} as mine from planner_members where invite=${invite} order by position`;
        const members = rows.map(({ member, cap, interests }) => ({ member, cap, interests }));
        const user = members[rows.findIndex((m) => m.mine)];
        if (!user) return;
        const plans = await tx<
          { plan: Saved }[]
        >`select plan from planner_saved where invite=${invite} order by saved_at`;
        const group: Group = {
          invite,
          members,
          saved: plans.map((p) => p.plan),
          revision: row.revision,
        };
        if (row.budget !== null) group.budget = row.budget;
        return { group, user };
      });
    },
    // Reject stale validations without holding locks across weather or model requests.
    async write(digest: string, group: Group, user: Member, plan?: Saved) {
      return sql.begin(async (tx) => {
        const [session] =
          await tx`select account_id from planner_sessions where digest=${digest} and invite=${group.invite} and expires_at>now() for share`;
        if (!session) return false;
        const [current] =
          await tx`select revision from planner_groups where invite=${group.invite} for update`;
        if (plan) {
          const [existing] =
            await tx`select plan from planner_saved where invite=${group.invite} and draft=${plan.draft}`;
          if (existing) return existing.plan as Saved;
        }
        if (current?.revision !== group.revision) return false;
        await tx`update planner_groups set revision=revision+1,budget=${group.budget ?? null} where invite=${group.invite}`;
        if (plan) {
          await tx`insert into planner_saved(draft,invite,plan) values(${plan.draft},${group.invite},${tx.json(plan)})`;
          return plan;
        }
        await tx`update planner_members set cap=${user.cap},interests=${tx.array(user.interests, 25)} where account_id=${session.account_id} and invite=${group.invite}`;
        return true;
      });
    },
  };
}

export type Database = Awaited<ReturnType<typeof openDatabase>>;
