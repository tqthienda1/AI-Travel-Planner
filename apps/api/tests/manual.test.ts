import { afterEach, expect, it, vi } from "vitest";
import { buildApp } from "../src/app.js";
import type { Stop } from "../src/planner/catalog.js";
import * as provider from "../src/planner/provider.js";

const trip = {
  date: "2035-12-15",
  start: "08:00",
  end: "18:00",
  origin: "p001",
  budget: 500000,
  interests: [],
};
const apps: ReturnType<typeof buildApp>[] = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()));
  vi.restoreAllMocks();
});

async function fixture() {
  const model = vi.fn(() => {
    throw new Error("manual planning must never invoke a model");
  });
  vi.spyOn(provider, "configureGroq").mockReturnValue(model);
  const app = buildApp();
  apps.push(app);
  async function join(invite?: string) {
    const session = await app.inject({
      method: "POST",
      url: "/planner/session",
      payload: { invite },
    });
    const cookie = String(session.headers["set-cookie"]).split(";")[0] ?? "";
    return {
      ...session.json<{ member: string; invite: string }>(),
      post: (action: string, payload: object = {}) =>
        app.inject({ method: "POST", url: `/planner/${action}`, headers: { cookie }, payload }),
    };
  }
  return { owner: await join(), join, model };
}

it("keeps a manual group draft private, preserves order and items, and shares exactly once", async () => {
  const { owner, join, model } = await fixture();
  const guest = await join(owner.invite);
  expect((await guest.post("manual", trip)).statusCode).toBe(403);
  const opened = await owner.post("manual", trip);
  expect(opened.statusCode).toBe(200);
  const { draft, choices } = opened.json();
  expect(choices.length).toBeGreaterThan(12);
  const run = opened.headers["x-planner-run-id"];
  expect(run).toBeTruthy();
  expect((await owner.post("save", { draft, stops: [] })).statusCode).toBe(409);
  const selection = { draft, places: ["p001", "p004"] };
  expect((await guest.post("confirm", selection)).statusCode).toBe(403);
  for (const places of [[], ["p999"], ["p001", "p001"], Array(13).fill("p001")]) {
    expect((await owner.post("confirm", { draft, places })).statusCode).toBeGreaterThanOrEqual(400);
  }
  const confirmed = await owner.post("confirm", selection);
  expect(confirmed.json()).toMatchObject({ confirmed: true, report: { errors: [] }, tools: [] });
  const stops = confirmed.json<{ stops: Stop[] }>().stops;
  expect(stops.map((s) => s.id)).toEqual(selection.places);
  const edited = stops
    .reverse()
    .map((s) => (s.id === "p001" ? { ...s, items: ["p001-m2", "p001-m1"] } : s));
  const reordered = await owner.post("review", { draft, stops: edited, reorder: true });
  expect(reordered.statusCode).toBe(200);
  const valid = reordered.json<{ stops: Stop[] }>();
  expect(valid.stops.map((s) => [s.id, s.items])).toEqual(edited.map((s) => [s.id, s.items]));
  const body = { draft, stops: valid.stops };
  expect((await guest.post("save", body)).statusCode).toBe(403);
  expect((await guest.post("state")).json().saved).toHaveLength(0);
  const saved = await owner.post("save", body);
  expect(saved.statusCode).toBe(200);
  expect(saved.json().perPerson).toHaveLength(2);
  expect((await owner.post("save", body)).json()).toEqual(saved.json());
  expect((await guest.post("state")).json().saved).toHaveLength(1);
  for (const reply of [confirmed, reordered, saved])
    expect(reply.headers["x-planner-run-id"]).toBe(run);
  expect(model).not.toHaveBeenCalled();
});

it("rechecks manual selections, items, timing, and the latest cap at Save", async () => {
  const { owner } = await fixture();
  const opened = await owner.post("manual", trip);
  expect(opened.statusCode).toBe(200);
  const { draft } = opened.json();
  const confirmed = await owner.post("confirm", { draft, places: ["p001"] });
  expect(confirmed.json().report).toMatchObject({ total: 60000, perPerson: [60000] });
  const stop = confirmed.json().stops[0];
  for (const [patch, error] of [
    [{ items: ["p004-m1"] }, "ITEM"],
    [{ start: "02:00" }, "HOURS"],
    [{ id: "p004", items: ["p004-m1"] }, "SELECTION"],
  ] as const) {
    const rejected = await owner.post("save", { draft, stops: [{ ...stop, ...patch }] });
    expect(rejected.statusCode).toBe(422);
    expect(rejected.json().errors).toContain(error);
  }
  await owner.post("cap", { member: owner.member, cap: 1000 });
  expect((await owner.post("save", { draft, stops: [stop] })).json().errors).toContain("CAP");
  expect((await owner.post("state")).json().saved).toHaveLength(0);
});

