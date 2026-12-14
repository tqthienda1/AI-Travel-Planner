import { it, expect } from "vitest";
import { buildApp } from "../src/app.js";
it("guards group caps and both confirmations through direct requests", async () => {
  const app = buildApp();
  const call = (path: string, cookie = "", payload: Record<string, unknown> = {}) =>
    app.inject({ method: "POST", url: `/planner/${path}`, headers: { cookie }, payload });
  const owner = await call("session");
  const cookie = owner.headers["set-cookie"]?.toString().split(";")[0] ?? "";
  const { invite, member } = owner.json();
  const join = await call("session", "", { invite });
  const guest = join.headers["set-cookie"]?.toString().split(";")[0] ?? "";
  expect(guest).not.toEqual(cookie);
  expect((await call("cap", guest, { member, cap: 1 })).statusCode).toBe(403);
  expect((await call("cap", guest, { member: join.json().member, cap: 250000 })).statusCode).toBe(
    200,
  );
  const made = await call("propose", cookie, {
    origin: "p014",
    date: "2035-12-18",
    start: "08:00",
    end: "18:00",
    budget: 500000,
    interests: ["art"],
  });
  expect(made.statusCode).toBe(200);
  const { draft, choices } = made.json();
  const pins = [choices[0].id];
  const remove = [choices[1].id];
  expect((await call("save", cookie, { draft, stops: [] })).statusCode).toBe(409);
  expect((await call("confirm", guest, { draft, pins, remove })).statusCode).toBe(403);
  const built = await call("confirm", cookie, { draft, pins, remove });
  expect(built.statusCode).toBe(200);
  const { stops } = built.json();
  expect(stops[0].id).toBe(pins[0]);
  expect((await call("state", guest)).json().saved).toEqual([]);
  expect((await call("save", "", { draft, stops })).statusCode).toBe(401);
  expect((await call("save", guest, { draft, stops })).statusCode).toBe(403);
  const paid = choices.find((c: { menu: { price: number }[] }) => c.menu.some((m) => m.price > 0));
  expect(paid).toBeDefined();
  const item = paid.menu.find((m: { price: number }) => m.price > 0);
  await call("cap", guest, { member: join.json().member, cap: 1 });
  const blocked = await call("save", cookie, {
    draft,
    stops: [{ ...stops[0], id: paid.id, items: [item.id, item.id] }],
  });
  expect(blocked.statusCode).toBe(422);
  expect(blocked.json().errors).toContain("CAP");
  await call("cap", guest, { member: join.json().member, cap: 250000 });
  for (const [edit, rule] of [
    [{ id: "p000" }, "PLACE"],
    [{ start: "01:00" }, "HOURS"],
    [{ items: ["fake", "fake"] }, "ITEM"],
    [{ id: remove[0] }, "REMOVED"],
  ] as const) {
    const invalid = await call("save", cookie, { draft, stops: [{ ...stops[0], ...edit }] });
    expect(invalid.statusCode).toBe(422);
    expect(invalid.json().errors).toContain(rule);
  }
  expect((await call("state", guest)).json().saved).toEqual([]);
  for (let i = 0; i < 2; i++)
    expect((await call("save", cookie, { draft, stops })).statusCode).toBe(200);
  expect((await call("state", guest)).json().saved).toHaveLength(1);
  await app.close();
});
