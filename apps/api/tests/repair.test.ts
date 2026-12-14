import { afterEach, expect, it, vi } from "vitest";
import { buildApp } from "../src/app.js";
import { buildSchedule, type Model, propose, Run } from "../src/planner/agent.js";
import { type Trip, validatePlan } from "../src/planner/catalog.js";
import * as provider from "../src/planner/provider.js";

const input = {
  date: "2026-12-14",
  start: "08:00",
  end: "09:30",
  origin: "p001",
  budget: 300000,
};
const trip: Trip = { ...input, caps: [input.budget] };
const pins = ["p001", "p004"];
const rank: Model = async ({ places }) => ({
  scores: places.slice(0, 8).map(({ id, period }) => ({ id, period, reason: "OK", ratings: [8] })),
});
const validations = (run: Run) => run.log.filter((entry) => entry.tool === "validate_plan");
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it("moves a morning-only pin before an afternoon pin on the first repair", async () => {
  const run = new Run();
  const day = { ...trip, origin: "p092", end: "18:00" };
  const selected = ["p092", "p089", "p004"];
  const choices = selected.map((id) => ({
    id,
    ratings: [8],
    reason: "OK",
    period: "morning" as const,
  }));
  await propose(run, day, [[]], null, rank);
  const { stops, report } = buildSchedule(run, day, choices, selected, null);
  expect(stops.map((stop) => stop.id)).toEqual(["p089", "p092", "p004"]);
  expect(report.errors).toEqual([]);
  expect(report).toEqual(validatePlan(day, stops, null));
  expect(run.warning).toBe("");
  expect(run.repairs).toBe(1);
  expect(validations(run)).toHaveLength(2);
  expect(run.log.length).toBeLessThanOrEqual(12);
});

it.each([1, 8])(
  "recovers an empty unpinned schedule after a cap cut with %i choices",
  async (count) => {
    const run = new Run();
    const day = { ...trip, origin: "p134", start: "09:00", end: "18:00" };
    const choices = await propose(run, day, [["cafe"]], null, rank);
    const selected = ["p134", "p007", "p011", "p013", "p048", "p049", "p050", "p052"].slice(
      0,
      count,
    );
    const options = selected.map((id) => ({
      id,
      ratings: [8],
      reason: "OK",
      period: "morning" as const,
    }));
    expect(choices.map((c) => c.id)).toContain("p134");
    const reduced = { ...day, caps: [70000] };
    const { stops, report } = buildSchedule(run, reduced, options, [], null);
    expect(validations(run)[0]?.args).toEqual({ stops: [] });
    expect(stops[0]).toMatchObject({ id: "p134", items: ["p134-m4"] });
    expect(report).toMatchObject({ errors: [], total: 70000 });
    expect(report).toEqual(validatePlan(reduced, stops, null));
    expect(run.warning).toBe("");
    expect(run.repairs).toBe(1);
    expect(validations(run)).toHaveLength(2);
    expect(run.log.length).toBeLessThanOrEqual(12);
  },
);

it("repairs a ranking that leaves no time for the second pin, then revalidates both", async () => {
  const run = new Run();
  const fake = vi.fn(rank);
  const choices = await propose(run, trip, [["history"]], null, fake);
  const { stops, report } = buildSchedule(run, trip, choices, pins, null);
  expect(stops.map((s) => s.id)).toEqual(pins);
  expect(report.errors).toEqual([]);
  expect(report).toEqual(validatePlan(trip, stops, null));
  expect(run.repairs).toBe(1);
  expect(run.warning).toBe("");
  expect(validations(run)).toHaveLength(2);
  expect(validations(run)[0]?.args).toMatchObject({ stops: [{ place: "p001", end: "09:30" }] });
  expect(validations(run)[1]?.args).toMatchObject({
    stops: [{ place: "p001", end: "08:30" }, { place: "p004" }],
  });
  expect(run.log.length).toBeLessThanOrEqual(12);
  expect(fake).toHaveBeenCalledTimes(1);
});

it("uses a cheaper drink for a real CAP/TOTAL violation and recomputes money on the server", async () => {
  const run = new Run();
  const day = {
    ...trip,
    origin: "p079",
    start: "09:00",
    end: "18:00",
    budget: 120000,
    caps: [120000],
  };
  const choices = await propose(run, day, [["food"]], null, rank);
  const drinks = ["p134", "p139"];
  const { stops, report } = buildSchedule(run, day, choices, drinks, null);
  expect(report).toMatchObject({ errors: [], total: 110000, perPerson: [110000] });
  expect(stops.map((s) => s.id)).toEqual(drinks);
  expect(report).toEqual(validatePlan(day, stops, null));
  expect(validations(run)).toHaveLength(2);
  expect(validations(run)[0]?.args).toMatchObject({
    stops: [
      { place: "p134", items: [{ item: "p134-m1" }] },
      { place: "p139", items: [{ item: "p139-m1" }] },
    ],
  });
  expect(validations(run)[1]?.args).toMatchObject({
    stops: [
      { place: "p134", items: [{ item: "p134-m4" }] },
      { place: "p139", items: [{ item: "p139-m1" }] },
    ],
  });
  expect(run.warning).toBe("");
});

