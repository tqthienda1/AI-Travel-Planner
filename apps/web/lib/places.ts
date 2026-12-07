import menuData from "../../../data/atp-data-export/menu_items.json";
import placeData from "../../../data/atp-data-export/places.json";

export type Place = (typeof placeData)[number];
export type Query = Record<string, string | string[] | undefined>;
const weekdays = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

const menus = new Map<string, typeof menuData>();
for (const item of menuData) {
  const menu = menus.get(item.place_id) ?? [];
  menu.push(item);
  menus.set(item.place_id, menu);
}

export function getMenu(placeId: string) {
  return menus.get(placeId) ?? [];
}

export function getPlace(id: string) {
  return placeData.find((place) => place.id === id);
}

export const featured = [
  { id: "p001", src: "/photos/museum.webp", alt: "Mặt tiền Bảo tàng Chứng tích Chiến tranh" },
  { id: "p079", src: "/photos/market.webp", alt: "Cổng chính chợ Bến Thành" },
  { id: "p014", src: "/photos/post-office.webp", alt: "Mặt tiền Bưu điện Trung tâm Sài Gòn" },
];

const byLabel = (a: string, b: string) => a.localeCompare(b, "vi");
export const categories = [
  ...new Map(placeData.map((place) => [place.category, place.category_vi])),
].sort((a, b) => byLabel(a[1], b[1]));
export const districts = [...new Set(placeData.map((place) => place.district))].sort(byLabel);

export const coverCategories = ["cafe", "street_food", "market", "museum"].map((category) => {
  const places = placeData.filter((place) => place.category === category);
  return { category, label: places[0]?.category_vi, count: places.length };
});

function fold(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d");
}

function minutes(value: string) {
  const [hour = 0, minute = 0] = value.split(":").map(Number);
  return hour * 60 + minute;
}

type OpeningHours = Partial<Record<(typeof weekdays)[number], string[][]>>;
export function isOpenAt(hours: OpeningHours, localTime: string) {
  const date = new Date(`${localTime}Z`);
  const day = date.getUTCDay();
  const time = date.getUTCHours() * 60 + date.getUTCMinutes();
  const today = weekdays[day];
  const yesterday = weekdays[(day + 6) % 7];
  const matchesPeriod = (key: (typeof weekdays)[number] | undefined, at: number) =>
    key !== undefined &&
    (hours[key] ?? []).some(
      ([start, end]) =>
        start !== undefined && end !== undefined && at >= minutes(start) && at < minutes(end),
    );

  return matchesPeriod(today, time) || matchesPeriod(yesterday, time + 1440);
}

export function readFilters(query: Query) {
  const value = (key: string) => (typeof query[key] === "string" ? query[key] : "");
  const at = value("at") ?? "";
  const canonical = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(at) ? new Date(`${at}Z`) : null;
  return {
    q: (value("q") ?? "").trim().slice(0, 120),
    category: value("category") ?? "",
    district: value("district") ?? "",
    price: value("price") ?? "",
    at:
      canonical &&
      Number.isFinite(canonical.getTime()) &&
      canonical.toISOString().slice(0, 16) === at
        ? at
        : "",
    dateInvalid:
      !!at &&
      (!canonical ||
        !Number.isFinite(canonical.getTime()) ||
        canonical.toISOString().slice(0, 16) !== at),
  };
}

export function searchPlaces({ q, category, district, price, at }: ReturnType<typeof readFilters>) {
  const terms = fold(q).split(/\s+/u);
  return placeData.filter((place) => {
    if (category && place.category !== category) return false;
    if (district && place.district !== district) return false;
    if (price && String(place.price_level) !== price) return false;
    if (at && !isOpenAt(place.opening_hours, at)) return false;
    const searchable = fold(
      [place.name, place.name_en, place.category_vi, place.district].join(" "),
    );
    return terms.every((term) => searchable.includes(term));
  });
}

export const priceLabels = [
  "Dưới 50.000 đ",
  "50.000–150.000 đ",
  "150.000–400.000 đ",
  "Trên 400.000 đ",
];
export const currency = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });
