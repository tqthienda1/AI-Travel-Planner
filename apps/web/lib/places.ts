import menuData from "../../../data/atp-data-export/menu_items.json";
import placeData from "../../../data/atp-data-export/places.json";
import { holidayHours, webHoliday } from "../../../packages/shared/src/holidays";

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

export const totalPlaces = placeData.length;

export const featured = [
  { id: "p001", src: "/photos/museum.webp", alt: "Mặt tiền Bảo tàng Chứng tích Chiến tranh" },
  { id: "p079", src: "/photos/market.webp", alt: "Cổng chính chợ Bến Thành" },
  { id: "p014", src: "/photos/post-office.webp", alt: "Mặt tiền Bưu điện Trung tâm Sài Gòn" },
];

const byLabel = (a: string, b: string) => a.localeCompare(b, "vi");
export const categories = [
  ...new Map(placeData.map((place) => [place.category, place.category_vi])),
].sort((a, b) => byLabel(a[1], b[1]));

export const categoryCounts = categories
  .map(([id, label]) => ({
    id,
    label,
    count: placeData.filter((place) => place.category === id).length,
  }))
  .sort((a, b) => b.count - a.count || byLabel(a.label, b.label));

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

export function nowInHoChiMinh(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? "00";
  const hour = pick("hour") === "24" ? "00" : pick("hour");
  return `${pick("year")}-${pick("month")}-${pick("day")}T${hour}:${pick("minute")}`;
}

export function formatDuration(totalMinutes: number) {
  if (totalMinutes < 60) return `~${totalMinutes} phút`;
  const hours = totalMinutes / 60;
  const formatted = Number.isInteger(hours) ? String(hours) : hours.toFixed(1).replace(".", ",");
  return `~${formatted} giờ`;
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

export function isPlaceOpenAt(place: Place, localTime: string) {
  const date = localTime.slice(0, 10);
  return (
    holidayHours(place.id, date, webHoliday(date)) !== "closed" &&
    isOpenAt(place.opening_hours, localTime)
  );
}

export function readFilters(query: Query) {
  const value = (key: string) => (typeof query[key] === "string" ? query[key] : "");
  const at = value("at") ?? "";
  const canonical = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(at) ? new Date(`${at}Z`) : null;
  const indoorRaw = value("indoor") ?? "";
  const indoor = indoorRaw === "indoor" || indoorRaw === "outdoor" ? indoorRaw : "";
  const openNow = value("openNow") === "1" || value("openNow") === "true";
  return {
    q: (value("q") ?? "").trim().slice(0, 120),
    category: value("category") ?? "",
    district: value("district") ?? "",
    price: value("price") ?? "",
    indoor,
    openNow,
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

export function searchPlaces(
  { q, category, district, price, indoor, openNow, at }: ReturnType<typeof readFilters>,
  referenceTime?: string,
) {
  const terms = fold(q).split(/\s+/u).filter(Boolean);
  const checkTime = at || (openNow ? (referenceTime ?? nowInHoChiMinh()) : "");
  return placeData.filter((place) => {
    if (category && place.category !== category) return false;
    if (district && place.district !== district) return false;
    if (price && String(place.price_level) !== price) return false;
    if (indoor && place.indoor_outdoor !== indoor) return false;
    if (checkTime && !isPlaceOpenAt(place, checkTime)) return false;
    if (terms.length === 0) return true;
    const searchable = fold(
      [place.name, place.name_en, place.category_vi, place.district, place.description].join(" "),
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
