import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { test } from "node:test";
import postgres from "postgres";
import { setTimeout as wait } from "node:timers/promises";
import { buildApp } from "../src/app.js";
import { openDatabase } from "../src/planner/database.js";

test("Postgres accounts, private plans and group permissions survive an API restart", async () => {
  process.env.NODE_ENV = "test";
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl || !new URL(databaseUrl).pathname.endsWith("_test"))
    throw new Error("Use a disposable DATABASE_URL ending in _test.");
  const inbox: { email: string; purpose: string; token: string }[] = [];
  const options = {
    databaseUrl,
    sendMail: async (message: (typeof inbox)[number]) => {
      inbox.push(message);
    },
  };
  const sql = postgres(databaseUrl, { max: 1 });
  let app = buildApp(options);
  const post = (path: string, cookie = "", payload: Record<string, unknown> = {}) =>
    app.inject({ method: "POST", url: `/planner/${path}`, headers: { cookie }, payload });
  const credentials = { email: `${randomUUID()}@example.test`, password: randomUUID() };
  const second = { email: `${randomUUID()}@example.test`, password: randomUUID() };
  const cookieOf = (res: { headers: Record<string, unknown> }) =>
    String(res.headers["set-cookie"]).split(";")[0] ?? "";
  try {
    assert.equal((await post("session")).statusCode, 401);
    assert.equal((await post("register", "", { ...credentials, password: "a" })).statusCode, 400);
    const registration = await post("register", "", credentials);
    assert.equal(registration.statusCode, 201);
    assert.ok(String(registration.headers["set-cookie"]).includes("HttpOnly"));
    assert.equal(registration.body.includes(credentials.password), false);
    const owner = cookieOf(registration);
    assert.equal(registration.json().verified, false);
    assert.equal((await post("state", owner)).statusCode, 403);
    const initial = inbox[0];
    assert.ok(initial && initial.purpose === "verify" && initial.email === credentials.email);
    assert.ok(!registration.body.includes(initial.token));
    assert.equal((await post("resend-verification", owner)).statusCode, 200);
    assert.equal((await post("verify-email", owner, { token: initial.token })).statusCode, 400);
    const verify = { token: inbox.at(-1)?.token };
    assert.equal((await post("verify-email", owner, verify)).statusCode, 200);
    assert.equal((await post("verify-email", owner, verify)).statusCode, 400);
    assert.equal((await post("me", owner)).json().verified, true);
    const normalized = { ...credentials, email: credentials.email.toUpperCase() };
    assert.equal((await post("register", "", normalized)).statusCode, 409);
    assert.equal(
      (await post("login", "", { ...credentials, password: randomUUID() })).statusCode,
      401,
    );
    assert.equal((await post("me", `${owner}1`)).statusCode, 401);
    const group = (await post("state", owner)).json();
    const other = cookieOf(await post("register", "", second));
    const secondLink = { token: inbox.at(-1)?.token };
    assert.equal((await post("session", other, { invite: group.invite })).statusCode, 403);
    assert.equal((await post("verify-email", owner, secondLink)).statusCode, 400);
    assert.equal((await post("verify-email", other, secondLink)).statusCode, 200);
    const home = (await post("state", other)).json();
    assert.notEqual(home.invite, group.invite);
    const guest = (await post("session", other, { invite: group.invite })).json();
    assert.equal(guest.members.length, 2);
    assert.equal(JSON.stringify(guest).includes(credentials.email), false);
    assert.equal((await post("cap", other, { member: group.member, cap: 10 })).statusCode, 403);
    assert.equal(
      (await post("cap", other, { member: guest.member, cap: 250000, interests: ["art"] }))
        .statusCode,
      200,
    );
    const trip = {
      origin: "p014",
      date: "2035-12-18",
      start: "08:00",
      end: "18:00",
      budget: 500000,
      interests: ["art"],
    };
    assert.equal((await post("propose", other, trip)).statusCode, 403);
    const revision = async () => {
      const [row] = await sql`select revision from planner_groups where invite=${group.invite}`;
      return row?.revision;
    };
    const before = await revision();
    for (const cap of [0, 1.5]) {
      const bad = await post("propose", owner, { ...trip, cap });
      assert.equal(bad.statusCode, 400);
      assert.deepEqual(bad.json().errors, ["CAP_INPUT"]);
    }
    assert.equal(await revision(), before);
    const { draft, group: updated } = (
      await post("propose", owner, { ...trip, cap: 250000 })
    ).json();
    assert.ok(draft);
    assert.equal(updated.members[0].cap, 250000);
    assert.equal(await revision(), before + 1);
    assert.equal((await post("state", other)).json().members[0].cap, 250000);
    assert.equal((await post("save", owner, { draft, stops: [] })).statusCode, 409);
    const { stops } = (await post("confirm", owner, { draft, pins: [], remove: [] })).json();
    assert.ok(stops.length);
    assert.equal((await post("save", other, { draft, stops })).statusCode, 403);
    assert.deepEqual((await post("state", other)).json().saved, []);
    const saves = await Promise.all([
      post("save", owner, { draft, stops }),
      post("save", owner, { draft, stops }),
    ]);
    assert.deepEqual(
      saves.map((r) => r.statusCode),
      [200, 200],
    );
    await app.close();
    app = buildApp(options);
    const recovered = (await post("state", other)).json();
    assert.equal(recovered.saved.length, 1);
    assert.equal(recovered.members[1].cap, 250000);
    assert.equal((await post("home", other)).json().invite, home.invite);
    assert.deepEqual((await post("state", other)).json().saved, []);
    await post("logout", owner);
    assert.equal((await post("state", owner)).statusCode, 401);
    const login = await post("login", "", normalized);
    assert.equal(login.statusCode, 200);
    assert.ok(cookieOf(login) !== owner);
    assert.equal((await post("state", cookieOf(login))).json().saved[0].draft, draft);
    const another = await post("login", "", credentials);
    const unknown = await post("forgot-password", "", { email: `${randomUUID()}@example.test` });
    const requestReset = async () => {
      const count = inbox.length;
      const result = await post("forgot-password", "", { email: credentials.email });
      assert.equal(result.statusCode, 202);
      assert.equal(unknown.statusCode, result.statusCode);
      assert.deepEqual(unknown.json(), result.json());
      for (let i = 0; i < 100 && inbox.length === count; i++) await wait(25);
      const item = inbox[count];
      assert.ok(item && item.purpose === "reset" && item.email === credentials.email);
      assert.ok(!result.body.includes(item.token));
      // The transport captures the message just before the activation transaction.
      const digest = createHash("sha256").update(item.token).digest("hex");
      for (let i = 0; i < 100; i++) {
        const [active] =
          await sql`select 1 from planner_email_tokens where digest=${digest} and purpose='reset'`;
        if (active) break;
        if (i === 99) assert.fail("Reset message was captured but the delivery did not activate");
        await wait(25);
      }
      return { token: item.token, password: randomUUID() };
    };
    const expired = await requestReset();
    await sql`update planner_email_tokens set expires_at=now()-interval '1 minute' where account_id=${registration.json().id}`;
    assert.equal((await post("reset-password", "", expired)).statusCode, 400);
    const reset = await requestReset();
    const weak = await post("reset-password", "", { ...reset, password: "short" });
    assert.equal(weak.statusCode, 400);
    assert.deepEqual(weak.json().errors, ["PASSWORD"]);
    assert.equal(
      (await post("verify-email", cookieOf(login), { token: reset.token })).statusCode,
      400,
    );
    const responses = await Promise.all([
      post("reset-password", "", reset),
      post("reset-password", "", reset),
    ]);
    assert.deepEqual(responses.map((r) => r.statusCode).sort(), [200, 400]);
    for (const session of [login, another])
      assert.equal((await post("me", cookieOf(session))).statusCode, 401);
    assert.equal((await post("login", "", credentials)).statusCode, 401);
    const restored = await post("login", "", {
      email: credentials.email,
      password: reset.password,
    });
    assert.equal(restored.statusCode, 200);
    assert.equal((await post("state", cookieOf(restored))).json().saved[0].draft, draft);
  } finally {
    await sql.end();
    await app.close();
  }
});

