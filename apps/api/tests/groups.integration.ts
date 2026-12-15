import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { buildApp } from "../src/app.js";

test("four verified members keep their caps and shared budget across rejoin and restart", async () => {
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
    const post = async (action: string, payload: object = {}, expected = 200) => {
      const reply = await app.inject({
        method: "POST",
        url: `/planner/${action}`,
        headers: { cookie },
        payload,
      });
      assert.equal(reply.statusCode, expected, action);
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
    await app.close();
    app = start();
    for (const post of clients) {
      const state = await post("state");
      assert.equal(state.budget, trip.budget);
      assert.equal(state.members.length, 4);
      for (const row of state.members) {
        assert.ok(members.has(row.member));
        assert.equal(row.cap, members.get(row.member));
      }
    }
  } finally {
    await app.close();
  }
});
