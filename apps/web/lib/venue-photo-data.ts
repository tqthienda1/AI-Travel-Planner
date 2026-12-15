import { getPlace } from "./places";

type Photo = {
  src: string;
  author: string;
  license: string;
  licenseUrl: string;
  page: string;
};

// The numbers are image suffixes from release 50d277c. Resolve credits by filename
// so that a change to the order of the source array cannot silently swap authors.
const selected: Record<string, number> = {
  p002: 1,
  p003: 1,
  p004: 1,
  p005: 1,
  p008: 1,
  p009: 1,
  p010: 1,
  p013: 1,
  p015: 1,
  p016: 1,
  p017: 1,
  p018: 1,
  p019: 1,
  p020: 1,
  p021: 1,
  p022: 2,
  p023: 1,
  p024: 1,
  p025: 1,
  p026: 1,
  p027: 1,
  p028: 1,
  p029: 2,
  p030: 1,
  p031: 1,
  p032: 1,
  p033: 2,
  p034: 2,
  p035: 2,
  p036: 1,
  p037: 1,
  p038: 1,
  p039: 1,
  p040: 1,
  p041: 1,
  p042: 1,
  p043: 1,
  p044: 3,
  p045: 2,
  p046: 1,
  p047: 1,
  p048: 1,
  p049: 1,
  p050: 1,
  p051: 1,
  p052: 1,
  p055: 1,
  p057: 1,
  p058: 2,
  p063: 1,
  p067: 1,
  p068: 1,
  p069: 1,
  p070: 1,
  p071: 1,
  p072: 1,
  p073: 1,
  p074: 1,
  p075: 1,
  p077: 2,
  p080: 1,
  p081: 1,
  p082: 1,
  p083: 1,
  p084: 1,
  p085: 1,
  p086: 1,
  p087: 3,
  p088: 2,
  p089: 1,
  p090: 1,
  p091: 1,
  p093: 1,
  p095: 1,
  p096: 1,
  p108: 1,
  p112: 1,
  p114: 1,
  p119: 1,
  p126: 1,
  p128: 1,
  p131: 1,
  p133: 1,
  p134: 1,
  p135: 1,
  p140: 1,
  p144: 1,
  p146: 1,
  p149: 1,
};

function credit(id: string, suffix: number): Photo {
  const file = `images/${id}_${suffix}.jpg`;
  const source = getPlace(id)?.images.find((i) => i.file === file);
  if (!source || !/^(CC0|CC BY|Public domain)/.test(source.license))
    throw new Error(`Missing public photo credit for ${file}`);
  // Both catalog entries use the same photo of the Vincom building.
  const asset = id === "p052" ? "p068" : id;
  return {
    src: `/venues/${asset}.webp`,
    author:
      id === "p048"
        ? "Trantuonglam"
        : id === "p063"
          ? "Galerie Quỳnh · Tiffany Chung"
          : source.author,
    license: source.license,
    licenseUrl: source.license_url?.replace(/^http:/, "https:") ?? "",
    page: source.page,
  };
}

export const venuePhotos: Record<string, Photo> = Object.fromEntries(
  Object.entries(selected).map(([id, index]) => [id, credit(id, index)]),
);

// p104 is a photo of the dish, not a verified photo of the shop.
export const categoryPhotos: Record<string, Photo> = {
  museum: credit("p003", 1),
  landmark: credit("p017", 1),
  religious_site: credit("p035", 2),
  park_nature: credit("p038", 1),
  entertainment: credit("p047", 1),
  art_culture: credit("p058", 2),
  shopping_mall: credit("p071", 1),
  market: credit("p080", 1),
  street_food: credit("p104", 1),
  restaurant: credit("p112", 1),
  cafe: credit("p126", 1),
  nightlife: credit("p146", 1),
};
