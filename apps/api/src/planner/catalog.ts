import { z } from "zod";
import places from "../../../../data/atp-data-export/places.json" with { type: "json" };
import items from "../../../../data/atp-data-export/menu_items.json" with { type: "json" };
import matrix from "../../../../data/atp-data-export/travel_time_matrix.json" with { type: "json" };
import { holidayHours, type StopCount } from "@ai-travel-planner/shared";

export const id = z.string().regex(/^p\d{3}$/);
export const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
export const money = z.number().int().min(1).max(1_000_000_000);
export const inputs = z
  .object({ date: z.string().date(), start: time, end: time, origin: id, budget: money })
  .strict();
export type Trip = z.infer<typeof inputs> & {
  caps: number[];
  holiday?: string | null;
  stopCount?: StopCount | undefined;
};
export const schedule = z
  .array(
    z.object({ id, start: time, end: time, items: z.array(z.string().max(24)).max(12) }).strict(),
  )
  .min(1)
  .max(12);
export type Stop = z.infer<typeof schedule>[number];
// null skips rain outside the seven-day window. Missing hours inside it block outdoor visits.
export type Forecast = Record<number, number | null> | null;
export type Place = (typeof places)[number];
export function completePlace(p: Place) {
  return Boolean(
    p.name &&
      p.category &&
      p.district &&
      p.description &&
      Number.isFinite(p.lat) &&
      Number.isFinite(p.lon) &&
      Number.isFinite(p.ticket_price_vnd) &&
      p.price_level &&
      p.typical_duration_min &&
      p.images?.length &&
      ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].every((day) =>
        Array.isArray(Reflect.get(p.opening_hours ?? {}, day)),
      ) &&
      menu(p.id).length &&
      menu(p.id).every((item) => item.item_id && item.name && Number.isFinite(item.price_vnd)),
  );
}
const indexes = new Map(matrix.place_ids.map((key, i) => [key, i]));
const menus = new Map(places.map((p) => [p.id, items.filter((i) => i.place_id === p.id)]));
export const catalog = new Map(places.map((p) => [p.id, p]));
export const candidates = places.filter(completePlace);
export function menu(key: string) {
  return menus.get(key) ?? [];
}
export function travel(a: string, b: string) {
  const i = indexes.get(a);
  const j = indexes.get(b);
  return i === undefined || j === undefined
    ? Number.POSITIVE_INFINITY
    : (matrix.minutes[i]?.[j] ?? Number.POSITIVE_INFINITY);
}
export function minutes(value: string) {
  return Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
}
export function clock(n: number) {
  return [Math.floor(n / 60), n % 60].map((x) => String(x).padStart(2, "0")).join(":");
}
export function periods(place: Place, date: string, holiday?: string | null) {
  if (holidayHours(place.id, date, holiday) === "closed") return [];
  const day = new Date(`${date}T00:00Z`).getUTCDay();
  const keys = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
  const windows = (index: number, offset: number) => {
    const key = keys[index];
    if (!key) return [];
    return (place.opening_hours?.[key] ?? []).flatMap(([a, b]) =>
      a && b ? [[minutes(a) - offset, minutes(b) - offset] as const] : [],
    );
  };
  return [...windows((day + 6) % 7, 1440), ...windows(day, 0)].filter(([, end]) => end > 0);
}
export function rainError(p: Place, from: number, to: number, forecast: Forecast) {
  if (p.indoor_outdoor !== "outdoor" || forecast === null) return;
  for (let h = Math.floor(from / 60); h * 60 < to; h++) {
    const chance = forecast[h];
    if (chance == null || !Number.isFinite(chance)) return "FORECAST";
    if (chance > 60) return "RAIN";
  }
}
export function computeCost(stops: Stop[], count: number) {
  const perPerson = Array<number>(count).fill(0);
  const errors: string[] = [];
  const costs = stops.map((s) => {
    if (s.items.length !== count) errors.push("ITEM");
    return perPerson.map((_, i) => {
      const entry = menu(s.id).find((m) => m.item_id === s.items[i]);
      if (!entry) {
        errors.push("ITEM");
        return 0;
      }
      perPerson[i] = (perPerson[i] ?? 0) + entry.price_vnd;
      return entry.price_vnd;
    });
  });
  return { perPerson, costs, total: perPerson.reduce((a, b) => a + b, 0), errors };
}
export function validatePlan(
  trip: Trip,
  stops: Stop[],
  forecast: Forecast,
  cost = computeCost(stops, trip.caps.length),
) {
  const errors = [...cost.errors];
  let prev = trip.origin;
  let at = minutes(trip.start);
  const legs: number[] = [];
  if (!stops.length) errors.push("EMPTY");
  for (const s of stops) {
    const p = catalog.get(s.id);
    const from = minutes(s.start);
    const to = minutes(s.end);
    if (!p) {
      errors.push("PLACE");
      continue;
    }
    if (p.ticket_price_vnd == null || !menu(p.id).length) errors.push("ITEM");
    if (
      from >= to ||
      from < minutes(trip.start) ||
      to > minutes(trip.end) ||
      !periods(p, trip.date, trip.holiday).some(([a, b]) => from >= a && to <= b)
    )
      errors.push("HOURS");
    const leg = travel(prev, s.id);
    legs.push(leg);
    if (at + leg > from) errors.push("TRAVEL");
    const rain = rainError(p, from, to, forecast);
    if (rain) errors.push(rain);
    prev = s.id;
    at = to;
  }
  if (cost.perPerson.some((v) => v > Math.min(...trip.caps))) errors.push("CAP");
  if (cost.total > trip.budget) errors.push("TOTAL");
  return { ...cost, legs, errors: [...new Set(errors)] };
}
