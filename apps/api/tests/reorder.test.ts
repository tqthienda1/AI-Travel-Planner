import { expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { minutes, travel, type Stop } from "../src/planner/catalog.js";
import { retimeStops } from "../src/planner/day.js";

const input = {
  date: "2035-12-15",
  origin: "p001",
  start: "08:00",
  end: "22:00",
  interests: [],
  budget: 1_000_000,
  stopCount: 3,
};

async function fixture() {
  const app = buildApp();
  const session = await app.inject({ method: "POST", url: "/planner/session", payload: {} });
  const cookie = String(session.headers["set-cookie"]).split(";")[0] ?? "";
  const post = (action: string, payload: object) =>
    app.inject({ method: "POST", url: `/planner/${action}`, headers: { cookie }, payload });
  const { draft, choices } = (await post("propose", input)).json();
  const confirm = async () => {
    const result = (
      await post("confirm", { draft, pins: [choices[0].id], remove: [choices.at(-1).id] })
    ).json();
    expect(result.confirmed).toBe(true);
    expect(result.stops).toHaveLength(3);
    return result.stops as Stop[];
  };
  return { app, post, draft, confirm, choices };
}

it("reschedules a permutation without losing visit lengths, meals, pins or privacy", async () => {
  const { app, post, draft, confirm, choices } = await fixture();
  try {
    const original = await confirm();
    const moved = original
      .slice()
      .reverse()
      .map((stop) => ({
        ...stop,
        start: "09:00",
        end: "09:45",
        items: [choices.find((choice: { id: string }) => choice.id === stop.id).menu.at(-1).id],
      }));
    const response = await post("review", { draft, stops: moved, reorder: true });
    expect(response.statusCode).toBe(200);
    const { stops, report } = response.json();
    expect(report.errors).toEqual([]);
    let previous = input.origin;
    let end = minutes(input.start);
    for (const [i, stop] of moved.entries()) {
      expect(stops[i]).toMatchObject({ id: stop.id, items: stop.items });
      expect(report.legs[i]).toBe(travel(previous, stop.id));
      const start = minutes(stops[i].start);
      expect(start).toBeGreaterThanOrEqual(end + report.legs[i]);
      end = minutes(stops[i].end);
      expect(end - start).toBe(45);
      previous = stop.id;
    }
    expect(end).toBeLessThanOrEqual(minutes(input.end));
    expect((await post("state", {})).json().saved).toEqual([]);
    expect((await post("review", { draft, stops })).json()).toEqual(report);
    const saved = await post("save", { draft, stops });
    expect(saved.statusCode).toBe(200);
    expect((await post("review", { draft, stops: original, reorder: true })).statusCode).toBe(409);
    expect((await post("state", {})).json().saved[0].stops).toEqual(stops);
  } finally {
    await app.close();
  }
});

it("waits for a dry opening and never shortens the user's visit to fit", () => {
  const trip = {
    ...input,
    origin: "p009",
    date: "2026-12-19",
    start: "10:30",
    end: "16:00",
    caps: [input.budget],
  };
  const stops = [{ id: "p009", start: "09:00", end: "10:00", items: ["p009-m1"] }];
  const rain = { 10: 0, 13: 90, 14: 10, 15: 0 };
  expect(retimeStops(trip, stops, rain)).toEqual([{ ...stops[0], start: "14:00", end: "15:00" }]);
  expect(retimeStops({ ...trip, end: "14:59" }, stops, rain)).toBeUndefined();
});

it("rechecks edited menu items and costs during reorder", async () => {
  const { app, post, draft, confirm } = await fixture();
  try {
    const stops = (await confirm()).reverse();
    const first = stops[0];
    if (!first) throw Error("No first stop");
    const changed = [{ ...first, items: ["unknown"] }, ...stops.slice(1)];
    const response = await post("review", { draft, stops: changed, reorder: true });
    const result = response.json();
    expect(result.report.errors).toContain("ITEM");
    expect((await post("save", { draft, stops: result.stops })).statusCode).toBe(422);
    expect((await post("state", {})).json().saved).toEqual([]);
  } finally {
    await app.close();
  }
});

it("requires confirmation and rejects missing, repeated, replaced or unschedulable visits", async () => {
  const { app, post, draft, confirm, choices } = await fixture();
  try {
    const reorder = (stops: Stop[]) => post("review", { draft, stops, reorder: true });
    expect((await reorder([])).statusCode).toBe(409);
    const stops = await confirm();
    const first = stops[0];
    if (!first) throw Error("No first stop");
    for (const invalid of [
      stops.slice(1),
      [first, first, ...stops.slice(2)],
      [{ ...first, id: choices.at(-1).id }, ...stops.slice(1)],
    ]) {
      expect((await reorder(invalid)).json().errors).toContain("SELECTION");
    }
    const impossible = stops.map((stop) => ({ ...stop, start: "08:00", end: "21:00" }));
    expect((await reorder(impossible)).json().errors).toContain("ORDER");
    expect((await post("save", { draft, stops, reorder: true })).statusCode).toBe(422);
    expect((await post("state", {})).json().saved).toEqual([]);
    expect((await post("review", { draft, stops })).json().errors).toEqual([]);
  } finally {
    await app.close();
  }
});