test("verification rejects expiry and preserves a fresh link across an account switch", async () => {
  process.env.NODE_ENV = "test";
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl || !new URL(databaseUrl).pathname.endsWith("_test"))
    throw new Error("Use a disposable test database.");
  const mailbox = new Map<string, string>();
  const app = buildApp({
    databaseUrl,
    sendMail: async ({ email, token }) => {
      mailbox.set(email, token);
    },
  });
  const sql = postgres(databaseUrl, { max: 1 });
  const post = (action: string, cookie = "", payload: Record<string, unknown> = {}) =>
    app.inject({ method: "POST", url: `/planner/${action}`, headers: { cookie }, payload });
  const cookieOf = (res: { headers: Record<string, unknown> }) =>
    String(res.headers["set-cookie"]).split(";")[0] ?? "";
  const recipient = { email: `${randomUUID()}@example.test`, password: randomUUID() };
  try {
    const registration = await post("register", "", recipient);
    assert.equal(registration.statusCode, 201);
    const session = cookieOf(registration);
    const expired = mailbox.get(recipient.email);
    assert.ok(expired);
    const changed = await sql`update planner_email_tokens set expires_at=clock_timestamp()
      where account_id=${registration.json().id} and purpose='verify'`;
    assert.equal(changed.count, 1);
    assert.equal((await post("verify-email", session, { token: expired })).statusCode, 400);
    assert.equal((await post("me", session)).json().verified, false);

    assert.equal((await post("resend-verification", session)).statusCode, 200);
    const token = mailbox.get(recipient.email);
    assert.ok(token && token !== expired);
    const other = await post("register", "", {
      email: `${randomUUID()}@example.test`,
      password: randomUUID(),
    });
    assert.equal(other.statusCode, 201);
    const wrong = cookieOf(other);
    assert.equal((await post("verify-email", wrong, { token })).statusCode, 400);
    assert.equal((await post("me", wrong)).json().verified, false);
    const switched = await post("login", wrong, recipient);
    assert.equal(switched.statusCode, 200);
    assert.equal((await post("me", wrong)).statusCode, 401);
    const current = cookieOf(switched);
    assert.equal((await post("verify-email", current, { token })).statusCode, 200);
    assert.equal((await post("me", current)).json().verified, true);
    assert.equal((await post("verify-email", session, { token })).statusCode, 400);
  } finally {
    await sql.end();
    await app.close();
  }
});

