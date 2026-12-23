import { it, expect } from "vitest";
import { placeFilter } from "../app/trips/new/place-filter";

it("finds places by unordered, accent-insensitive name, district and code terms", () => {
  const place = { name: "Bảo tàng Mỹ thuật", district: "Quận 1", id: "p003" };
  for (const query of ["bao tang quan 1", "  1   MY  bảo ", "P003 quan", " "])
    expect(placeFilter(query)(place)).toBe(true);
  expect(placeFilter("bao tang quan 3")(place)).toBe(false);
  expect(placeFilter("quan 1")({ ...place, district: "Quận 10" })).toBe(false);
});
