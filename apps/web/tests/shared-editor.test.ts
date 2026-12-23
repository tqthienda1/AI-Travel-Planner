import { expect, it } from "vitest";
import { canRecheck, PlannerError } from "../app/trips/new/planner-api";

it("explains an unavailable planner in Vietnamese", () => {
  expect(new PlannerError(["OFFLINE"]).message).toContain("kết nối");
});

it("only rechecks local edits against the same schedule version and ordered member IDs", () => {
  const draft = { version: 2, memberIds: ["a", "b"] };
  expect(canRecheck(draft, { ...draft, memberIds: ["a", "b"] })).toBe(true);
  expect(canRecheck(draft, { ...draft, version: 3 })).toBe(false);
  for (const memberIds of [["a"], ["a", "b", "c"], ["b", "a"], ["a", "c"]]) {
    expect(canRecheck(draft, { ...draft, memberIds })).toBe(false);
  }
});