test("four accounts can register and log in concurrently", async () => {
  process.env.NODE_ENV = "test";
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl || !new URL(databaseUrl).pathname.endsWith("_test"))
    throw new Error("Use a disposable DATABASE_URL ending in _test.");
  const app = buildApp({ databaseUrl, sendMail: async () => {} });
  const users = Array.from({ length: 4 }, () => ({
    email: `${randomUUID()}@example.test`,
    password: randomUUID(),
  }));
  try {
    for (const [action, status] of [
      ["register", 201],
      ["login", 200],
    ] as const) {
      const results = await Promise.all(
        users.map((payload) => app.inject({ method: "POST", url: `/planner/${action}`, payload })),
      );
      assert.deepEqual(
        results.map((r) => r.statusCode),
        users.map(() => status),
      );
    }
  } finally {
    await app.close();
  }
});

test("a failed resend leaves the original verification link usable and verification is rate limited", async () => {
  process.env.NODE_ENV = "test";
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl || !new URL(databaseUrl).pathname.endsWith("_test"))
    throw new Error("Use a disposable test database.");
  let original = "";
  const app = buildApp({
    databaseUrl,
    sendMail: async ({ token }) => {
      if (original)
        throw Object.assign(new Error("Simulated delivery failure"), { code: "ETIMEDOUT" });
      original = token;
    },
  });
  try {
    const registration = await app.inject({
      method: "POST",
      url: "/planner/register",
      payload: { email: `${randomUUID()}@example.test`, password: randomUUID() },
    });
    const cookie = String(registration.headers["set-cookie"]).split(";")[0] ?? "";
    const post = (action: string, payload: Record<string, unknown>) =>
      app.inject({ method: "POST", url: `/planner/${action}`, headers: { cookie }, payload });
    assert.equal((await post("resend-verification", {})).statusCode, 503);
    assert.equal((await post("verify-email", { token: original })).statusCode, 200);
    for (let i = 0; i < 9; i++)
      assert.equal((await post("verify-email", { token: original })).statusCode, 400);
    assert.equal((await post("verify-email", { token: original })).statusCode, 429);
  } finally {
    await app.close();
  }
});

test("late SMTP completions cannot replace a newer link or revive a reset session", async () => {
  const url = process.env.DATABASE_URL;
  if (!url || !new URL(url).pathname.endsWith("_test"))
    throw new Error("Use a disposable test database.");
  const db = await openDatabase(url);
  const email = `${randomUUID()}@example.test`;
  const older = randomUUID();
  const newer = randomUUID();
  try {
    await db.signIn(email, randomUUID(), randomUUID(), "", undefined);
    const first = await db.prepareDelivery(email, "reset");
    const second = await db.prepareDelivery(email, "reset");
    const inFlight = await db.prepareDelivery(email, "reset");
    assert.ok(first && second && inFlight);
    await db.activateDelivery(second, "reset", newer);
    await db.activateDelivery(first, "reset", older);
    assert.equal(await db.canReset(older), false);
    assert.equal(await db.canReset(newer), true);
    await db.resetPassword(newer, randomUUID());
    await db.activateDelivery(inFlight, "reset", older);
    assert.equal(await db.canReset(older), false);
  } finally {
    await db.close();
  }
});
