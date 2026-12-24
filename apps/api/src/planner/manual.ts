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
  type Trip,
} from "./catalog.js";
import { retimeStops } from "./day.js";

// A default for seeding a visit, not a new rule for user-edited times at Save.
const minimumVisit = 15;

// Manual mode has no ranking or shortlist. Show all usable opening windows in the trip.
export function manualPlaces(trip: Trip, rain: Forecast) {
  return candidates.flatMap((place) => {
    if (place.ticket_price_vnd == null || !menu(place.id).length) return [];
    const hours = periods(place, trip.date, trip.holiday).flatMap(([open, close]) => {
      const from = Math.max(open, minutes(trip.start) + travel(trip.origin, place.id));
      const to = Math.min(close, minutes(trip.end));
      const windows: string[] = [];
      const addWindow = (start: number, end: number) => {
        if (end - start >= minimumVisit) windows.push(`${clock(start)}–${clock(end)}`);
      };
      let start: number | undefined;
      for (let at = from; at < to; ) {
        const end = Math.min(to, (Math.floor(at / 60) + 1) * 60);
        if (!rainError(place, at, end, rain)) {
          start ??= at;
        } else if (start !== undefined) {
          addWindow(start, at);
          start = undefined;
        }
        at = end;
      }
      if (start !== undefined) addWindow(start, to);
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
  for (const duration of [undefined, 30, minimumVisit]) {
    const result = retimeStops(
      trip,
      duration
        ? stops.map((s) => ({ ...s, end: clock(Math.min(duration, minutes(s.end))) }))
        : stops,
      rain,
    );
    if (result) return { stops: result, shortened: duration !== undefined };
  }
}

// If the order would fit on a dry day, name the weather rule blocking it.
export function manualConflict(trip: Trip, places: string[], rain: Forecast) {
  const dry = rain && manualStops(trip, places, null);
  if (dry) {
    for (const stop of dry.stops) {
      const place = catalog.get(stop.id);
      const error = place && rainError(place, minutes(stop.start), minutes(stop.end), rain);
      if (error) return error;
    }
  }
  return "MANUAL_ORDER";
}
