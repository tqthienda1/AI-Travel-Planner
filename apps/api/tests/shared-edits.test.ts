import { afterEach, it, expect, vi } from "vitest";
import { buildApp } from "../src/app.js";
import * as provider from "../src/planner/provider.js";
import type { Stop } from "../src/planner/catalog.js";

const apps: ReturnType<typeof buildApp>[] = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map((a) => a.close()));
  vi.restoreAllMocks();
});
const input = {
  origin: "p001",
  date: "2035-12-15",
  start: "08:00",
  end: "18:00",
  budget: 250000,
  interests: [],
};
async function fixture(place = "p001") {
  const app = buildApp();
  apps.push(app);
  const client =
    (cookie = "") =>
    (action: string, payload: object = {}) =>
      app.inject({ method: "POST", url: `/planner/${action}`, headers: { cookie }, payload });
  async function join(invite?: string) {
    const response = await client()("session", { invite });
    return {
      post: client(response.headers["set-cookie"]?.toString().split(";")[0]),
      ...response.json<{ member: string; invite: string }>(),
    };
  }
  const owner = await join();
  const guest = await join(owner.invite);
  const outsider = await join();
  const { draft } = (await owner.post("manual", input)).json<{ draft: string }>();
  const { stops } = (await owner.post("confirm", { draft, places: [place] })).json<{
    stops: Stop[];
  }>();
  expect((await guest.post("edit-open", { draft })).statusCode).toBe(403);
  const saved = await owner.post("save", { draft, stops });
  expect(saved.statusCode).toBe(200);
  expect(saved.body).not.toContain("origin");
  return { owner, guest, outsider, anonymous: client(), draft, stops, join };
}

it("lets two members review privately, rejects a stale write and allows deliberate retry on the latest version", async () => {
  const { owner, guest, draft, stops } = await fixture();
  const first = (await owner.post("edit-open", { draft })).json();
  const second = (await guest.post("edit-open", { draft })).json();
  expect(first.version).toBe(1);
  expect(second.version).toBe(1);
  expect(second).not.toHaveProperty("origin");
  const changes = {
    draft,
    version: first.version,
    stops: stops.map((s) => ({ ...s, items: ["p001-m2", "p001-m1"] })),
  };
  const other = {
    draft,
    version: second.version,
    stops: stops.map((s) => ({ ...s, start: "08:15" })),
  };
  expect((await owner.post("edit-review", changes)).json().report.total).toBe(90000);
  expect((await guest.post("state")).json().saved[0].stops).toEqual(stops);
  const winner = await owner.post("edit-save", changes);
  expect(winner.json()).toMatchObject({ version: 2, total: 90000 });
  for (const action of ["edit-review", "edit-save"]) {
    const stale = await guest.post(action, other);
    expect(stale.statusCode).toBe(409);
    expect(stale.json().errors).toEqual(["CONFLICT"]);
  }
  const latest = (await guest.post("edit-open", { draft })).json();
  expect(latest.stops).toEqual(changes.stops);
  const updated = await guest.post("edit-save", {
    draft,
    version: latest.version,
    stops: changes.stops.map((s) => ({ ...s, start: "08:15" })),
  });
  expect(updated.json()).toMatchObject({ version: 3, total: 90000 });
  expect((await owner.post("state")).json().saved).toEqual([updated.json()]);
  expect((await owner.post("save", { draft, stops })).json()).toEqual(updated.json());
});

it("accepts exactly one concurrent Save from the same version", async () => {
  const { owner, guest, draft, stops } = await fixture();
  const replies = await Promise.all(
    [owner, guest].map((c, i) =>
      c.post("edit-save", {
        draft,
        version: 1,
        stops: stops.map((s) => ({ ...s, start: i ? "08:20" : "08:10" })),
      }),
    ),
  );
  expect(replies.map((r) => r.statusCode).sort()).toEqual([200, 409]);
  expect((await owner.post("state")).json().saved).toEqual([
    replies.find((r) => r.statusCode === 200)?.json(),
  ]);
});

