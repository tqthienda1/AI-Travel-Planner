import { describe, it, expect } from "vitest";
import { validatePlan, type Stop, type Trip } from "../src/planner/catalog.js";

const trip: Trip = {
  date: "2026-12-14",
  start: "08:00",
  end: "17:00",
  origin: "p001",
  budget: 200000,
  caps: [90000, 100000],
};
const museum: Stop = { id: "p001", start: "09:00", end: "10:00", items: ["p001-m1", "p001-m1"] };
const outside: Stop = { id: "p009", start: "09:00", end: "10:15", items: ["p009-m1", "p009-m1"] };
const check = (stop: Stop, changes: Partial<Trip> = {}) =>
  validatePlan({ ...trip, ...changes }, [stop], null);
describe("PA3 shared data", () => {
  it("charges selected tickets once per member", () => {
    expect(check(museum)).toMatchObject({ errors: [], total: 120000, perPerson: [60000, 60000] });
  });
  it("V1 checks ownership, missing items and missing places", () => {
    expect(check({ ...museum, id: "p000" }).errors).toContain("PLACE");
    for (const items of [["p005-m1", "p001-m1"], ["p001-m1"], ["invented", "p001-m1"]])
      expect(check({ ...museum, items }).errors).toContain("ITEM");
  });
  it("V2 rejects a lunch break even if both endpoints are open", () => {
    expect(
      check({ ...museum, id: "p005", items: ["p005-m1", "p005-m1"], start: "11:15", end: "14:00" })
        .errors,
    ).toContain("HOURS");
  });
  it("V3 includes the starting point and each directed gap", () => {
    expect(check({ ...museum, start: "08:00" }, { origin: "p014" }).errors).toContain("TRAVEL");
    expect(validatePlan(trip, [museum, { ...outside, start: "10:01" }], null).errors).toContain(
      "TRAVEL",
    );
  });
  it("V4 applies the lowest cap to every member and checks totals", () => {
    expect(
      check({ ...museum, items: ["p001-m2", "p001-m1"] }, { caps: [50000, 90000] }).errors,
    ).toContain("CAP");
    expect(check(museum, { budget: 119999 }).errors).toContain("TOTAL");
  });
  it("V5 checks every overlapping hour and fails closed on missing forecasts", () => {
    expect(validatePlan(trip, [outside], { 9: 0, 10: 61 }).errors).toContain("RAIN");
    expect(validatePlan(trip, [outside], { 9: 60, 10: 60 }).errors).toEqual([]);
    expect(validatePlan(trip, [outside], {}).errors).toContain("FORECAST");
    expect(validatePlan(trip, [{ ...outside, end: "10:00" }], { 9: 60, 10: 90 }).errors).toEqual(
      [],
    );
  });
});
