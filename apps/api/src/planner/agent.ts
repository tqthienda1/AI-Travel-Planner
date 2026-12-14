import { z } from "zod";
import { holidayHours } from "@ai-travel-planner/shared";
import {
  catalog,
  clock,
  computeCost,
  id,
  menu,
  minutes,
  periods,
  rainError,
  travel,
  validatePlan,
  type Forecast,
  type Place,
  type Stop,
  type Trip,
} from "./catalog.js";

const wireStop = z
  .object({
    date: z.string().date(),
    place: id,
    start: z.string(),
    end: z.string(),
    items: z.array(z.object({ item: z.string(), for: z.array(z.string()) }).strict()),
  })
  .strict();
const planArgs = z.object({ stops: z.array(wireStop) }).strict();
const tools = {
  get_profile: z.object({ member: z.string().min(1) }).strict(),
  search_places: z.object({}).strict(),
  get_menu: z.object({ place: id }).strict(),
  get_travel_time: z.object({ from: id, to: id }).strict(),
  get_weather: z.object({ date: z.string().date() }).strict(),
  compute_cost: planArgs,
  validate_plan: planArgs,
};
export class Run {
  profiles?: string[][];
  pool?: Place[];
  log: { tool: keyof typeof tools; args: unknown; seq: number }[] = [];
  warning = "";
  started = Date.now();
  prompts: Prompt[] = [];
  repairs = 0;
  remaining() {
    return 90000 - (Date.now() - this.started);
  }
  tool<T>(tool: keyof typeof tools, args: unknown, read: () => T) {
    if (this.warning) return;
    if (this.remaining() <= 0) {
      this.warning = "TIME";
      return;
    }
    if (this.log.length >= 12) {
      this.warning = "TOOLS";
      return;
    }
    this.log.push({ tool, args, seq: this.log.length + 1 });
    if (!tools[tool].safeParse(args).success) return;
    return read();
  }
}
type Prompt = {
  places: {
    id: string;
    category: string;
    district: string;
    interests: string[];
    period: string;
    holidayHours?: ReturnType<typeof holidayHours>;
  }[];
  interests: string[][];
};
export type Model = (prompt: Prompt, signal: AbortSignal) => Promise<unknown>;
export async function runModel(run: Run, model: Model, prompt: Prompt) {
  const ctrl = new AbortController();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  if (run.remaining() <= 0) {
    run.warning = "TIME";
    return;
  }
  try {
    run.prompts.push(prompt);
    return await Promise.race([
      model(prompt, ctrl.signal),
      new Promise<undefined>((resolve) => {
        timeout = setTimeout(() => {
          run.warning = "TIME";
          ctrl.abort();
          resolve(undefined);
        }, run.remaining());
      }),
    ]);
  } catch {
    run.warning ||= "MODEL";
    return;
  } finally {
    clearTimeout(timeout);
  }
}
const ranking = z
  .object({
    scores: z
      .array(
        z
          .object({
            id,
            ratings: z.array(z.number().int().min(0).max(10)),
            reason: z.string().min(1).max(250),
            period: z.enum(["morning", "afternoon", "evening"]),
          })
          .strict(),
      )
      .min(8)
      .max(12),
  })
  .strict();
