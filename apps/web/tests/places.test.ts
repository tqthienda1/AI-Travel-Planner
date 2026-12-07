import { describe, expect, it } from "vitest";
import { getMenu, isOpenAt, readFilters, searchPlaces } from "../lib/places";

describe("place discovery", () => {
  it("matches unaccented names and returns the published menu for the place", () => {
    const results = searchPlaces(readFilters({ q: "chung tich chien tranh", category: "museum" }));
    expect(results.map(({ id }) => id)).toEqual(["p001"]);
    expect(getMenu("p001")).toEqual(
      expect.arrayContaining([expect.objectContaining({ price_vnd: 60000 })]),
    );
  });

  it("uses every opening period and excludes a break between periods", () => {
    const hours = {
      mon: [
        ["08:00", "11:00"],
        ["14:00", "18:00"],
      ],
    };
    expect(isOpenAt(hours, "2026-12-07T10:00")).toBe(true);
    expect(isOpenAt(hours, "2026-12-07T11:00")).toBe(false);
    expect(isOpenAt(hours, "2026-12-07T14:00")).toBe(true);
    expect(isOpenAt(hours, "2026-12-08T14:00")).toBe(false);
  });

  it("looks at the previous weekday for a period continuing after midnight", () => {
    const hours = { sun: [["18:00", "26:00"]] };
    expect(isOpenAt(hours, "2026-12-07T01:00")).toBe(true);
    expect(isOpenAt(hours, "2026-12-07T02:00")).toBe(false);
  });
});