it.each([0, 1, 2])("shares two repairs with %i failed ranking attempts", async (bad) => {
  const run = new Run();
  const day = { ...trip, end: "09:00" };
  const fake: Model = (prompt, signal) =>
    run.prompts.length <= bad ? Promise.resolve({ scores: [] }) : rank(prompt, signal);
  const choices = await propose(run, day, [["history"]], null, fake);
  const result = buildSchedule(run, day, choices, pins, null);
  expect(result.report.errors).toContain("PIN");
  expect(run.warning).toBe("REPAIRS");
  expect(run.repairs).toBe(2);
  expect(validations(run)).toHaveLength(3 - bad);
  expect(run.log.length).toBeLessThanOrEqual(12);
});

it("stops before a repair that cannot fit the remaining tool budget", async () => {
  const run = new Run();
  const choices = await propose(run, trip, [["history"]], null, rank);
  for (let i = 0; i < 5; i++) run.tool("get_profile", { member: "me" }, () => []);
  const result = buildSchedule(run, trip, choices, pins, null);
  expect(run.log).toHaveLength(12);
  expect(run.warning).toBe("TOOLS");
  expect(result.report.errors).toContain("PIN");
  expect(validations(run)).toHaveLength(1);
  expect(run.repairs).toBe(0);
});

it("does not start another attempt if the first validation uses up the request clock", async () => {
  vi.useFakeTimers();
  const run = new Run();
  const choices = await propose(run, trip, [["history"]], null, rank);
  const initial = run.started;
  const previous = run.tool.bind(run);
  run.tool = (tool, args, read) => {
    const value = previous(tool, args, read);
    if (tool === "validate_plan") vi.setSystemTime(initial + 90000);
    return value;
  };
  const result = buildSchedule(run, trip, choices, pins, null);
  expect(result.report.errors).toContain("PIN");
  expect(run.warning).toBe("TIME");
  expect(validations(run)).toHaveLength(1);
  expect(run.repairs).toBe(0);
});

async function proposal(onWeather = () => {}) {
  vi.spyOn(provider, "liveWeather").mockImplementation(async () => {
    onWeather();
    return null;
  });
  const app = buildApp();
  const start = await app.inject({ method: "POST", url: "/planner/session", payload: {} });
  const cookie = start.headers["set-cookie"]?.toString().split(";")[0] ?? "";
  const call = (action: string, payload: Record<string, unknown>) =>
    app.inject({ method: "POST", url: `/planner/${action}`, headers: { cookie }, payload });
  const response = await call("propose", { ...input, interests: ["history"] });
  const { draft } = response.json();
  return {
    app,
    call,
    draft,
    member: start.json().member,
    remainingMs: response.json().remainingMs,
  };
}

it("shows the unused portion of the shared clock and refuses a late selection", async () => {
  let now = Date.parse("2026-12-14T01:00:00Z");
  vi.spyOn(Date, "now").mockImplementation(() => now);
  const { app, call, draft, remainingMs } = await proposal(() => {
    now += 3500;
  });
  try {
    expect(remainingMs).toBe(86500);
    now += 86500;
    const response = await call("confirm", { draft, pins, remove: [] });
    expect(response.json()).toMatchObject({ confirmed: false, warning: "TIME" });
    expect((await call("save", { draft, stops: [] })).statusCode).toBe(409);
    expect((await call("state", {})).json().saved).toEqual([]);
  } finally {
    await app.close();
  }
});

it("never confirms invalid drafts or replaces an adult admission after a cap change", async () => {
  const { app, call, draft, member } = await proposal();
  try {
    await call("cap", { member, cap: 10000 });
    const response = await call("confirm", { draft, pins: ["p001"], remove: ["p004"] });
    expect(response.json()).toMatchObject({
      confirmed: false,
      report: { errors: ["CAP"] },
      stops: [{ id: "p001", items: ["p001-m1"] }],
    });
    const save = await call("save", { draft, stops: response.json().stops });
    expect(save.statusCode).toBe(409);
    expect((await call("state", {})).json().saved).toEqual([]);
  } finally {
    await app.close();
  }
});

it("repairs only after selection and keeps the corrected plan private until Save", async () => {
  const { app, call, draft } = await proposal();
  try {
    expect((await call("save", { draft, stops: [] })).statusCode).toBe(409);
    const response = await call("confirm", { draft, pins, remove: ["p005"] });
    expect(response.json()).toMatchObject({
      confirmed: true,
      report: { errors: [] },
      stops: [{ id: "p001" }, { id: "p004" }],
    });
    expect((await call("state", {})).json().saved).toEqual([]);
    const save = await call("save", { draft, stops: response.json().stops });
    expect(save.statusCode).toBe(200);
    expect((await call("state", {})).json().saved).toHaveLength(1);
  } finally {
    await app.close();
  }
});
