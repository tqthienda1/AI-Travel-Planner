import { afterEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app.js";
import { buildSchedule, propose, Run } from "../src/planner/agent.js";
import { catalog, validatePlan } from "../src/planner/catalog.js";
import { liveWeather } from "../src/planner/provider.js";

const trip = {
  origin: "p141",
  date: "2027-02-06",
  start: "08:00",
  end: "11:00",
  budget: 500000,
  caps: [500000],
};
const cafe = { id: "p141", start: "09:00", end: "09:45", items: ["p141-m1"] };
const holiday = "Mùng 1 Tết";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("PA3 holiday hours", () => {
  it("sends only the place's holiday status to the ranking model", async () => {
    const run = new Run();
    const day = { ...trip, origin: "p004", holiday: "Private calendar label" };
    await propose(run, day, [[]], null, async ({ places }) => ({
      scores: places.slice(0, 8).map(({ id }) => ({
        id,
        ratings: [5],
        reason: "OK",
        period: "morning",
      })),
    }));
    expect(run.log.filter((entry) => entry.tool === "get_weather")).toHaveLength(1);
    const prompt = run.prompts[0];
    expect(prompt?.places).toContainEqual(
      expect.objectContaining({ id: "p004", holidayHours: "listed" }),
    );
    expect(prompt?.places).toContainEqual(
      expect.objectContaining({ holidayHours: "weekday_fallback" }),
    );
    expect(JSON.stringify(prompt)).not.toContain(day.holiday);
  });

  it("honours the Ba Lu closure in suggestions, scheduling and manual edits", async () => {
    const ordinary = { ...trip, date: "2027-02-13", holiday: null };
    const tet = { ...trip, holiday };
    const choices = await propose(new Run(), ordinary, [["cafe"]], null);
    expect(choices.map((c) => c.id)).toContain(cafe.id);
    const onHoliday = await propose(new Run(), tet, [["cafe"]], null);
    expect(onHoliday.map((c) => c.id)).not.toContain(cafe.id);
    const result = buildSchedule(new Run(), tet, choices, [cafe.id], null);
    expect(result.report.errors).toContain("PIN");
    expect(validatePlan(ordinary, [cafe], null).errors).toEqual([]);
    expect(validatePlan(tet, [cafe], null).errors).toEqual(["HOURS"]);
  });

  it("preserves regular hours, breaks and the scorer's closing time on other holidays", () => {
    const day = { ...trip, date: "2026-12-14", end: "19:00", holiday: "Test holiday" };
    expect(validatePlan(day, [cafe], null).errors).toEqual([]);
    const lunch = { id: "p005", start: "11:00", end: "14:00", items: ["p005-m1"] };
    const late = { id: "p011", start: "17:00", end: "18:00", items: ["p011-m1"] };
    for (const stop of [lunch, late])
      expect(validatePlan(day, [stop], null).errors).toContain("HOURS");
  });

  it("recognises decomposed Vietnamese on dates supplied by the class calendar", () => {
    const day = { ...trip, date: "2026-12-14", holiday: holiday.normalize("NFD") };
    expect(validatePlan(day, [cafe], null).errors).toContain("HOURS");
  });

  it("marks Propaganda's published year-round opening in holiday prompts", async () => {
    const run = new Run();
    await propose(run, { ...trip, origin: "p121", holiday }, [[]], null, async ({ places }) => ({
      scores: places
        .slice(0, 8)
        .map(({ id }) => ({ id, ratings: [5], reason: "OK", period: "morning" })),
    }));
    expect(run.prompts[0]?.places).toContainEqual(
      expect.objectContaining({ id: "p121", holidayHours: "listed" }),
    );
  });

  it("uses the server calendar beyond the rain horizon and rejects client overrides", async () => {
    vi.setSystemTime(new Date("2026-12-14T00:00:00Z"));
    const app = buildApp();
    try {
      const session = await app.inject({ method: "POST", url: "/planner/session", payload: {} });
      const cookie = session.headers["set-cookie"]?.toString().split(";")[0] ?? "";
      const send = (extra: Record<string, unknown>) =>
        app.inject({
          method: "POST",
          url: "/planner/propose",
          headers: { cookie },
          payload: {
            date: trip.date,
            origin: trip.origin,
            start: trip.start,
            end: trip.end,
            budget: trip.budget,
            interests: ["cafe"],
            ...extra,
          },
        });
      expect((await send({ holiday: null })).statusCode).toBe(400);
      const response = await send({});
      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({ holiday, missingWeather: false });
      expect(response.json().choices).not.toContainEqual(expect.objectContaining({ id: cafe.id }));
    } finally {
      await app.close();
    }
  });
});

describe("PA3 live weather", () => {
  it("rechecks rain on Save and keeps the invalid draft private", async () => {
    vi.setSystemTime(new Date("2026-12-14T01:00:00Z"));
    const app = buildApp();
    try {
      await app.ready();
      vi.stubEnv("NODE_ENV", "development");
      const fetch = vi.fn();
      for (const rain of [60, 61])
        fetch.mockResolvedValueOnce(
          Response.json({ hourly: { precipitation_probability: Array(24).fill(rain) } }),
        );
      vi.stubGlobal("fetch", fetch);
      const session = await app.inject({ method: "POST", url: "/planner/session", payload: {} });
      const cookie = session.headers["set-cookie"]?.toString().split(";")[0] ?? "";
      const call = (action: string, payload: Record<string, unknown>) =>
        app.inject({ method: "POST", url: `/planner/${action}`, headers: { cookie }, payload });
      const proposal = await call("propose", {
        date: "2026-12-14",
        start: "08:00",
        end: "12:00",
        origin: "p009",
        budget: trip.budget,
        interests: ["history"],
      });
      const { draft } = proposal.json();
      const confirmed = await call("confirm", { draft, pins: ["p009"], remove: [] });
      expect(confirmed.json()).toMatchObject({ confirmed: true, report: { errors: [] } });
      const saved = await call("save", { draft, stops: confirmed.json().stops });
      expect(saved.statusCode).toBe(422);
      expect(saved.json().errors).toContain("RAIN");
      const details = { draft, stops: confirmed.json().stops };
      const review = await call("review", details);
      expect(review.statusCode).toBe(200);
      expect(review.json().errors).toContain("RAIN");
      expect((await call("state", {})).json().saved).toEqual([]);
      expect(fetch).toHaveBeenCalledTimes(2);

      fetch.mockRejectedValueOnce(new Error("offline"));
      const unavailable = await call("save", details);
      expect(unavailable.statusCode).toBe(422);
      expect(unavailable.json().errors).toContain("FORECAST");
      const edited = { id: "p009", start: "09:30", end: "10:30", items: ["p009-m1"] };
      const rechecked = await call("review", { draft, stops: [edited] });
      expect(rechecked.json().errors).toEqual(["FORECAST"]);
      expect(fetch).toHaveBeenCalledTimes(3);
      expect((await call("state", {})).json().saved).toEqual([]);
    } finally {
      await app.close();
    }
  });

  it("waits for a dry hour within a session and never extends the trip to fit a visit", async () => {
    const day = { ...trip, date: "2026-12-14", origin: "p009", start: "08:30" };
    const rain = { 8: 61, 9: 60, 10: 61 };
    const run = new Run();
    const choices = await propose(run, day, [["history"]], rain);
    expect(choices.map((c) => c.id)).toContain("p009");
    const result = buildSchedule(run, day, choices, ["p009"], rain);
    expect(result.stops[0]).toMatchObject({ id: "p009", start: "09:00", end: "10:00" });
    expect(result.report.errors).toEqual([]);
    const short = { ...day, end: "09:20" };
    expect(buildSchedule(new Run(), short, choices, ["p009"], rain).report.errors).toContain("PIN");
  });

  it("retains other hours when one live probability is null", async () => {
    vi.setSystemTime(new Date("2026-12-14T01:00:00Z"));
    vi.stubEnv("NODE_ENV", "development");
    const hours = Array<number | null>(24).fill(60);
    hours[9] = null;
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json({
          hourly: { precipitation_probability: hours },
        }),
      ),
    );
    const day = { ...trip, date: "2026-12-14", origin: "p009" };
    const rain = await liveWeather(day.date);
    const stop = { id: "p009", start: "09:00", end: "10:00", items: ["p009-m1"] };
    expect(validatePlan(day, [stop], rain).errors).toEqual(["FORECAST"]);
    const dry = { ...stop, start: "10:00", end: "11:00" };
    expect(validatePlan(day, [dry], rain).errors).toEqual([]);
  });

  it("counts today in HCMC as day one and checks 60 vs 61 on day seven only", async () => {
    vi.setSystemTime(new Date("2026-12-13T17:00:00Z"));
    vi.stubEnv("NODE_ENV", "development");
    const forecast = (chance: number) =>
      Response.json({
        hourly: { precipitation_probability: Array(24).fill(chance) },
      });
    const fetch = vi.fn().mockResolvedValueOnce(forecast(60)).mockResolvedValueOnce(forecast(61));
    vi.stubGlobal("fetch", fetch);
    const day = { ...trip, origin: "p009", date: "2026-12-20" };
    const outdoor = { id: "p009", start: "09:00", end: "10:00", items: ["p009-m1"] };
    for (const allowed of [true, false]) {
      const rain = await liveWeather(day.date);
      const list = await propose(new Run(), day, [["history"]], rain);
      expect(list.some((p) => p.id === outdoor.id)).toBe(allowed);
      expect(validatePlan(day, [outdoor], rain).errors).toEqual(allowed ? [] : ["RAIN"]);
    }
    expect(await liveWeather("2026-12-21")).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("keeps indoor options and blocks outdoor edits if the forecast fails", async () => {
    vi.setSystemTime(new Date("2026-12-14T01:00:00Z"));
    vi.stubEnv("NODE_ENV", "development");
    const fetch = vi
      .fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(Response.json({ hourly: { precipitation_probability: [0] } }));
    vi.stubGlobal("fetch", fetch);
    const day = { ...trip, date: "2026-12-14" };
    for (let i = 0; i < 2; i++) {
      const rain = await liveWeather(day.date);
      const list = await propose(new Run(), day, [[]], rain);
      expect(list.length).toBeGreaterThan(0);
      expect(list.every((p) => catalog.get(p.id)?.indoor_outdoor === "indoor")).toBe(true);
      expect(validatePlan(day, [cafe], rain).errors).toEqual([]);
      const outside = { id: "p009", start: "09:30", end: "10:00", items: ["p009-m1"] };
      expect(validatePlan(day, [outside], rain).errors).toContain("FORECAST");
    }
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
