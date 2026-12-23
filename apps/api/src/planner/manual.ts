import {
  catalog,
  clock,
  menu,
  minutes,
  periods,
  rainError,
  type Forecast,
  type Trip,
} from "./catalog.js";
import { retimeStops } from "./day.js";

// Manual mode has no ranking or shortlist. Show all usable opening windows in the trip.
export function manualPlaces(trip: Trip, rain: Forecast) {
  return [...catalog.values()].flatMap((place) => {
    if (place.ticket_price_vnd == null || !menu(place.id).length) return [];
    const hours = periods(place, trip.date, trip.holiday).flatMap(([open, close]) => {
      const from = Math.max(open, minutes(trip.start));
      const to = Math.min(close, minutes(trip.end));
      const windows: string[] = [];
      let start: number | undefined;
      for (let at = from; at < to; ) {
        const end = Math.min(to, (Math.floor(at / 60) + 1) * 60);
        if (!rainError(place, at, end, rain)) {
          start ??= at;
        } else if (start !== undefined) {
          windows.push(`${clock(start)}–${clock(at)}`);
          start = undefined;
        }
        at = end;
      }
      if (start !== undefined) windows.push(`${clock(start)}–${clock(to)}`);
      return windows;
    });
    return hours.length ? [{ id: place.id, hours: hours.join(", ") }] : [];
  });
}

// Keep every selected stop in the user's order. Seed editable visit times and tickets only.
export function manualStops(trip: Trip, places: string[], rain: Forecast) {
  const stops = places.map((id) => ({
    id,
    start: "00:00",
    end: clock(catalog.get(id)?.typical_duration_min ?? 30),
    items: trip.caps.map(() => menu(id)[0]?.item_id ?? ""),
  }));
  for (const duration of [undefined, 30, 15, 5, 1]) {
    const result = retimeStops(
      trip,
      duration
        ? stops.map((s) => ({ ...s, end: clock(Math.min(duration, minutes(s.end))) }))
        : stops,
      rain,
    );
    if (result) return result;
  }
}
