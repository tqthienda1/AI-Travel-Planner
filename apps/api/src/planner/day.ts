import {
  catalog,
  menu,
  minutes,
  periods,
  rainError,
  travel,
  type Forecast,
  type Trip,
} from "./catalog.js";
import type { Candidate } from "./agent.js";

export function dayLength(trip: Trip) {
  return minutes(trip.end) - minutes(trip.start);
}

export function slot(trip: Trip, key: string, arrival: number, rain: Forecast, compact = false) {
  const p = catalog.get(key);
  if (!p) return;
  for (const [open, close] of periods(p, trip.date, trip.holiday)) {
    const until = Math.min(close, minutes(trip.end));
    const minimum = Math.min(30, p.typical_duration_min);
    let start = Math.max(open, arrival);
    while (start + minimum <= until) {
      const end = Math.min(start + (compact ? minimum : p.typical_duration_min), until);
      if (!rainError(p, start, end, rain)) return { start, end };
      start = (Math.floor(start / 60) + 1) * 60;
    }
  }
}

// Search already needs a standard admission and the initial journey to filter candidates.
// Keep those exact values server-side for the confirmed route.
export function search(origin: string) {
  return new Map(
    [...catalog.values()].map((place) => [
      place.id,
      {
        place,
        standard: menu(place.id)[0],
        distance: travel(origin, place.id),
      },
    ]),
  );
}
export type Pool = ReturnType<typeof search>;
export const meal = (category: string) => category === "restaurant" || category === "street_food";
const periodAt = (time: number) => (time < 720 ? "morning" : time < 1020 ? "afternoon" : "evening");

type Option = { id: string; category: string; period: string };

// Retain the best interest matches, then make room for meals, lower-cost
// alternatives and places that are still open near the end of the request.
export function dayOptions<T extends Option>(trip: Trip, ranked: T[], pool: Pool, rain: Forecast) {
  const from = minutes(trip.start);
  const to = minutes(trip.end);
  const cap = Math.min(...trip.caps, trip.budget / trip.caps.length);
  const list = ranked.slice(0, 5).map((row) => ({ ...row }));
  const assigned = new Set<string>();
  function reachable(row: T, at: number) {
    const hit = pool.get(row.id);
    if (hit) return slot(trip, row.id, Math.max(at, from + hit.distance), rain);
  }
  function pick(at: number, kind: "meal" | "visit" | "any", affordable = false) {
    if (at < from || at + 30 > to) return;
    for (const match of ranked) {
      const hit = pool.get(match.id);
      if (!hit?.standard || assigned.has(match.id)) continue;
      if (kind === "meal" && !meal(match.category)) continue;
      if (kind === "visit" && (meal(match.category) || match.category === "cafe")) continue;
      if (affordable && hit.standard.price_vnd > cap / 3) continue;
      const window = reachable(match, at);
      if (!window || window.start >= at + 45) continue;
      const row = list.find((p) => p.id === match.id) ?? { ...match };
      row.period = periodAt(window.start);
      if (!list.includes(row)) list.push(row);
      assigned.add(row.id);
      return;
    }
  }
  for (const at of [720, 1110]) {
    if (at >= from && at + 45 <= to) {
      const size = assigned.size;
      pick(at, "meal", true);
      if (size === assigned.size) pick(at, "meal");
    }
  }
  pick(to - 60, "visit", true);
  pick(from, "visit");
  pick(Math.floor((from + to) / 2), "visit", true);
  pick(to - 90, "visit", true);
  pick(to - 60, "any");
  // Offer a mix even when the top interest matches all belong to one category.
  for (const maxPerCategory of [2, 12]) {
    for (const row of ranked) {
      if (list.length >= 12) break;
      if (list.some((p) => p.id === row.id)) continue;
      if (list.filter((p) => p.category === row.category).length < maxPerCategory)
        list.push({ ...row });
    }
  }
  // Flexible venues can be suggested later than their first possible arrival.
  for (const [index, row] of list.entries()) {
    if (assigned.has(row.id)) continue;
    const at = Math.floor(from + ((to - from - 60) * index) / Math.max(1, list.length - 1));
    const window = reachable(row, at);
    if (window) row.period = periodAt(window.start);
  }
  return list;
}

