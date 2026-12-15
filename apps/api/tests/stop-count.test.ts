import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { buildSchedule, propose, Run } from "../src/planner/agent.js";
import { minutes, travel, validatePlan } from "../src/planner/catalog.js";

const input = {
  date: "2035-12-15",
  origin: "p004",
  start: "09:00",
  end: "21:00",
  budget: 800000,
  interests: ["history"],
};

async function fixture() {
  const app = buildApp();
  const session = await app.inject({ method: "POST", url: "/planner/session", payload: {} });
  const cookie = String(session.headers["set-cookie"]).split(";")[0] ?? "";
  const post = (action: string, payload: object) =>
    app.inject({ method: "POST", url: `/planner/${action}`, headers: { cookie }, payload });
  return { app, post };
}

describe("trip stop preference", () => {
  it.each(["auto", 6] as const)(
    "avoids padding the six-stop December itinerary (%s)",
    async (stopCount) => {
      const trip = { ...input, date: "2026-12-19", caps: [input.budget], stopCount };
      const run = new Run();
      await propose(run, trip, [[]], null);
      const choices = ["p034", "p066", "p101", "p013", "p103", "p084"].map((id) => ({
        id,
        ratings: [8],
        reason: "OK",
        period: "morning" as const,
      }));
      const { stops, report } = buildSchedule(run, trip, choices, ["p034"], null);
      expect(stops).toHaveLength(6);
      expect(report.errors).toEqual([]);
      expect(report).toEqual(validatePlan(trip, stops, null));
      for (const [index, stop] of stops.entries()) {
        const elapsed = minutes(stop.start) - minutes(stops[index - 1]?.end ?? trip.start);
        const idle = elapsed - (report.legs[index] ?? 0);
        expect(idle).toBeGreaterThanOrEqual(0);
        expect(idle).toBeLessThanOrEqual(10);
      }
      expect(minutes(stops.at(-1)?.end ?? trip.end)).toBeLessThan(minutes(trip.end));
      expect(run.log.length).toBeLessThanOrEqual(12);
    },
  );

  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])(
    "honors a target of %i through confirmation and save",
    async (stopCount) => {
      const { app, post } = await fixture();
      try {
        const proposal = await post("propose", { ...input, stopCount });
        expect(proposal.statusCode).toBe(200);
        const { draft, choices } = proposal.json();
        const pins = [choices[0].id];
        const remove = [choices[1].id];
        const built = (await post("confirm", { draft, pins, remove })).json();
        expect(built.confirmed).toBe(true);
        expect(built.stops).toHaveLength(stopCount);
        const ids = built.stops.map((s: { id: string }) => s.id);
        expect(ids).toContain(pins[0]);
        expect(ids).not.toContain(remove[0]);
        expect(built.tools.length).toBeLessThanOrEqual(12);
        expect((await post("state", {})).json().saved).toEqual([]);
        const details = { draft, stops: built.stops };
        expect((await post("review", details)).json().errors).toEqual([]);
        const saved = await post("save", details);
        expect(saved.statusCode).toBe(200);
        const shared = (await post("state", {})).json().saved[0];
        expect(shared.stops).toHaveLength(stopCount);
        expect(shared.legs).toEqual([null, ...built.report.legs.slice(1)]);
        expect(shared).toEqual(saved.json());
        expect((await post("save", details)).json()).toEqual(shared);
      } finally {
        await app.close();
      }
    },
  );

  it("confirms and saves 12 distinct stops within one tool budget", async () => {
    const { app, post } = await fixture();
    try {
      const proposal = await post("propose", { ...input, stopCount: 12 });
      expect(proposal.statusCode).toBe(200);
      const { draft, choices } = proposal.json();
      expect(choices).toHaveLength(12);
      const built = (await post("confirm", { draft, pins: [choices[0].id], remove: [] })).json();
      expect(built.warning).toBe("");
      expect(built.confirmed).toBe(true);
      expect(built.stops).toHaveLength(12);
      expect(new Set(built.stops.map((s: { id: string }) => s.id)).size).toBe(12);
      expect(built.tools.length).toBeLessThanOrEqual(12);
      expect(built.tools.slice(-2)).toEqual(["compute_cost", "validate_plan"]);
      const details = { draft, stops: built.stops };
      expect((await post("review", details)).json().errors).toEqual([]);
      expect((await post("state", {})).json().saved).toEqual([]);
      const saved = await post("save", details);
      expect(saved.statusCode).toBe(200);
      expect(saved.json().stops).toEqual(built.stops);
      expect(saved.json().legs).toEqual([null, ...built.report.legs.slice(1)]);
    } finally {
      await app.close();
    }
  });

  it("keeps all directed travel times and logs every call on a long route", async () => {
    const trip = {
      ...input,
      origin: "p001",
      start: "06:00",
      end: "23:45",
      stopCount: 12,
      caps: [input.budget],
    };
    const run = new Run();
    const choices = await propose(run, trip, [[]], null);
    const { stops, report } = buildSchedule(run, trip, choices, [], null);
    expect(stops).toHaveLength(12);
    expect(report.errors).toEqual([]);
    expect(report.legs).toEqual(stops.map((s, i) => travel(stops[i - 1]?.id ?? trip.origin, s.id)));
    expect(report).toEqual(validatePlan(trip, stops, null));
    expect(run.log.length).toBeLessThanOrEqual(12);
    expect(run.toolsLeft).toBe(12 - run.log.length);
    expect(run.log.map((c) => c.seq)).toEqual(run.log.map((_, i) => i + 1));
    expect(new Set(run.log.map((c) => c.tool)).size).toBe(7);
    for (const entry of run.log.filter((c) => c.tool === "get_travel_time")) {
      expect(
        stops.map((s, i) => ({ from: stops[i - 1]?.id ?? trip.origin, to: s.id })),
      ).toContainEqual(entry.args);
    }
    expect(run.log.at(-1)?.args).toMatchObject({ stops: stops.map((s) => ({ place: s.id })) });
  });

  it("offers all 12 options for a short window without forcing unrealistic visits", async () => {
    const trip = { ...input, end: "14:00", stopCount: 12, caps: [input.budget] };
    const run = new Run();
    const choices = await propose(run, trip, [[]], null);
    expect(choices).toHaveLength(12);
    const { stops, report } = buildSchedule(run, trip, choices, [], null);
    expect(stops.length).toBeGreaterThan(0);
    expect(stops.length).toBeLessThan(12);
    expect(report.errors).toEqual([]);
    expect(run.log.length).toBeLessThanOrEqual(12);
  });

  it("reserves cost and validation even if every stop has a food menu", async () => {
    const trip = {
      ...input,
      date: "2026-12-19",
      start: "08:00",
      end: "22:00",
      budget: 2_000_000,
      caps: [2_000_000],
      stopCount: 12,
    };
    const run = new Run();
    await propose(run, trip, [["food"]], null);
    const choices = [
      "p091",
      "p094",
      "p095",
      "p096",
      "p097",
      "p101",
      "p102",
      "p103",
      "p104",
      "p105",
      "p106",
      "p109",
    ].map((id) => ({
      id,
      period: "morning" as const,
      ratings: [7],
      reason: "OK",
    }));
    const { stops, report } = buildSchedule(run, trip, choices, [], null);
    expect(stops).toHaveLength(12);
    expect(report.errors).toEqual([]);
    expect(report).toEqual(validatePlan(trip, stops, null));
    expect(run.warning).toBe("");
    expect(run.log).toHaveLength(12);
    expect(run.log.slice(-2).map((call) => call.tool)).toEqual(["compute_cost", "validate_plan"]);
    expect(run.log.filter((call) => call.tool === "get_menu")).toHaveLength(6);
    const longest = Math.max(...report.legs.slice(1));
    const index = report.legs.indexOf(longest, 1);
    expect(run.log.find((call) => call.tool === "get_travel_time")?.args).toEqual({
      from: stops[index - 1]?.id,
      to: stops[index]?.id,
    });
  });

  it("repairs an incomplete ranking before scheduling a 12-stop request", async () => {
    const trip = { ...input, stopCount: 12, caps: [input.budget] };
    const run = new Run();
    const choices = await propose(run, trip, [input.interests], null, async ({ places }) => ({
      scores: places
        .slice(0, run.repairs ? 12 : 8)
        .map(({ id, period }) => ({ id, period, ratings: [8], reason: "OK" })),
    }));
    expect(choices).toHaveLength(12);
    expect(run.repairs).toBe(1);
    expect(run.prompts).toHaveLength(2);
    const result = buildSchedule(run, trip, choices, [], null);
    expect(result.stops).toHaveLength(12);
    expect(result.report.errors).toEqual([]);
    expect(run.log.length).toBeLessThanOrEqual(12);
  });

  it("fits four stops in a shorter window and does not expose preferences to the model", async () => {
    const trip = { ...input, end: "15:30", stopCount: 4, caps: [input.budget] };
    const run = new Run();
    const choices = await propose(run, trip, [["history"]], null, async ({ places }) => ({
      scores: places
        .slice(0, 10)
        .map(({ id, period }) => ({ id, period, ratings: [8], reason: "OK" })),
    }));
    expect(Object.keys(run.prompts[0] ?? {}).sort()).toEqual(["interests", "places"]);
    const result = buildSchedule(run, trip, choices, [], null);
    expect(result.stops).toHaveLength(4);
    expect(result.report.errors).toEqual([]);
    expect(run.log.length).toBeLessThanOrEqual(12);
  });

  it("keeps a necessary wait for a dry hour even with an explicit count", async () => {
    const trip = {
      ...input,
      date: "2026-12-19",
      origin: "p009",
      start: "08:30",
      end: "10:00",
      stopCount: 1,
      caps: [input.budget],
    };
    const run = new Run();
    const rain = { 8: 85, 9: 10 };
    await propose(run, trip, [[]], rain);
    const result = buildSchedule(
      run,
      trip,
      [{ id: "p009", period: "morning", reason: "OK", ratings: [8] }],
      ["p009"],
      rain,
    );
    expect(result.stops).toMatchObject([{ id: "p009", start: "09:00", end: "10:00" }]);
    expect(result.report.errors).toEqual([]);
  });

  it("uses fewer stops when the available choices exceed the lowest cap", async () => {
    const trip = { ...input, stopCount: 3, caps: [60_000, 100_000] };
    const run = new Run();
    await propose(run, trip, [[], []], null);
    const choices = ["p004", "p013", "p034"].map((id) => ({
      id,
      period: "morning" as const,
      reason: "OK",
      ratings: [8, 8],
    }));
    const result = buildSchedule(run, trip, choices, ["p004"], null);
    expect(result.stops.map((s) => s.id).sort()).toEqual(["p004", "p034"]);
    expect(result.report.perPerson).toEqual([60_000, 60_000]);
    expect(result.report.errors).toEqual([]);
  });

  it("returns a shorter valid schedule if the requested visits cannot fit", async () => {
    const { app, post } = await fixture();
    try {
      const proposal = await post("propose", { ...input, end: "10:00", stopCount: 7 });
      expect(proposal.statusCode).toBe(200);
      const { draft } = proposal.json();
      const built = (await post("confirm", { draft, pins: [], remove: [] })).json();
      expect(built.confirmed).toBe(true);
      expect(built.stops.length).toBeGreaterThan(0);
      expect(built.stops.length).toBeLessThan(7);
      expect(built.stops.at(-1).end <= "10:00").toBe(true);
    } finally {
      await app.close();
    }
  });

  it.each([4, 6, 12, "auto"] as const)(
    "allows all requested stops to be pinned (%s)",
    async (stopCount) => {
      const { app, post } = await fixture();
      try {
        const proposal = await post("propose", {
          ...input,
          origin: "p001",
          start: "06:00",
          end: "23:45",
          budget: 2_000_000,
          interests: [],
          stopCount,
        });
        const { draft, choices } = proposal.json();
        const ids = choices.map((choice: { id: string }) => choice.id);
        const count = stopCount === "auto" ? ids.length : stopCount;
        const pins = ids.slice(0, count);
        expect(pins).toHaveLength(count);
        if (count < ids.length) {
          expect(
            (await post("confirm", { draft, pins: ids.slice(0, count + 1), remove: [] }))
              .statusCode,
          ).toBe(400);
        }
        const response = await post("confirm", { draft, pins, remove: [] });
        expect(response.statusCode).toBe(200);
        const built = response.json();
        expect(built.confirmed).toBe(true);
        expect(built.stops.map((stop: { id: string }) => stop.id)).toEqual(
          expect.arrayContaining(pins),
        );
        expect(built.tools.length).toBeLessThanOrEqual(12);
        const missing = { draft, stops: built.stops.slice(1) };
        expect((await post("review", missing)).json().errors).toContain("PIN");
        expect((await post("save", missing)).statusCode).toBe(422);
        expect((await post("state", {})).json().saved).toEqual([]);
        expect((await post("save", { draft, stops: built.stops })).statusCode).toBe(200);
      } finally {
        await app.close();
      }
    },
  );

  it("tries the pinned route without optional breaks in automatic mode", async () => {
    const { app, post } = await fixture();
    try {
      const { draft, choices } = (
        await post("propose", {
          ...input,
          origin: "p001",
          start: "06:00",
          end: "16:30",
          budget: 2_000_000,
          interests: [],
          stopCount: "auto",
        })
      ).json();
      const pins = choices.map((choice: { id: string }) => choice.id);
      expect(pins).toHaveLength(12);
      const built = (await post("confirm", { draft, pins, remove: [] })).json();
      expect(built.confirmed).toBe(true);
      expect(built.stops).toHaveLength(pins.length);
      expect(built.stops.at(-1).end <= "16:30").toBe(true);
      expect(built.tools.length).toBeLessThanOrEqual(12);
    } finally {
      await app.close();
    }
  });

  it("keeps a request private if the time window cannot fit all pins", async () => {
    const { app, post } = await fixture();
    try {
      const { draft, choices } = (
        await post("propose", { ...input, stopCount: 6, end: "10:00" })
      ).json();
      const pins = choices.slice(0, 6).map((c: { id: string }) => c.id);
      const response = await post("confirm", { draft, pins, remove: [] });
      expect(response.statusCode).toBe(200);
      const built = response.json();
      expect(built.confirmed).toBe(false);
      expect(built.report.errors).toContain("PIN");
      expect(built.tools.length).toBeLessThanOrEqual(12);
      expect((await post("save", { draft, stops: built.stops })).statusCode).toBe(409);
      expect((await post("state", {})).json().saved).toEqual([]);
    } finally {
      await app.close();
    }
  });

  it("rejects invalid preferences and more pins than requested", async () => {
    const { app, post } = await fixture();
    try {
      for (const stopCount of [0, -1, 13, 1.5, "2", null]) {
        expect((await post("propose", { ...input, stopCount })).statusCode).toBe(400);
      }
      const { draft, choices } = (await post("propose", { ...input, stopCount: 1 })).json();
      expect(choices).toBeDefined();
      const pins = [choices[0].id, choices[1].id];
      expect((await post("confirm", { draft, pins, remove: [] })).statusCode).toBe(400);
    } finally {
      await app.close();
    }
  });
});
