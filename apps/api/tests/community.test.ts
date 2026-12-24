import { it, expect } from "vitest";
import { command, compatibility } from "../src/planner/community.js";
it("separates profile selection from moderation and normalizes repeat interests", () => {
  expect(command.safeParse({ role: "business" }).success).toBe(false);
  expect(command.safeParse({ moment: "  " }).success).toBe(false);
  expect(command.safeParse({ tags: ["private@example.invalid"] }).success).toBe(false);
  expect(command.parse({ tags: ["culture", "culture"] })).toEqual({ tags: ["culture"] });
  expect(compatibility(["culture", "food"], ["food"])).toBe(71);
  expect(compatibility([], ["food"])).toBe(0);
});