it("distinguishes malformed selections, unreachable visits and impossible orders", async () => {
  const { owner } = await fixture();
  const empty = await owner.post("manual", { ...trip, end: "08:14" });
  expect(empty.statusCode).toBe(422);
  expect(empty.json().errors).toEqual(["UNAVAILABLE"]);
  const { draft, choices } = (await owner.post("manual", { ...trip, end: "08:35" })).json();
  const ids = choices.map((p: { id: string }) => p.id);
  expect(ids).toEqual(expect.arrayContaining(["p001", "p004"]));
  expect(ids).not.toContain("p012");
  expect(ids).not.toContain("p023"); // Open, but the first leg leaves less than 15 minutes.
  expect((await owner.post("confirm", { draft, places: [] })).statusCode).toBe(400);
  const impossible = await owner.post("confirm", { draft, places: ["p001", "p004"] });
  expect(impossible.statusCode).toBe(422);
  expect(impossible.json().errors).toEqual(["MANUAL_ORDER"]);
  const shorter = await owner.post("confirm", { draft, places: ["p004"] });
  expect(shorter.json()).toMatchObject({
    shortened: true,
    stops: [{ start: "08:06", end: "08:21" }],
  });
});

it("allows fixing a default ticket over both limits before sharing", async () => {
  const { owner } = await fixture();
  const { draft } = (await owner.post("manual", { ...trip, cap: 40000, budget: 45000 })).json();
  const initial = (await owner.post("confirm", { draft, places: ["p001"] })).json();
  expect(initial.report.errors).toEqual(expect.arrayContaining(["CAP", "TOTAL"]));
  expect((await owner.post("save", { draft, stops: initial.stops })).statusCode).toBe(422);
  const body = { draft, stops: [{ ...initial.stops[0], items: ["p001-m2"] }] };
  expect((await owner.post("review", body)).json()).toMatchObject({ errors: [], total: 30000 });
  expect((await owner.post("save", body)).statusCode).toBe(200);
});

it.each(["RAIN", "FORECAST"])(
  "refreshes manual options after a %s refusal on the same draft",
  async (code) => {
    const { owner, join } = await fixture();
    const guest = await join(owner.invite);
    const rain =
      code === "RAIN"
        ? Object.fromEntries(Array.from({ length: 24 }, (_, hour) => [hour, 90]))
        : {};
    vi.spyOn(provider, "liveWeather").mockResolvedValueOnce(null).mockResolvedValue(rain);
    const opened = await owner.post("manual", trip);
    const { draft } = opened.json();
    const selection = { draft, places: ["p009"] };
    const { stops } = (await owner.post("confirm", selection)).json();
    expect((await owner.post("save", { draft, stops })).json().errors).toContain(code);
    expect((await owner.post("confirm", selection)).json().errors).toContain(code);
    expect((await guest.post("manual-options", { draft })).statusCode).toBe(403);
    const refreshed = await owner.post("manual-options", { draft });
    expect(refreshed.headers["x-planner-run-id"]).toBe(opened.headers["x-planner-run-id"]);
    expect(refreshed.json().missingWeather).toBe(code === "FORECAST");
    expect(refreshed.json().choices.map((p: { id: string }) => p.id)).not.toContain("p009");
    expect((await owner.post("confirm", selection)).json().errors).toContain(code);
    const indoor = (await owner.post("confirm", { draft, places: ["p001"] })).json();
    expect((await owner.post("save", { draft, stops: indoor.stops })).statusCode).toBe(200);
  },
);

it("replaces outdated hours while retaining a later dry window on the same run", async () => {
  const { owner } = await fixture();
  const forecast = Object.fromEntries(Array.from({ length: 24 }, (_, h) => [h, h < 12 ? 90 : 0]));
  vi.spyOn(provider, "liveWeather").mockResolvedValueOnce(null).mockResolvedValue(forecast);
  const { draft } = (await owner.post("manual", trip)).json();
  const selection = { draft, places: ["p009"] };
  const first = (await owner.post("confirm", selection)).json();
  expect((await owner.post("save", { draft, stops: first.stops })).json().errors).toContain("RAIN");
  const refreshed = (await owner.post("manual-options", { draft })).json();
  expect(refreshed.choices.find((p: { id: string }) => p.id === "p009").hours).toBe("13:30–17:00");
  const { stops } = (await owner.post("confirm", selection)).json();
  expect(stops[0].start).toBe("13:30");
  expect((await owner.post("save", { draft, stops })).statusCode).toBe(200);
});

it("rejects an outdoor manual stop when rain changes after confirmation", async () => {
  const { owner } = await fixture();
  vi.spyOn(provider, "liveWeather")
    .mockResolvedValueOnce(null)
    .mockResolvedValue(Object.fromEntries(Array.from({ length: 24 }, (_, h) => [h, 90])));
  const opened = await owner.post("manual", trip);
  expect(opened.statusCode).toBe(200);
  const { draft } = opened.json();
  const { stops } = (await owner.post("confirm", { draft, places: ["p009"] })).json();
  expect((await owner.post("save", { draft, stops })).json().errors).toContain("RAIN");
  expect((await owner.post("state")).json().saved).toHaveLength(0);
});
