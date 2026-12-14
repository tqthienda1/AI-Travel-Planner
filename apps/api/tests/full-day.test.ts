import { describe, expect, it, vi } from "vitest";
import { configuredModel } from "../src/planner/provider.js";
import { buildApp } from "../src/app.js";
import { Run, propose, buildSchedule, type Model } from "../src/planner/agent.js";
import { catalog, minutes, validatePlan } from "../src/planner/catalog.js";
import { dayOptions, dayRoute, search } from "../src/planner/day.js";

const trip = {
  origin: "p079",
  date: "2026-12-19",
  start: "09:00",
  end: "21:00",
  budget: 500000,
  caps: [500000],
};
const interests = [["history", "cafe"]];
const original = ["p004", "p016", "p034", "p143", "p129", "p138", "p132", "p140"];

describe("full-day planning", () => {
  it("prefers evening coverage over a seventh stop when the cap is tight", async () => {
    const day = { ...trip, budget: 120000, caps: [120000] };
    const run = new Run();
    await propose(run, day, interests, null);
    const choices = ["p121", "p033", "p082", "p088", "p063", "p029", "p001", "p004"].map((id) => ({
      id,
      period: id === "p121" ? ("evening" as const) : ("morning" as const),
      reason: "OK",
      ratings: [id === "p121" ? 10 : 5],
    }));
    const { stops, report } = buildSchedule(run, day, choices, [], null);
    expect(stops.at(-1)?.end).toBe(day.end);
    expect(stops.length).toBeGreaterThanOrEqual(5);
    expect(report.errors).toEqual([]);
    expect(report.total).toBeLessThanOrEqual(day.budget);
    expect(report).toEqual(validatePlan(day, stops, null));
    expect(run.log.length).toBeLessThanOrEqual(12);
  });

  it.each([
    ["p012", "11:45"],
    ["p047", "11:45"],
    ["p141", "11:50"],
  ] as const)("labels %s by the first reachable hour across noon", (id, start) => {
    const day = { ...trip, start, end: "20:45" };
    const pool = search(day.origin);
    expect(pool.get(id)?.distance).toBeGreaterThan(minutes("12:00") - minutes(start));
    const rows = [id, "p016", "p004", "p087", "p017", "p079"].map((key) => ({
      id: key,
      category: catalog.get(key)?.category ?? "",
      period: "afternoon",
    }));
    const options = dayOptions(day, rows, pool, null);
    expect(options.find((p) => p.id === id)?.period).toBe("afternoon");
  });

  it("scores a missing rating as zero without poisoning route comparisons", () => {
    const pool = search(trip.origin);
    const ranked = (ratings: number[]) =>
      original.map((id) => ({
        id,
        period: "morning" as const,
        reason: "OK",
        ratings,
      }));
    const expected = dayRoute(trip, ranked([0]), [], null, pool, 7);
    expect(expected).toBeDefined();
    expect(dayRoute(trip, ranked([]), [], null, pool, 7)).toEqual(expected);
  });

  it("asks Groq for every full-day option so it cannot truncate the dinner shortlist", async () => {
    const send = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({
        choices: [{ message: { content: JSON.stringify({ scores: [] }) } }],
      }),
    );
    vi.stubGlobal("fetch", send);
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("ATP_LIVE_MODEL", "1");
    vi.stubEnv("GROQ_API_KEY", "test-placeholder");
    vi.stubEnv("GROQ_MODEL", "fixture-model");
    try {
      const run = new Run();
      const model = configuredModel();
      expect(model).toBeDefined();
      await propose(run, trip, interests, null, model);
      const body = JSON.parse(String(send.mock.calls[0]?.[1]?.body));
      const scores = body.response_format.json_schema.schema.properties.scores;
      expect(scores.items.properties.id.enum).toHaveLength(12);
      expect(scores).toMatchObject({ minItems: 12, maxItems: 12 });
    } finally {
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
    }
  });

  it("covers the afternoon even when the ranking labels all eight Ben Thanh choices morning", async () => {
    const day = { ...trip, end: "18:00" };
    const run = new Run();
    await propose(run, day, interests, null);
    const choices = original.map((id) => ({
      id,
      period: "morning" as const,
      ratings: [8],
      reason: "OK",
    }));
    const { stops, report } = buildSchedule(run, day, choices, ["p004"], null);
    expect(stops[0]?.id).toBe("p004");
    expect(stops.length).toBeGreaterThanOrEqual(5);
    expect(stops.at(-1)?.end).toBe("18:00");
    expect(report.errors).toEqual([]);
    expect(report).toEqual(validatePlan(day, stops, null));
    expect(run.log.length).toBeLessThanOrEqual(12);
  });

  it("gives the ranker feasible periods and covers lunch, afternoon and dinner without repeats", async () => {
    const run = new Run();
    const model: Model = async ({ places }) => ({
      scores: places
        .slice(0, 12)
        .map(({ id, period }) => ({ id, period, ratings: [8], reason: "OK" })),
    });
    const choices = await propose(run, trip, interests, null, model);
    expect(new Set(run.prompts[0]?.places.map((p) => p.period))).toEqual(
      new Set(["morning", "afternoon", "evening"]),
    );
    const { stops, report } = buildSchedule(run, trip, choices, [], null);
    expect(stops.length).toBeGreaterThanOrEqual(6);
    expect(minutes(stops[0]?.start ?? "23:59")).toBeLessThanOrEqual(585);
    expect(stops.at(-1)?.end).toBe("21:00");
    const meals = stops.filter((s) =>
      ["restaurant", "street_food"].includes(catalog.get(s.id)?.category ?? ""),
    );
    expect(meals.some((s) => s.start >= "11:30" && s.start < "13:45")).toBe(true);
    expect(meals.some((s) => s.start >= "18:00" && s.start < "20:00")).toBe(true);
    expect(new Set(stops.map((s) => s.id)).size).toBe(stops.length);
    for (const [i, s] of stops.entries()) {
      const previous = stops[i - 1]?.end ?? trip.start;
      expect(minutes(s.start) - minutes(previous) - (report.legs[i] ?? 0)).toBeLessThanOrEqual(100);
    }
    expect(report.errors).toEqual([]);
    expect(run.warning).toBe("");
    expect(new Set(run.log.map((entry) => entry.tool)).size).toBe(7);
    expect(run.log.length).toBeLessThanOrEqual(12);
    expect(run.log.at(-1)?.tool).toBe("validate_plan");
  });

  it("keeps the full-day draft inside the confirmed selection, weather and group caps", async () => {
    const rain = Array(24).fill(85);
    const day = { ...trip, caps: [120000, 150000], budget: 240000 };
    const run = new Run();
    const choices = await propose(run, day, [["history"], ["cafe"]], rain);
    const allowed = choices.slice(1);
    const pin = allowed[0]?.id ?? "";
    const { stops, report } = buildSchedule(run, day, allowed, [pin], rain);
    expect(
      stops.every(
        (s) => allowed.some((c) => c.id === s.id) && catalog.get(s.id)?.indoor_outdoor === "indoor",
      ),
    ).toBe(true);
    expect(stops.some((s) => s.id === pin)).toBe(true);
    expect(stops.some((s) => s.start >= "17:00")).toBe(true);
    expect(report).toEqual(validatePlan(day, stops, rain));
    expect(report.errors).toEqual([]);
    expect(report.total).toBeLessThanOrEqual(240000);
    expect(run.log.length).toBeLessThanOrEqual(12);
  });

  it("returns a full-day draft through the web flow and keeps it private until Save", async () => {
    const app = buildApp();
    try {
      const session = await app.inject({ method: "POST", url: "/planner/session", payload: {} });
      const cookie = session.headers["set-cookie"]?.toString().split(";")[0] ?? "";
      const call = (action: string, payload: Record<string, unknown>) =>
        app.inject({ method: "POST", url: `/planner/${action}`, headers: { cookie }, payload });
      const { caps, ...input } = trip;
      const { draft, choices } = (
        await call("propose", {
          ...input,
          cap: caps[0],
          date: "2035-12-15",
          interests: interests[0],
        })
      ).json();
      const built = (
        await call("confirm", { draft, pins: [choices[0].id], remove: [choices[1].id] })
      ).json();
      expect(built.confirmed).toBe(true);
      expect(built.stops.length).toBeGreaterThanOrEqual(5);
      expect(built.stops.at(-1).end >= "20:00").toBe(true);
      expect(built.tools.length).toBeLessThanOrEqual(12);
      expect((await call("review", { draft, stops: built.stops })).json().errors).toEqual([]);
      expect((await call("state", {})).json().saved).toEqual([]);
    } finally {
      await app.close();
    }
  });
});
