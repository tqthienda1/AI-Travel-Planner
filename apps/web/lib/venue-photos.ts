import { type Place, featured } from "./places";
import { categoryPhotos, venuePhotos } from "./venue-photo-data";

export const coverPhoto = {
  src: "/photos/saigon-night-1600.webp",
  alt: "Bờ sông Sài Gòn về đêm",
  author: "Pham Huynh Tuan Vy",
  page: "https://www.pexels.com/photo/vibrant-ho-chi-minh-city-skyline-at-night-30546171/",
  license: "Pexels License",
  licenseUrl: "https://www.pexels.com/license/",
};

// The three photos also used on Home predate the larger catalog of venue images.
const featuredCredits = new Map([
  [
    "p001",
    { author: "Christophe95", file: "War_Remnants_Museum.jpg", kind: "by-sa", version: "4.0" },
  ],
  ["p079", { author: "Lerdsuwa", file: "HCMC_Ben_Thanh.jpg", kind: "by-sa", version: "3.0" }],
  [
    "p014",
    {
      author: "alex.ch",
      file: "Central_Post_Office,_Ho_Chi_Minh_City.jpg",
      kind: "by",
      version: "2.0",
    },
  ],
]);

export function venuePhoto(place: Pick<Place, "id" | "name" | "category" | "category_vi">) {
  const card = featured.find((item) => item.id === place.id);
  const credit = featuredCredits.get(place.id);
  if (card && credit) {
    return {
      src: card.src,
      alt: card.alt,
      illustration: false,
      author: credit.author,
      page: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(credit.file)}`,
      license: `CC ${credit.kind.toUpperCase()} ${credit.version}`,
      licenseUrl: `https://creativecommons.org/licenses/${credit.kind}/${credit.version}/`,
    };
  }

  const actual = venuePhotos[place.id];
  if (actual) return { ...actual, alt: place.name, illustration: false };
  const illustration = categoryPhotos[place.category];
  // Keep an unrecognised category usable on a future data release.
  if (!illustration)
    return { ...coverPhoto, alt: "Ảnh minh họa · Bờ sông Sài Gòn về đêm", illustration: true };
  return {
    ...illustration,
    alt: `Ảnh minh họa · ${place.category_vi}`,
    illustration: true,
  };
}
