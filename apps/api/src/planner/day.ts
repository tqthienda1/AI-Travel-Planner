import {
  catalog,
  candidates,
  clock,
  menu,
  minutes,
  periods,
  rainError,
  travel,
  type Forecast,
  type Place,
  type Stop,
  type Trip,
} from "./catalog.js";
import type { Candidate } from "./agent.js";

export function dayLength(trip: Trip) {
  return minutes(trip.end) - minutes(trip.start);
}

export function slot(trip: Trip, key: string, arrival: number, rain: Forecast, compact = false) {
  const p = catalog.get(key);
  if (!p) return;
  const minimum = Math.min(30, p.typical_duration_min);
  return visitSlot(trip, p, arrival, rain, compact ? minimum : p.typical_duration_min, minimum);
}

function visitSlot(
  trip: Trip,
  p: Place,
  arrival: number,
  rain: Forecast,
  duration: number,
  minimum: number,
) {
  for (const [open, close] of periods(p, trip.date, trip.holiday)) {
    const until = Math.min(close, minutes(trip.end));
    let start = Math.max(open, arrival);
    while (start + minimum <= until) {
      const end = Math.min(start + duration, until);
      if (!rainError(p, start, end, rain)) return { start, end };
      start = (Math.floor(start / 60) + 1) * 60;
    }
  }
}

// Manual edits keep the exact order, items and dwell times. Only breaks are optional.
export function retimeStops(trip: Trip, stops: Stop[], rain: Forecast): Stop[] | undefined {
  for (const withBreaks of [true, false]) {
    let previous = trip.origin;
    let end = minutes(trip.start);
    const result: Stop[] = [];
    for (const stop of stops) {
      const place = catalog.get(stop.id);
      const duration = minutes(stop.end) - minutes(stop.start);
      if (!place || duration <= 0) return;
      const arrival = end + travel(previous, stop.id);
      const target = withBreaks && result.length ? Math.ceil((arrival + 5) / 5) * 5 : arrival;
      const preferred =
        target > arrival ? visitSlot(trip, place, target, rain, duration, duration) : undefined;
      const window =
        preferred?.start === target
          ? preferred
          : visitSlot(trip, place, arrival, rain, duration, duration);
      if (!window) break;
      result.push({ ...stop, start: clock(window.start), end: clock(window.end) });
      end = window.end;
      previous = stop.id;
    }
    if (result.length === stops.length) return result;
  }
}

// Search already needs a standard admission and the initial journey to filter candidates.
// Keep those exact values server-side for the confirmed route.
export function search(origin: string) {
  return new Map(
    candidates.map((place) => [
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

type Visit = { id: string; start: number; end: number; category: string; legMinutes: number };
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

// Bound each search depth. Preserve some early and low-cost alternatives in
// addition to the highest scores so an expensive first stop can't crowd them out.
function shortlist(routes: Route[], flexible: boolean) {
  routes.sort((a, b) => b.score - a.score);
  if (!flexible || routes.length <= 96) return routes.slice(0, 96);
  const earliest = routes
    .slice()
    .sort((a, b) => (a.visits.at(-1)?.end ?? 0) - (b.visits.at(-1)?.end ?? 0));
  const cheapest = routes.slice().sort((a, b) => a.spend - b.spend);
  const keep = new Set([
    ...routes.slice(0, 64),
    ...earliest.slice(0, 16),
    ...cheapest.slice(0, 16),
  ]);
  return routes.filter((route) => keep.has(route));
}

// Requests without a preference retain the full-window contract used by the CLI.
// New plans work forward from actual arrival, rounding a short break to five minutes.
function visitWindow(
  trip: Trip,
  id: string,
  arrival: number,
  target: number,
  rain: Forecast,
  duration: number,
) {
  if (target <= arrival) return slot(trip, id, arrival, rain);
  const preferred = slot(trip, id, target, rain);
  // A break must not push a visit past closing, into rain or into a later session.
  if (
    preferred &&
    (trip.stopCount === undefined ||
      (preferred.start === target && preferred.end - preferred.start === duration))
  )
    return preferred;
  return slot(trip, id, arrival, rain);
}

// Compare alternative orders before acquiring the selected legs and validating.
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
  const flexible = trip.stopCount !== undefined;
  const fixed = typeof trip.stopCount === "number";
  const maxCount = Math.min(
    limit,
    candidates.length,
    typeof trip.stopCount === "number" ? trip.stopCount : limit,
  );
  const firstCount = flexible ? maxCount : Math.min(maxCount, Math.ceil((to - from) / 110));
  let overallBest: Route | undefined;
  for (let count = firstCount; count >= Math.max(flexible ? 1 : 3, pins.length); count--) {
    // With automatic sizing, only sacrifice breaks if no route covers all pins.
    const pinsOnly = trip.stopCount === "auto" && count === pins.length && !overallBest;
    for (const buffer of (fixed || pinsOnly) && count > 1 ? [5, 0] : [5]) {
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
            const target = flexible
              ? prev && buffer
                ? Math.ceil((arrival + buffer) / 5) * 5
                : arrival
              : Math.max(
                  from,
                  index === count - 1
                    ? to - duration
                    : from + 5 * Math.round(((to - from - duration) * index) / (5 * (count - 1))),
                );
            const window = visitWindow(trip, id, arrival, target, rain, duration);
            if (!window) continue;
            const { start, end } = window;
            const wait = start - arrival;
            const dining = meal(place.category);
            const mealtime = mealPeriod(start);
            const newMeal =
              dining &&
              mealtime &&
              !route.visits.some((v) => meal(v.category) && mealPeriod(v.start) === mealtime);
            // A later food stop can be another meal or a snack. Avoid back-to-back meals.
            const repeat = route.visits.filter((v) =>
              flexible && dining
                ? meal(v.category) && start - v.end < 150
                : v.category === place.category,
            ).length;
            const mealScore = newMeal
              ? 55
              : flexible && place.category === "street_food"
                ? -8
                : -30;
            const score =
              route.score +
              candidate.quality * 2 -
              candidate.rank +
              (periodAt(start) === candidate.period ? 6 : 0) +
              (dining ? mealScore : 0) +
              Math.min(end - start, 120) / 3 -
              repeat * 16 -
              gap / 2 -
              (flexible
                ? Math.max(0, wait - 10) * 2
                : Math.abs(target - start) / 3 + Math.max(0, wait - 50)) -
              (duration - (end - start)) / 4 -
              (!flexible && index === count - 1 ? (to - end) * 2 : 0) +
              // Start with a pin when it is available near departure. A late
              // opening must not force the whole morning to stay empty.
              (pinned && index === 0 && start - from <= 45 ? 75 : 0);
            next.push({
              visits: [
                ...route.visits,
                { id, start, end, category: place.category, legMinutes: gap },
              ],
              spend: route.spend + price,
              score,
              pinned: route.pinned + Number(pinned),
            });
          }
        }
        routes = shortlist(next, flexible);
      }
      const best = routes.find((route) => route.pinned === pins.length);
      if ((fixed || pinsOnly) && best) return best.visits;
      // Compare complete routes across stop counts. In a tie, retain the longer
      // route because the search visits larger counts first.
      if (best && (!overallBest || best.score > overallBest.score)) overallBest = best;
    }
  }
  return overallBest?.visits;
}
