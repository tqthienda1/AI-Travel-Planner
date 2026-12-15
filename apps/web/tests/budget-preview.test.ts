import { describe, expect, it } from "vitest";
import { budgetPreview } from "../app/trips/new/budget-preview";

describe("planner budget preview", () => {
  it("applies the lowest explicit cap without treating an unset cap as zero", async () => {
    expect(await budgetPreview(1_000_000, [null, 300_000, 400_000])).toEqual({
      share: 333_333,
      lowest: 300_000,
      ceiling: 300_000,
    });
  });

  it("uses the lower equal share, including a zero share", async () => {
    expect((await budgetPreview(500_000, [null, 300_000]))?.ceiling).toBe(250_000);
    expect((await budgetPreview(1, [null, 300_000]))?.ceiling).toBe(0);
  });

  it("can show a group cap before a budget is entered", async () => {
    expect(await budgetPreview(0, [null, 200_000])).toEqual({
      share: null,
      lowest: 200_000,
      ceiling: 200_000,
    });
  });

  it("rejects invalid amounts and group sizes", async () => {
    expect(await budgetPreview(1_000_000_001, [null])).toBeNull();
    expect(await budgetPreview(50_000, [0])).toBeNull();
    expect(await budgetPreview(50_000, [])).toBeNull();
    expect(await budgetPreview(50_000, Array(13).fill(null))).toBeNull();
  });
});