export type Candidate = z.infer<typeof ranking>["scores"][number];
function slot(trip: Trip, key: string, arrival: number, rain: Forecast) {
  const p = catalog.get(key);
  if (!p) return;
  for (const [open, close] of periods(p, trip.date, trip.holiday)) {
    const until = Math.min(close, minutes(trip.end));
    const minimum = Math.min(30, p.typical_duration_min);
    let start = Math.max(open, arrival);
    while (start + minimum <= until) {
      const end = Math.min(start + p.typical_duration_min, until);
      if (!rainError(p, start, end, rain)) return { start, end };
      // Rain and missing data change only at hour boundaries.
      start = (Math.floor(start / 60) + 1) * 60;
    }
  }
}
export async function propose(
  run: Run,
  trip: Trip,
  profiles: string[][],
  forecast: Forecast,
  model?: Model,
  member = "me",
) {
  run.profiles ??=
    run.tool("get_profile", { member }, () =>
      profiles.map((row) =>
        row.filter((tag) => [...catalog.values()].some((p) => p.interests.includes(tag))),
      ),
    ) ?? [];
  const interests = run.profiles;
  const weather = run.tool("get_weather", { date: trip.date }, () => ({
    rain: forecast,
    holiday: trip.holiday,
  }));
  if (!weather) return [];
  run.pool ??= run.tool("search_places", {}, () => [...catalog.values()]) ?? [];
  const choices = run.pool
    .flatMap((p) => {
      const distance = travel(trip.origin, p.id);
      const window = slot(trip, p.id, minutes(trip.start) + distance, weather.rain);
      const standard = menu(p.id)[0];
      if (!window || p.ticket_price_vnd == null || !standard) return [];
      // Filter unaffordable standard admissions before spending the per-day call budget.
      if (standard.price_vnd > Math.min(...trip.caps, trip.budget / trip.caps.length)) return [];
      const ratings = interests.map((row) => (row.some((t) => p.interests.includes(t)) ? 9 : 5));
      const period = window.start < 720 ? "morning" : window.start < 1020 ? "afternoon" : "evening";
      const score =
        ratings.reduce((a, b) => a + b, 0) -
        distance / 10 -
        (window.start - minutes(trip.start)) / 80;
      return [
        {
          id: p.id,
          ratings,
          period,
          score,
          reason: `${p.category_vi} · ${p.district}`,
          category: p.category,
          district: p.district,
          interests: p.interests,
        },
      ];
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 20);
  const fallback = choices.slice(0, 10).map(({ id, ratings, reason, period }) => ({
    id,
    ratings,
    reason,
    period: period as Candidate["period"],
  }));
  if (!model || run.warning || choices.length < 8) return fallback;
  const prompt: Prompt = {
    interests,
    places: choices.map(({ id, category, district, interests, period }) => ({
      id,
      category,
      district,
      interests,
      period,
      ...(weather.holiday ? { holidayHours: holidayHours(id, trip.date, weather.holiday) } : {}),
    })),
  };
  while (!run.warning) {
    const output = ranking.safeParse(await runModel(run, model, prompt));
    if (output.success) {
      const rows = output.data.scores;
      if (
        new Set(rows.map((row) => row.id)).size === rows.length &&
        rows.every(
          (row) => choices.some((p) => p.id === row.id) && row.ratings.length === profiles.length,
        )
      )
        return rows;
    }
    if (run.repairs >= 2) {
      run.warning ||= "REPAIRS";
      break;
    }
    if (!run.warning) run.repairs++;
  }
  return fallback;
}
export function toWire(date: string, stops: Stop[], members: string[]) {
  return stops.map((s) => ({
    date,
    place: s.id,
    start: s.start,
    end: s.end,
    items: s.items.map((item, i) => ({ item, for: [members[i] ?? "me"] })),
  }));
}
export function buildSchedule(
  run: Run,
  trip: Trip,
  choices: Candidate[],
  pins: string[],
  rain: Forecast,
  members = trip.caps.map((_, i) => String(i)),
  limit = 3,
) {
  const stops: Stop[] = [];
  let prev = trip.origin;
  let at = minutes(trip.start);
  const ordered = [...choices].sort(
    (a, b) => Number(pins.includes(b.id)) - Number(pins.includes(a.id)),
  );
  for (const p of ordered) {
    if (stops.length >= limit || run.warning) break;
    const window = slot(trip, p.id, at + travel(prev, p.id), rain);
    if (!window) continue;
    if (run.log.length + 4 > 12) break;
    const gap = run.tool("get_travel_time", { from: prev, to: p.id }, () => travel(prev, p.id));
    const entries = run.tool("get_menu", { place: p.id }, () => menu(p.id));
    if (!entries || gap === undefined) break;
    const item = entries[0];
    if (!item) continue;
    const stop = {
      id: p.id,
      start: clock(window.start),
      end: clock(window.end),
      items: members.map(() => item.item_id),
    };
    // Prefer a standard ticket. Never silently select a discounted child ticket.
    if (
      !pins.includes(p.id) &&
      computeCost([...stops, stop], members.length).perPerson.some(
        (n) => n > Math.min(...trip.caps, trip.budget / members.length),
      )
    )
      continue;
    stops.push(stop);
    at = window.end;
    prev = p.id;
  }
  const args = { stops: toWire(trip.date, stops, members) };
  const cost = run.tool("compute_cost", args, () => computeCost(stops, members.length));
  const report =
    run.tool("validate_plan", args, () => validatePlan(trip, stops, rain, cost)) ??
    validatePlan(trip, stops, rain);
  if (pins.some((pin) => !stops.some((s) => s.id === pin))) report.errors.push("PIN");
  return { stops, report };
}
