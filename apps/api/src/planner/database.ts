import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { parseEnv } from "node:util";
import postgres from "postgres";
import { updateVisits, type Visit, type VisitRequest } from "./visits.js";
import type { Stop } from "./catalog.js";
import { community, createCommunity } from "./community.js";
import type { StopReport, SavedRun } from "@ai-travel-planner/shared";

export type Member = { member: string; cap: number | null; interests: string[] };
export type Saved = {
  draft: string;
  date: string;
  // Plans saved before KAN-68 lack the information needed to revalidate edits.
  version?: number;
  runLog?: SavedRun;
  constraints?: { origin: string; start: string; end: string; budget: number };
  stops: Stop[];
  perPerson: number[];
  total: number;
};
export type Group = {
  invite: string;
  members: Member[];
  saved: Saved[];
  reports?: StopReport[];
  budget?: number;
  revision?: number;
};
type Account = { id: string; email: string; verified: boolean };
export type Purpose = "verify" | "reset";
type Delivery = { id: string; sequence: string };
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
      await tx`alter table planner_accounts add column if not exists visits jsonb not null default '[]'`;
      await tx`create sequence if not exists planner_mail_sequence`;
      await tx`alter table planner_accounts add column if not exists mail_floor bigint not null default 0`;
      await tx`create table if not exists planner_email_tokens (
        account_id uuid not null references planner_accounts on delete cascade,
        purpose text not null check (purpose in ('verify','reset')),
        digest text not null unique, expires_at timestamptz not null,
        primary key(account_id,purpose)
      )`;
      await tx`alter table planner_email_tokens add column if not exists mail_order bigint not null default 0`;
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
      await tx`create index if not exists planner_sessions_by_account on planner_sessions(account_id)`;
      await tx`create table if not exists planner_saved (
        draft uuid primary key, invite uuid not null references planner_groups,
        plan jsonb not null, saved_at timestamptz not null default now()
      )`;
      await tx`create index if not exists planner_saved_by_group on planner_saved(invite,saved_at)`;
      await createCommunity(tx);
      await tx`create table if not exists planner_stop_reports (
        id uuid not null unique, draft uuid not null references planner_saved(draft) on delete cascade,
        version integer not null, place text not null, reason text not null,
        reported_at timestamptz not null,
        primary key(draft,version,place,reason)
      )`;
      // Also upgrade tables created before these checks were introduced.
      const checks = await tx<{ conname: string }[]>`select conname from pg_constraint
        where conrelid='planner_stop_reports'::regclass and contype='c'`;
      if (!checks.some((c) => c.conname === "planner_stop_reports_version_check"))
        await tx`alter table planner_stop_reports add constraint planner_stop_reports_version_check check(version>=0)`;
      if (!checks.some((c) => c.conname === "planner_stop_reports_reason_check"))
        await tx`alter table planner_stop_reports add constraint planner_stop_reports_reason_check
          check(reason in ('closed','wrong_price','too_far','poor_fit'))`;
      await tx`create table if not exists planner_telemetry (
        id bigserial primary key,
        run_id uuid not null,
        event text not null,
        recorded_at timestamptz not null default now(),
        payload jsonb not null
      )`;
      await tx`create index if not exists planner_telemetry_by_time on planner_telemetry(recorded_at desc)`;
      await tx`create index if not exists planner_telemetry_by_run on planner_telemetry(run_id, id asc)`;
      await tx`create table if not exists planner_alerts (
        id uuid primary key,
        run_id uuid,
        rule text not null,
        severity text not null check (severity in ('warning','critical')),
        fired_at timestamptz not null default now(),
        threshold text not null,
        observed text not null,
        message text not null
      )`;
      await tx`create index if not exists planner_alerts_by_time on planner_alerts(fired_at desc)`;
    });
  } catch (error) {
    await sql.end();
    throw error;
  }
  return {
    close: () => sql.end(),
    async visits(digest: string, request: VisitRequest) {
      return sql.begin(async (tx) => {
        const [account] = await tx<
          { id: string; visits: Visit[] }[]
        >`select a.id,a.visits from planner_accounts a join planner_sessions s on s.account_id=a.id
          where s.digest=${digest} and s.expires_at>now() and a.verified_at is not null for update of a`;
        if (!account) return null;
        const next = updateVisits(account.visits, request);
        if (next && "place" in request)
          await tx`update planner_accounts set visits=${tx.json(next)} where id=${account.id}`;
        return next;
      });
    },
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
    community: (account: string, input: Parameters<typeof community>[2]) =>
      community(sql, account, input),
    // No locks or open transactions while SMTP is in flight. Order by request,
    // so a slow completion cannot replace a newer success or undo a reset.
    async prepareDelivery(email: string, purpose: Purpose) {
      const [delivery] = await sql<
        Delivery[]
      >`select id,nextval('planner_mail_sequence') as sequence
        from planner_accounts where email=${email} and (${purpose}='reset' or verified_at is null)`;
      return delivery;
    },
    async activateDelivery(delivery: Delivery, purpose: Purpose, digest: string) {
      return sql.begin(async (tx) => {
        const [account] =
          await tx`select id from planner_accounts where id=${delivery.id} and mail_floor<${delivery.sequence}
            and (${purpose}='reset' or verified_at is null) for update`;
        if (!account) return;
        await tx`insert into planner_email_tokens(account_id,purpose,digest,expires_at,mail_order)
          values (${account.id},${purpose},${digest},clock_timestamp()+${minutes[purpose]}*interval '1 minute',${delivery.sequence})
          on conflict(account_id,purpose) do update set digest=excluded.digest,expires_at=excluded.expires_at,mail_order=excluded.mail_order
          where planner_email_tokens.mail_order<excluded.mail_order`;
      });
    },
    async verifyEmail(digest: string, session: string) {
      return sql.begin(async (tx) => {
        const [account] =
          await tx`select a.id from planner_accounts a join planner_sessions s on s.account_id=a.id
          where s.digest=${session} and s.expires_at>now() for update of a`;
        if (!account) return false;
        const [token] = await tx`delete from planner_email_tokens where account_id=${account.id}
          and digest=${digest} and purpose='verify' and expires_at>clock_timestamp() returning account_id`;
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
        await tx`update planner_accounts set password_hash=${hash},verified_at=coalesce(verified_at,now()),
          mail_floor=nextval('planner_mail_sequence') where id=${account.id}`;
        await tx`delete from planner_email_tokens where account_id=${account.id}`;
        await tx`delete from planner_sessions where account_id=${account.id}`;
        return true;
      });
    },
    async switchGroup(digest: string, invite?: string) {
      return sql.begin(async (tx) => {
        const [session] = await tx<
          { account_id: string; verified: boolean }[]
        >`select s.account_id,a.verified_at is not null as verified from planner_sessions s
          join planner_accounts a on a.id=s.account_id where s.digest=${digest} and s.expires_at>now() for update of s`;
        if (!session) return "SESSION";
        if (!session.verified) return "UNVERIFIED";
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
    async listReports(digest: string, invite: string, draft?: string) {
      return sql<StopReport[]>`select r.id, r.draft, r.version, r.place, r.reason,
        r.reported_at as "reportedAt", p.plan->>'date' as date, p.plan#>>'{runLog,runId}' as "runId"
        from planner_stop_reports r join planner_saved p on p.draft=r.draft
        join planner_sessions s on s.invite=p.invite and s.digest=${digest} and s.expires_at>now()
        where p.invite=${invite} ${draft ? sql`and p.draft=${draft}` : sql``}
        order by r.reported_at desc,r.id`;
    },
    async addReport(digest: string, invite: string, entry: StopReport) {
      return sql.begin(async (tx) => {
        // A concurrent edit or group switch must not redirect a report.
        const [current] =
          await tx`select p.plan from planner_saved p join planner_sessions s on s.invite=p.invite
          where s.digest=${digest} and s.expires_at>now() and p.invite=${invite} and p.draft=${entry.draft}
          for share of s,p`;
        if (!current) return "PRIVATE" as const;
        if ((current.plan.constraints ? (current.plan.version ?? 0) : 0) !== entry.version)
          return "REPORT_STALE" as const;
        const { id, draft, version, place, reason, reportedAt } = entry;
        const [inserted] =
          await tx`insert into planner_stop_reports(id,draft,version,place,reason,reported_at)
          values(${id},${draft},${version},${place},${reason},${reportedAt})
          on conflict(draft,version,place,reason) do nothing returning id`;
        if (inserted) return entry;
        const [existing] = await tx<
          { id: string; reportedAt: Date }[]
        >`select id,reported_at as "reportedAt"
          from planner_stop_reports where draft=${draft} and version=${version} and place=${place} and reason=${reason}`;
        if (!existing) throw new Error("Could not resolve duplicate stop report.");
        return { ...entry, id: existing.id, reportedAt: existing.reportedAt.toISOString() };
      });
    },
    async load(digest: string) {
      // A single snapshot for permission, member order, revision and saved plans.
      const [row] = await sql<
        {
          verified: boolean;
          member: string;
          invite: string;
          budget: number | null;
          revision: number;
          members: Member[];
          saved: Saved[];
        }[]
      >`select a.verified_at is not null as verified,me.member,s.invite,g.budget,g.revision,
        (select jsonb_agg(jsonb_build_object('member',m.member,'cap',m.cap,'interests',m.interests) order by m.position)
          from planner_members m where m.invite=g.invite) as members,
        coalesce((select jsonb_agg(p.plan order by p.saved_at) from planner_saved p where p.invite=g.invite),'[]') as saved
        from planner_sessions s join planner_accounts a on a.id=s.account_id
        join planner_members me on me.invite=s.invite and me.account_id=s.account_id
        left join planner_groups g on g.invite=s.invite and a.verified_at is not null
        where s.digest=${digest} and s.expires_at>now()`;
      if (!row) return;
      if (!row.verified) return "UNVERIFIED" as const;
      const { members, invite, revision, budget, saved } = row;
      const user = members.find((m) => m.member === row.member);
      if (!user) return;
      const group: Group = { invite, members, revision, saved };
      if (budget !== null) group.budget = budget;
      return { group, user };
    },
    // Reject stale validations without holding locks across weather or model requests.
    async write(
      digest: string,
      group: Group,
      user: Member,
      plan?: Saved,
      expectedVersion?: number,
    ) {
      return sql.begin(async (tx) => {
        const [session] =
          await tx`select account_id from planner_sessions where digest=${digest} and invite=${group.invite} and expires_at>now() for share`;
        if (!session) return false;
        const [current] =
          await tx`select revision from planner_groups where invite=${group.invite} for update`;
        if (plan) {
          const [existing] =
            await tx`select plan from planner_saved where invite=${group.invite} and draft=${plan.draft}`;
          // All writes for this group take the same lock. Check the plan version
          // after acquiring it so two validated edits cannot both commit.
          if (expectedVersion !== undefined) {
            if (existing?.plan.version !== expectedVersion) return "CONFLICT" as const;
          } else if (existing) return existing.plan as Saved;
        }
        if (current?.revision !== group.revision) return false;
        await tx`update planner_groups set revision=revision+1,budget=${group.budget ?? null} where invite=${group.invite}`;
        if (plan) {
          if (expectedVersion !== undefined) {
            await tx`update planner_saved set plan=${tx.json(plan)} where draft=${plan.draft} and invite=${group.invite}`;
          } else
            await tx`insert into planner_saved(draft,invite,plan) values(${plan.draft},${group.invite},${tx.json(plan)})`;
          return plan;
        }
        await tx`update planner_members set cap=${user.cap},interests=${tx.array(user.interests, 25)} where account_id=${session.account_id} and invite=${group.invite}`;
        return true;
      });
    },
    async recordTelemetry(records: { runId: string; event: string; timestampMs: number }[]) {
      if (!records.length) return;
      await sql.begin(async (tx) => {
        for (const record of records) {
          await tx`insert into planner_telemetry(run_id, event, recorded_at, payload)
            values(${record.runId}, ${record.event}, ${new Date(record.timestampMs).toISOString()}, ${tx.json(record)})`;
        }
      });
    },
    async listTelemetrySince(sinceIso?: string) {
      const rows = sinceIso
        ? await sql<{ payload: Record<string, unknown> }[]>`
            select payload from planner_telemetry where recorded_at >= ${sinceIso} order by id asc`
        : await sql<{ payload: Record<string, unknown> }[]>`
            select payload from planner_telemetry order by id asc limit 10000`;
      return rows.map((row) => row.payload);
    },
    async getRunTelemetry(runId: string) {
      const rows = await sql<{ payload: Record<string, unknown> }[]>`
        select payload from planner_telemetry where run_id = ${runId} order by id asc`;
      return rows.map((row) => row.payload);
    },
    async recordAlert(alert: {
      id: string;
      runId: string | null;
      rule: string;
      severity: "warning" | "critical";
      firedAt: string;
      threshold: string;
      observed: string;
      message: string;
    }) {
      await sql`insert into planner_alerts(id, run_id, rule, severity, fired_at, threshold, observed, message)
        values(${alert.id}, ${alert.runId}, ${alert.rule}, ${alert.severity}, ${alert.firedAt}, ${alert.threshold}, ${alert.observed}, ${alert.message})
        on conflict (id) do nothing`;
    },
    async listAlerts(limit = 50, runId?: string) {
      const safeLimit = Math.min(Math.max(1, Math.trunc(limit)), 200);
      return runId
        ? sql<
            {
              id: string;
              runId: string | null;
              rule: string;
              severity: "warning" | "critical";
              firedAt: string;
              threshold: string;
              observed: string;
              message: string;
            }[]
          >`select id, run_id as "runId", rule, severity, fired_at::text as "firedAt", threshold, observed, message
            from planner_alerts where run_id = ${runId} order by fired_at desc limit ${safeLimit}`
        : sql<
            {
              id: string;
              runId: string | null;
              rule: string;
              severity: "warning" | "critical";
              firedAt: string;
              threshold: string;
              observed: string;
              message: string;
            }[]
          >`select id, run_id as "runId", rule, severity, fired_at::text as "firedAt", threshold, observed, message
            from planner_alerts order by fired_at desc limit ${safeLimit}`;
    },
  };
}

export type Database = Awaited<ReturnType<typeof openDatabase>>;
