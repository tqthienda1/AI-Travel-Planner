import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { categories, featured, getPlace, readFilters, searchPlaces } from "../lib/places";
import { categoryPhotos, venuePhotos } from "../lib/venue-photo-data";
import { venuePhoto } from "../lib/venue-photos";

const places = searchPlaces(readFilters({}));

it("resolves a local image with source and license information for every published place", () => {
  expect(places).toHaveLength(150);
  const files = new Set<string>();
  for (const place of places) {
    const photo = venuePhoto(place);
    expect(photo.src).toMatch(/^\/(photos|venues)\/[\w-]+\.webp$/);
    expect(photo.author.trim()).not.toBe("");
    expect(photo.page).toMatch(/^https:\/\//);
    expect(photo.license.trim()).not.toBe("");
    if (photo.licenseUrl) expect(photo.licenseUrl).toMatch(/^https:\/\//);
    files.add(photo.src);
  }
  for (const src of files) {
    const bytes = readFileSync(new URL(`../public${src}`, import.meta.url));
    expect(bytes.toString("ascii", 0, 4)).toBe("RIFF");
    expect(bytes.toString("ascii", 8, 12)).toBe("WEBP");
  }
});

it("retains the featured photos and credits for the museum, market and post office", () => {
  const authors = new Map([
    ["p001", "Christophe95"],
    ["p079", "Lerdsuwa"],
    ["p014", "alex.ch"],
  ]);
  for (const item of featured) {
    const place = getPlace(item.id);
    if (!place) throw new Error("Missing featured place");
    expect(venuePhoto(place)).toMatchObject({
      src: item.src,
      alt: item.alt,
      illustration: false,
      author: authors.get(item.id),
    });
  }
});

it("prefers a venue photo and marks a category illustration without claiming it shows the venue", () => {
  for (const [category, label] of categories) {
    const place = places.find((p) => p.category === category);
    if (!place) throw new Error("Missing category");
    const fallback = venuePhoto({ ...place, id: "no-photo", name: "Unpictured venue" });
    expect(fallback.illustration).toBe(true);
    expect(fallback.src).toBe(categoryPhotos[category]?.src);
    expect(fallback.alt).toContain(label);
    expect(fallback.alt).not.toContain("Unpictured venue");
  }
  for (const place of places) {
    if (featured.some((p) => p.id === place.id)) continue;
    const direct = venuePhotos[place.id];
    const photo = venuePhoto(place);
    expect(photo.illustration).toBe(!direct);
    expect(photo.src).toBe((direct ?? categoryPhotos[place.category])?.src);
  }
});

it("keeps at least the 92 direct photos of this release and labels a generic dish", () => {
  const direct = places.filter((place) => !venuePhoto(place).illustration);
  expect(direct.length).toBeGreaterThanOrEqual(92);
  const dish = getPlace("p104");
  if (!dish) throw new Error("Missing street food example");
  expect(venuePhoto(dish)).toMatchObject({
    illustration: true,
    alt: `Ảnh minh họa · ${dish.category_vi}`,
  });
});
