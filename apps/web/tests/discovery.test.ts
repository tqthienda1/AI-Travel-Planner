import { it, expect } from "vitest";
import { readFilters, searchPlaces } from "../lib/places";

it("combines district, price, category and local opening time", () => {
  const filter = {
    district: "Quận 3",
    price: "2",
    category: "museum",
    q: "chung tich chien tranh",
  };
  expect(searchPlaces(readFilters({ ...filter, at: "2026-12-21T10:00" })).map((p) => p.id)).toEqual(
    ["p001"],
  );
  for (const change of [
    { district: "Quận 1" },
    { price: "1" },
    { category: "cafe" },
    { at: "2026-12-21T23:00" },
  ])
    expect(searchPlaces(readFilters({ ...filter, ...change }))).toEqual([]);
});
