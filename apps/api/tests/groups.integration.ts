import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import postgres from "postgres";
import { buildApp } from "../src/app.js";

test("four verified members keep their caps and shared budget across rejoin and restart", async (t) => {
  process.env.NODE_ENV = "test";
  const databaseUrl = process.env.DATABASE_URL;
  const target = databaseUrl && new URL(databaseUrl);
  if (
    !target ||
    !["localhost", "127.0.0.1", "[::1]"].includes(target.hostname) ||
    !target.pathname.endsWith("_test")
  ) {
    throw new Error("Use a loopback DATABASE_URL ending in _test.");
  }

  const inbox = new Map<string, string>();
  const start = () =>
    buildApp({
      databaseUrl: target.href,
      sendMail: async ({ email, token }) => {
        inbox.set(email, token);
      },
    });
  let app = start();
  async function account() {
    const email = `${randomUUID()}@example.test`;
    const res = await app.inject({
      method: "POST",
      url: "/planner/register",
      payload: { email, password: randomUUID() },
    });
    assert.equal(res.statusCode, 201);
    const cookie = res.headers["set-cookie"]?.toString().split(";")[0] ?? "";
    const post = async (
      action: string,
      payload: object = {},
      expected: number | number[] = 200,
    ) => {
      const reply = await app.inject({
        method: "POST",
        url: `/planner/${action}`,
        headers: { cookie },
        payload,
      });
      if (Array.isArray(expected)) assert.ok(expected.includes(reply.statusCode), action);
      else assert.equal(reply.statusCode, expected, action);
      return reply.json();
    };
    await post("verify-email", { token: inbox.get(email) });
    return post;
  }

  try {
    const owner = await account();
    const { invite, member } = await owner("state");
    const guests = await Promise.all([account(), account(), account()]);
    const clients = [owner, ...guests];
    const caps = [550000, 500000, 450000, 400000];
    const members = new Map<string, number>();
    for (const [index, post] of clients.entries()) {
      const state = await post("session", { invite });
      const cap = caps[index];
      assert.ok(cap);
      members.set(state.member, cap);
      await post("cap", { member: state.member, cap });
    }
    assert.equal(members.size, 4);
    for (const guest of guests) {
      assert.deepEqual((await guest("cap", { member, cap: 1 }, 403)).errors, ["OWN_CAP"]);
      assert.deepEqual((await guest("session", { invite: randomUUID() }, 404)).errors, ["INVITE"]);
      assert.ok((await guest("state")).invite === invite);
      assert.ok((await guest("home")).invite !== invite);
      assert.equal((await guest("session", { invite })).members.length, 4);
    }
    const trip = {
      origin: "p014",
      date: "2035-12-18",
      start: "08:00",
      end: "18:00",
      budget: 1600000,
      interests: ["art"],
    };
    await owner("propose", trip);
    for (const guest of guests) {
      assert.deepEqual((await guest("propose", { ...trip, budget: 1 }, 403)).errors, ["OWNER"]);
    }
    const { draft } = await owner("manual", trip);
    const { stops } = await owner("confirm", { draft, places: ["p001"] });
    const initial = await owner("save", { draft, stops });
    assert.equal(initial.version, 1);
    const guest = guests[0];
    assert.ok(guest);
    const reportBody = { draft, version: 1, place: "p001", reason: "wrong_price" };
    const [report, repeated] = await Promise.all([
      guest("report-stop", reportBody),
      owner("report-stop", reportBody),
    ]);
    assert.deepEqual(report, repeated);
    assert.ok(report.runId);
    assert.equal(report.runId, initial.runId);
    await guest("home");
    assert.deepEqual(await guest("stop-reports"), []);
    assert.deepEqual((await guest("run-log", { runId: report.runId }, 403)).errors, ["PRIVATE"]);
    assert.deepEqual((await guest("report-stop", reportBody, 403)).errors, ["PRIVATE"]);
    await guest("session", { invite });
    const edit = await guest("edit-open", { draft });
    assert.equal(edit.version, 1);
    const race = await Promise.all(
      [owner, guest].map((post, i) =>
        post(
          "edit-save",
          {
            draft,
            version: 1,
            stops: [{ ...stops[0], start: i ? "09:15" : "09:30", end: "11:00" }],
          },
          [200, 409],
        ),
      ),
    );
    const winner = race.find((r) => r.version === 2);
    assert.ok(winner);
    assert.deepEqual(race.find((r) => r.errors)?.errors, ["CONFLICT"]);
    await app.close();
    app = start();
    for (const post of clients) {
      const state = await post("state");
      assert.deepEqual(state.saved, [winner]);
      assert.deepEqual(await post("stop-reports"), [report]);
      const log = await post("run-log", { runId: report.runId });
      assert.equal(log.run.runId, initial.runId);
      assert.deepEqual(log.reports, [report]);
      assert.equal(state.budget, trip.budget);
      assert.equal(state.members.length, 4);
      for (const row of state.members) {
        assert.ok(members.has(row.member));
        assert.equal(row.cap, members.get(row.member));
      }
    }
    const sql = postgres(target.href, { max: 1 });
    async function waitForWriters(tx: postgres.TransactionSql, count: number) {
      for (let i = 0; i < 200; i++) {
        await tx`select pg_stat_clear_snapshot()`;
        const [row] = await tx`select count(*)::int as waiting from pg_stat_activity
                where datname=current_database() and cardinality(pg_blocking_pids(pid))>0`;
        if (row?.waiting >= count) return;
        await wait(25);
      }
      assert.fail("Group writers did not reach the lock");
    }
    try {
      await t.test("a session switching groups during report submission loses access", async () => {
        const queued = await sql.begin(async (tx) => {
          await tx`select invite from planner_sessions where invite=${invite} for update`;
          const switched = guest("home");
          await waitForWriters(tx, 1);
          const posted = guest("report-stop", { ...reportBody, version: 2, reason: "closed" }, 403);
          await waitForWriters(tx, 2);
          return { switched, posted };
        });
        await queued.switched;
        const denied = await queued.posted;
        await guest("session", { invite });
        assert.deepEqual(denied.errors, ["PRIVATE"]);
        assert.deepEqual(await owner("stop-reports"), [report]);
      });
      await t.test(
        "PostgreSQL rejects unsupported reasons and negative report versions",
        async () => {
          for (const [version, reason] of [
            [-1, "closed"],
            [1, "other"],
          ] as const) {
            await assert.rejects(
              sql.begin(async (tx) => {
                await tx`insert into planner_stop_reports(id,draft,version,place,reason,reported_at)
                  values(${randomUUID()},${draft},${version},'p001',${reason},now())`;
                throw new Error("Invalid report accepted");
              }),
              { code: "23514" },
            );
          }
        },
      );
      await t.test(
        "a cap update queued before an edit rejects the stale group snapshot and allows rechecking",
        async () => {
          const guestId = (await guest("state")).member;
          const local = {
            draft,
            version: winner.version,
            stops: [{ ...winner.stops[0], end: "10:45" }],
          };
          // Hold the group lock until both HTTP requests have read the same committed
          // revision. Queue the cap writer first and observe each lock wait.
          const queued = await sql.begin(async (tx) => {
            await tx`select revision from planner_groups where invite=${invite} for update`;
            const cap = guest("cap", { member: guestId, cap: 50000 });
            await waitForWriters(tx, 1);
            const save = owner("edit-save", local, [200, 409]);
            await waitForWriters(tx, 2);
            return { cap, save };
          });
          await queued.cap;
          assert.deepEqual((await queued.save).errors, ["CHANGED"]);
          const fresh = await owner("edit-open", { draft });
          assert.equal(fresh.version, winner.version);
          assert.deepEqual(fresh.stops, winner.stops);
          assert.ok(fresh.report.errors.includes("CAP"));
          const checked = await owner("edit-review", local);
          assert.equal(checked.stops[0].end, "10:45");
          assert.ok(checked.report.errors.includes("CAP"));
          await guest("cap", { member: guestId, cap: 500000 });
          assert.deepEqual((await owner("edit-review", local)).report.errors, []);
          assert.equal((await owner("edit-save", local)).version, 3);
        },
      );
      await t.test("plans missing validation context or a version remain read-only", async () => {
        for (const field of ["constraints", "version"]) {
          const legacy = randomUUID();
          await sql`insert into planner_saved(draft,invite,plan)
            select ${legacy},invite,(plan - ${field}::text - 'runLog') || jsonb_build_object('draft',${legacy}::text)
            from planner_saved where draft=${draft}`;
          for (const action of ["edit-open", "edit-review", "edit-save"]) {
            const body =
              action === "edit-open"
                ? { draft: legacy }
                : { draft: legacy, version: 3, stops: winner.stops };
            assert.deepEqual((await guest(action, body, 409)).errors, ["LEGACY"]);
          }
          const entry = (await guest("state")).saved.find(
            (p: { draft: string }) => p.draft === legacy,
          );
          assert.ok(entry);
          assert.equal(entry.version, undefined);
          assert.equal(entry.constraints, undefined);
          const historical = await guest("report-stop", {
            ...reportBody,
            draft: legacy,
            version: 0,
          });
          assert.equal(historical.runId, null);
          assert.deepEqual((await owner("run-log", { runId: report.runId })).reports, [report]);
        }
      });
    } finally {
      await sql.end();
    }
  } finally {
    await app.close();
  }
});