it("enforces membership, version, current caps and original constraints on direct saves", async () => {
  const { owner, guest, outsider, anonymous, draft, stops } = await fixture();
  const body = { draft, version: 1, stops };
  for (const action of ["edit-open", "edit-review", "edit-save"]) {
    const request = action === "edit-open" ? { draft } : body;
    expect((await anonymous(action, request)).statusCode).toBe(401);
    expect((await outsider.post(action, request)).statusCode).toBe(403);
  }
  expect((await guest.post("edit-save", { draft, stops })).statusCode).toBe(400);
  expect((await guest.post("edit-save", { ...body, budget: 999999 })).statusCode).toBe(400);
  for (const [patch, code] of [
    [{ start: "07:45" }, "HOURS"],
    [{ items: ["p004-m1", "p001-m1"] }, "ITEM"],
    [{ id: "p004" }, "SELECTION"],
  ] as const) {
    const result = await guest.post("edit-save", {
      ...body,
      stops: stops.map((s) => ({ ...s, ...patch })),
    });
    expect(result.statusCode).toBe(422);
    expect(result.json().errors).toContain(code);
  }
  expect((await guest.post("cap", { member: owner.member, cap: 1 })).statusCode).toBe(403);
  await guest.post("cap", { member: guest.member, cap: 40000 });
  expect((await owner.post("edit-save", body)).json().errors).toContain("CAP");
  expect((await guest.post("state")).json().saved[0].version).toBe(1);
});

it("requires a fresh preview when membership grows and keeps the original trip budget", async () => {
  const { owner, guest, draft, stops, join } = await fixture();
  await owner.post("manual", { ...input, budget: 900000 });
  const newcomer = await join(owner.invite);
  await join(owner.invite);
  await join(owner.invite);
  const stale = await guest.post("edit-save", { draft, version: 1, stops });
  expect(stale.statusCode).toBe(409);
  expect(stale.json().errors).toEqual(["CHANGED"]);
  const reopened = (await newcomer.post("edit-open", { draft })).json();
  expect(reopened.budget).toBe(input.budget);
  expect(reopened.stops[0].items).toHaveLength(5);
  expect(reopened.report.errors).toContain("TOTAL");
  const over = await newcomer.post("edit-save", { draft, version: 1, stops: reopened.stops });
  expect(over.statusCode).toBe(422);
  expect(over.json().errors).toContain("TOTAL");
  const fixed = await newcomer.post("edit-save", {
    draft,
    version: 1,
    stops: [{ ...reopened.stops[0], items: Array(5).fill("p001-m2") }],
  });
  expect(fixed.json()).toMatchObject({ version: 2, total: 150000 });
  expect((await owner.post("state")).json().budget).toBe(900000);
});

it("reorders only confirmed places and revalidates the directed travel gaps", async () => {
  const { owner, guest } = await fixture();
  const { draft } = (await owner.post("manual", input)).json();
  const { stops } = (await owner.post("confirm", { draft, places: ["p001", "p004"] })).json();
  const saved = (await owner.post("save", { draft, stops })).json();
  const changed = { draft, version: saved.version, stops: [stops[1], stops[0]] };
  expect((await guest.post("edit-save", changed)).json().errors).toContain("TRAVEL");
  const reordered = (await guest.post("edit-review", { ...changed, reorder: true })).json();
  expect(reordered.stops.map((s: Stop) => s.id)).toEqual(["p004", "p001"]);
  expect((await guest.post("edit-save", { ...changed, stops: reordered.stops })).statusCode).toBe(
    200,
  );
});

it("refreshes weather before saving edits", async () => {
  const { guest, draft, stops } = await fixture("p009");
  vi.spyOn(provider, "liveWeather").mockResolvedValue({});
  const result = await guest.post("edit-save", { draft, version: 1, stops });
  expect(result.statusCode).toBe(422);
  expect(result.json().errors).toContain("FORECAST");
});
