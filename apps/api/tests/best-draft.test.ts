import { expect, it, vi } from "vitest";
import { buildSchedule, type Candidate, Run } from "../src/planner/agent.js";
import { validatePlan } from "../src/planner/catalog.js";

const trip = {
  date: "2026-12-14",
  start: "08:00",
  end: "09:00",
  origin: "p001",
  budget: 600000,
  caps: [600000],
};
const choices = (ids: string[]): Candidate[] =>
  ids.map((id) => ({ id, period: "morning", reason: "fixture", ratings: [8] }));

it("keeps a checked partial draft if the last repair cannot place any stop", () => {
  const run = new Run();
  const pins = ["p001", "p002", "p003"];
  const result = buildSchedule(run, trip, choices(pins), pins, null);
  const attempts = run.log.filter((row) => row.tool === "validate_plan");
  expect(run.warning).toBe("REPAIRS");
  expect(run.repairs).toBe(2);
  expect(attempts).toHaveLength(3);
  expect(attempts.at(-1)?.args).toEqual({ stops: [] });
  expect(result.stops.map((s) => s.id)).toEqual(["p001"]);
  expect(result.report).toEqual({ ...validatePlan(trip, result.stops, null), errors: ["PIN"] });
  expect(attempts[0]?.args).toMatchObject({
    stops: [{ place: "p001", end: result.stops[0]?.end }],
  });
});

it("uses the reserved cost and validation calls on the partial draft when a pin cannot fit", () => {
  const run = new Run();
  for (let i = 0; i < 8; i++) run.tool("get_profile", { member: "me" }, () => []);
  const pins = ["p001", "p004"];
  const day = { ...trip, end: "14:00" };
  const result = buildSchedule(run, day, choices(pins), pins, null);
  expect(run.warning).toBe("TOOLS");
  expect(run.log).toHaveLength(12);
  expect(run.log.slice(-2).map((row) => row.tool)).toEqual(["compute_cost", "validate_plan"]);
  expect(run.repairs).toBe(0);
  expect(result.stops.map((s) => s.id)).toEqual(["p001"]);
  expect(result.report).toEqual({ ...validatePlan(day, result.stops, null), errors: ["PIN"] });
});

it("never invents a validated draft or spends a tool after the deadline", () => {
  vi.useFakeTimers();
  try {
    const run = new Run();
    vi.setSystemTime(run.started + 90000);
    const result = buildSchedule(run, trip, choices(["p001"]), ["p001"], null);
    expect(result.stops).toEqual([]);
    expect(result.report.errors).toEqual(["TIME"]);
    expect(run.log).toEqual([]);
  } finally {
    vi.useRealTimers();
  }
});