type Visit = { id: string; start: number; end: number; category: string };
// A two-day CLI request can afford one new directed travel lookup per day.
// Shortlist a morning/afternoon pair using only results from search_places.
// The scheduler requests the exact gap and drops stop two if it no longer fits.
export function dayPair(trip: Trip, choices: Candidate[], rain: Forecast, pool: Pool) {
  const from = minutes(trip.start);
  const middle = Math.floor((from + minutes(trip.end)) / 2);
  const cap = Math.min(...trip.caps, trip.budget / trip.caps.length);
  const options = choices.flatMap(({ id }) => {
    const entry = pool.get(id);
    if (!entry?.standard || entry.standard.price_vnd > cap) return [];
    const window = slot(trip, id, from + entry.distance, rain);
    if (!window) return [];
    return [{ id, category: entry.place.category, price: entry.standard.price_vnd, ...window }];
  });
  for (const first of options) {
    for (const second of options) {
      if (first.id === second.id || first.price + second.price > cap) continue;
      const window =
        slot(trip, second.id, Math.max(middle, first.end), rain) ??
        slot(trip, second.id, first.end, rain);
      if (window) return [first, { ...second, ...window }];
    }
  }
  return options.slice(0, 1);
}

type Route = { visits: Visit[]; spend: number; score: number; pinned: number };
function mealPeriod(time: number) {
  if (time >= 690 && time < 825) return "lunch";
  if (time >= 1080 && time < 1200) return "dinner";
}

// Compare alternative orders before acquiring the selected legs and validating.
// Each depth targets one part of the day. Never lengthen a visit to fill a gap.
export function dayRoute(
  trip: Trip,
  choices: Candidate[],
  pins: string[],
  rain: Forecast,
  pool: Pool,
  limit: number,
) {
  const from = minutes(trip.start);
  const to = minutes(trip.end);
  const cap = Math.min(...trip.caps, trip.budget / trip.caps.length);
  const candidates = choices.flatMap((choice, rank) => {
    const hit = pool.get(choice.id);
    if (!hit?.standard) return [];
    return [
      {
        ...choice,
        rank,
        quality:
          choice.ratings.reduce((sum, value) => sum + value, 0) /
          Math.max(1, choice.ratings.length),
        place: hit.place,
        price: hit.standard.price_vnd,
        pinned: pins.includes(choice.id),
      },
    ];
  });
  const firstCount = Math.min(limit, candidates.length, Math.ceil((to - from) / 110));
  let overallBest: Route | undefined;
  for (let count = firstCount; count >= Math.max(3, pins.length); count--) {
    let routes: Route[] = [{ visits: [], spend: 0, score: 0, pinned: 0 }];
    for (let index = 0; index < count && routes.length; index++) {
      const next: Route[] = [];
      for (const route of routes) {
        const prev = route.visits.at(-1);
        for (const candidate of candidates) {
          const { id, price, place, pinned } = candidate;
          if (route.visits.some((v) => v.id === id) || route.spend + price > cap) continue;
          if (!pinned && count - index <= pins.length - route.pinned) continue;
          const gap = travel(prev?.id ?? trip.origin, id);
          const arrival = (prev?.end ?? from) + gap;
          const duration = place.typical_duration_min;
          const target = Math.max(
            from,
            index === count - 1
              ? to - duration
              : from + 5 * Math.round(((to - from - duration) * index) / (5 * (count - 1))),
          );
          const ideal = Math.max(arrival, target);
          const window = slot(trip, id, ideal, rain) ?? slot(trip, id, arrival, rain);
          if (!window) continue;
          const { start, end } = window;
          const wait = start - arrival;
          const dining = meal(place.category);
          const mealtime = mealPeriod(start);
          const newMeal =
            dining &&
            mealtime &&
            !route.visits.some((v) => meal(v.category) && mealPeriod(v.start) === mealtime);
          const repeat = route.visits.filter((v) => v.category === place.category).length;
          const score =
            route.score +
            candidate.quality * 2 -
            candidate.rank +
            (periodAt(start) === candidate.period ? 6 : 0) +
            (newMeal ? 55 : dining ? -30 : 0) +
            Math.min(end - start, 120) / 3 -
            repeat * 16 -
            gap / 2 -
            Math.abs(target - start) / 3 -
            Math.max(0, wait - 50) -
            (duration - (end - start)) / 4 -
            (index === count - 1 ? (to - end) * 2 : 0) +
            // Start with a pin when it is available near departure. A late
            // opening must not force the whole morning to stay empty.
            (pinned && index === 0 && start - from <= 45 ? 75 : 0);
          next.push({
            visits: [...route.visits, { id, start, end, category: place.category }],
            spend: route.spend + price,
            score,
            pinned: route.pinned + Number(pinned),
          });
        }
      }
      // Bound the search even with twelve candidates and a group of twelve.
      routes = next.sort((a, b) => b.score - a.score).slice(0, 96);
    }
    const best = routes.find((route) => route.pinned === pins.length);
    // Compare complete routes across stop counts. In a tie, retain the longer
    // route because the search visits larger counts first.
    if (best && (!overallBest || best.score > overallBest.score)) overallBest = best;
  }
  return overallBest?.visits;
}
