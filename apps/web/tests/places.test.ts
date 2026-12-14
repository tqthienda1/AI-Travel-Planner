import { describe, expect, it } from "vitest";
import { getMenu, isOpenAt, readFilters, searchPlaces } from "../lib/places";

describe("place discovery", () => {
  it("respects Ba Lu's first-day closure for both date and open-now filters", () => {
    const cafe = expect.objectContaining({ id: "p141" });
    const tet = "2027-02-06T09:00";
    expect(searchPlaces(readFilters({ at: "2027-02-13T09:00" }))).toContainEqual(cafe);
    expect(searchPlaces(readFilters({ at: tet }))).not.toContainEqual(cafe);
    expect(searchPlaces(readFilters({ openNow: "1" }), tet)).not.toContainEqual(cafe);
  });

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

  it("filters by indoor/outdoor and openNow against a reference HCMC timestamp", () => {
    const indoorMuseums = searchPlaces(readFilters({ category: "museum", indoor: "indoor" }));
    expect(indoorMuseums.length).toBeGreaterThan(0);
    expect(indoorMuseums.every((place) => place.indoor_outdoor === "indoor")).toBe(true);

    const openMorning = searchPlaces(
      readFilters({ category: "museum", openNow: "1" }),
      "2026-12-07T09:00",
    );
    expect(openMorning.some((place) => place.id === "p001")).toBe(true);

    const openLateNight = searchPlaces(
      readFilters({ category: "museum", openNow: "1" }),
      "2026-12-07T23:30",
    );
    expect(openLateNight.some((place) => place.id === "p001")).toBe(false);
  });
});
