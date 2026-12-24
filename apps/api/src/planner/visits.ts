import { z } from "zod";
import { catalog, id } from "./catalog.js";
const place = id.refine((key) => catalog.has(key));
export const visitRequest = z.union([
  z.object({}).strict(),
  z.object({ place, wish: z.boolean() }).strict(),
  z.object({ place, checkIn: z.literal(true) }).strict(),
  z.object({ place, stars: z.number().int().min(1).max(5) }).strict(),
]);
export type Visit = { place: string; wish: boolean; visited: boolean; stars: number | null };
export type VisitRequest = z.infer<typeof visitRequest>;
export function updateVisits(rows: Visit[], request: VisitRequest) {
  if (!("place" in request)) return rows;
  const entry = rows.find((row) => row.place === request.place) ?? {
    place: request.place,
    wish: false,
    visited: false,
    stars: null,
  };
  if ("stars" in request) {
    if (!entry.visited) return null;
    entry.stars = request.stars;
  } else if ("checkIn" in request) {
    entry.visited = true;
    entry.wish = false;
  } else entry.wish = request.wish;
  return [
    ...rows.filter((row) => row.place !== entry.place),
    ...(entry.wish || entry.visited ? [entry] : []),
  ];
}
