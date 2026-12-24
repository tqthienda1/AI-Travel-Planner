import { z } from "zod";
import { holidayHours, MAX_STOPS } from "@ai-travel-planner/shared";
import { dayLength, dayOptions, dayPair, dayRoute, meal, search, slot, type Pool } from "./day.js";
import {
  catalog,
  clock,
  computeCost,
  id,
  menu,
  minutes,
  periods,
  travel,
  validatePlan,
  type Forecast,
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
  pool?: Pool;
  log: { tool: keyof typeof tools; args: unknown; seq: number }[] = [];
  warning = "";
  started = Date.now();
  prompts: Prompt[] = [];
  repairs = 0;
  protected lastToolValid = true;
  remaining() {
    return 90000 - (Date.now() - this.started);
  }
  get toolsLeft() {
    return 12 - this.log.length;
  }
  active(required = 0) {
    if (this.remaining() <= 0) this.warning ||= "TIME";
    if (required > this.toolsLeft) this.warning ||= "TOOLS";
    return !this.warning;
  }
  beginRepair(required = 0) {
    if (!this.active(required)) return false;
    if (this.repairs >= 2) {
      this.warning = "REPAIRS";
      return false;
    }
    this.repairs++;
    return true;
  }
  tool<T>(tool: keyof typeof tools, args: unknown, read: () => T) {
    if (!this.active(1)) {
      this.lastToolValid = false;
      return;
    }
    if (typeof tool !== "string" || !Object.hasOwn(tools, tool)) {
      this.lastToolValid = false;
      this.warning = "SCHEMA";
      return;
    }
    this.log.push({ tool, args, seq: this.log.length + 1 });
    const valid = tools[tool].safeParse(args).success;
    this.lastToolValid = valid;
    if (!valid) return;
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
export type Model = (prompt: Prompt, signal: AbortSignal, relaxed?: boolean) => Promise<unknown>;
export async function runModel(run: Run, model: Model, prompt: Prompt, relaxed = false) {
  const ctrl = new AbortController();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  if (!run.active()) return;
  try {
    run.prompts.push(prompt);
    const output = await Promise.race([
      model(prompt, ctrl.signal, relaxed),
      new Promise<undefined>((resolve) => {
        timeout = setTimeout(() => {
          run.warning = "TIME";
          ctrl.abort();
          resolve(undefined);
        }, run.remaining());
      }),
    ]);
    // A late response may resolve before an overdue timer runs.
    if (run.active()) return output;
  } catch {
    if (run.active()) run.warning = "MODEL";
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
  run.pool ??= run.tool("search_places", {}, () => search(trip.origin)) ?? new Map();
  const target = typeof trip.stopCount === "number" ? trip.stopCount : undefined;
  // For dense itineraries, favor visits that leave time and money for the rest
  // of the day. These are ranking preferences, never substitutes for validation.
  const dense = target !== undefined && target >= 8;
  const ceiling = Math.min(...trip.caps, trip.budget / trip.caps.length);
  // Allow roughly 12 minutes for travel and a break when comparing candidates.
  const minutesPerVisit = dense ? dayLength(trip) / target - 12 : Number.POSITIVE_INFINITY;
  const pricePerVisit = dense ? ceiling / target : Number.POSITIVE_INFINITY;
  const ranked = [...run.pool.values()]
    .flatMap(({ place: p, distance, standard }) => {
      const window = slot(trip, p.id, minutes(trip.start) + distance, weather.rain);
      if (!window || p.ticket_price_vnd == null || !standard) return [];
      // Filter unaffordable standard admissions before spending the per-day call budget.
      if (standard.price_vnd > ceiling) return [];
      const ratings = interests.map((row) => (row.some((t) => p.interests.includes(t)) ? 9 : 5));
      const period = window.start < 720 ? "morning" : window.start < 1020 ? "afternoon" : "evening";
      const score =
        ratings.reduce((a, b) => a + b, 0) -
        distance / 10 -
        (window.start - minutes(trip.start)) / 80 -
        Math.max(0, p.typical_duration_min - minutesPerVisit) / 3 -
        4 * Math.max(0, standard.price_vnd / pricePerVisit - 1);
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
    .sort((a, b) => b.score - a.score);
  const longDay = dayLength(trip) >= 480;
  const fullList = longDay || dense || trip.stopCount === "auto";
  const choices = longDay
    ? dayOptions(trip, ranked, run.pool, weather.rain)
    : ranked.slice(0, fullList ? MAX_STOPS : 20);
  const fallback = choices
    .slice(0, fullList ? MAX_STOPS : 10)
    .map(({ id, ratings, reason, period }) => ({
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
  let relaxed = false;
  while (!run.warning) {
    const raw = await runModel(run, model, prompt, relaxed);
    if (raw === undefined && !run.warning) relaxed = true;
    const output = ranking.safeParse(raw);
    if (output.success) {
      const rows = output.data.scores;
      if (
        rows.length >= Math.min(target ?? 8, choices.length) &&
        new Set(rows.map((row) => row.id)).size === rows.length &&
        rows.every(
          (row) => choices.some((p) => p.id === row.id) && row.ratings.length === profiles.length,
        )
      )
        return rows;
    }
    if (!run.beginRepair()) break;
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
type Draft = { stops: Stop[]; report: ReturnType<typeof validatePlan> };
// Keep each validator report attached to the exact stops that produced it.
// An incomplete selection is useful for review, but PIN still blocks confirmation.
function preferDraft(candidate: Draft, best: Draft, pins: string[]) {
  if (!candidate.report.errors.length) return true;
  if (!candidate.stops.length) return false;
  if (!best.stops.length) return true;
  if (candidate.report.errors.length !== best.report.errors.length)
    return candidate.report.errors.length < best.report.errors.length;
  const pinned = (draft: Draft) => draft.stops.filter((s) => pins.includes(s.id)).length;
  if (pinned(candidate) !== pinned(best)) return pinned(candidate) > pinned(best);
  if (candidate.stops.length !== best.stops.length)
    return candidate.stops.length > best.stops.length;
  return candidate.report.total < best.report.total;
}

type Menu = ReturnType<typeof menu>;

function selectItem(entries: Menu, cheaper: boolean) {
  const first = entries[0];
  // Never substitute a concession ticket, fee or unrelated item for admission.
  if (!cheaper || !first || (first.kind !== "food" && first.kind !== "drink")) return first;
  return entries.reduce(
    (best, item) => (item.kind === first.kind && item.price_vnd < best.price_vnd ? item : best),
    first,
  );
}

export function buildSchedule(
  run: Run,
  trip: Trip,
  choices: Candidate[],
  pins: string[],
  rain: Forecast,
  members = trip.caps.map((_, i) => String(i)),
  limit = typeof trip.stopCount === "number"
    ? trip.stopCount
    : trip.stopCount === "auto" || dayLength(trip) >= 480
      ? MAX_STOPS
      : 3,
): Draft {
  // Restrict all attempts to the caller's selection. Only the server repairs the
  // schedule: it never sends caps, money, member IDs or validator details to Groq.
  const required = choices.filter((p) => pins.includes(p.id));
  const optional = choices.filter((p) => !pins.includes(p.id));
  const menus = new Map<string, Menu>();
  const legs = new Map<string, number>();
  const ceiling = Math.min(...trip.caps, trip.budget / members.length);
  const pool = run.pool;
  const pairing = trip.stopCount === undefined && limit === 2 && !pins.length;
  const searchRoute = trip.stopCount !== undefined || (limit > 3 && choices.length > pins.length);
  const planned =
    pool && pairing && run.active()
      ? dayPair(trip, choices, rain, pool)
      : pool && searchRoute && run.active()
        ? dayRoute(
            trip,
            choices,
            pins,
            rain,
            pool,
            trip.stopCount === undefined ? Math.min(limit, run.toolsLeft - 2) : limit,
          )
        : undefined;
  if (planned && pool) {
    // Search supplies the first leg and standard items. For web trips the route
    // search already measured each directed edge. Reuse only those exact pairs
    // and check the longest inter-stop leg separately with get_travel_time.
    const first = planned[0];
    const initial = first && pool.get(first.id);
    if (first && initial) legs.set(`${trip.origin}:${first.id}`, initial.distance);
    let travelCalls = planned.length - 1;
    if (trip.stopCount !== undefined && planned.length > 1) {
      const edges = planned.flatMap((visit, index) => {
        const previous = planned[index - 1];
        if (!previous || !("legMinutes" in visit)) return [];
        return [{ from: previous.id, to: visit.id, minutes: visit.legMinutes }];
      });
      edges.sort((a, b) => b.minutes - a.minutes);
      for (const edge of edges.slice(1)) legs.set(`${edge.from}:${edge.to}`, edge.minutes);
      travelCalls = 1;
    }
    // Leave enough room for the actual travel lookup, cost and final validation.
    const menuBudget = pairing ? 1 : Math.max(0, run.toolsLeft - travelCalls - 2);
    const food = planned.filter((visit) => meal(visit.category));
    const detailed = (food.length ? food : planned.slice(0, 1)).slice(0, menuBudget);
    for (const visit of planned) {
      const item = pool.get(visit.id)?.standard;
      if (item && !detailed.includes(visit)) menus.set(visit.id, [item]);
    }
  }
  let best: Draft | undefined;
  let compact = false;
  let cheaper = false;

  while (run.active()) {
    const stops: Stop[] = [];
    let prev = trip.origin;
    let at = minutes(trip.start);
    let spent = 0;
    let skippedForBudget = false;
    let pinBlocked = false;
    let earlierPin: string | undefined;
    // validate_plan computes fresh costs itself on retries. The initial pass also
    // calls compute_cost explicitly, as in the original seven-tool flow.
    const reserve = best ? 1 : 2;
    const order =
      !best && planned ? planned : best && required.length ? required : [...required, ...optional];
    for (const visit of order) {
      const { id } = visit;
      if (stops.length >= limit || !run.active()) break;
      const pinned = pins.includes(id);
      const leg = `${prev}:${id}`;
      if ((pairing || (planned && trip.stopCount !== undefined)) && !legs.has(leg)) {
        if (run.toolsLeft < reserve + 1 + Number(!menus.has(id))) break;
        const value = run.tool("get_travel_time", { from: prev, to: id }, () => travel(prev, id));
        if (value === undefined) break;
        legs.set(leg, value);
      }
      const gap = legs.get(leg) ?? travel(prev, id);
      const window = slot(
        trip,
        id,
        "start" in visit ? Math.max(visit.start, at + gap) : at + gap,
        rain,
        compact,
      );
      if (!window) {
        if (pinned) break;
        continue;
      }
      // If a later pin closes before this visit can even begin, validate the
      // partial draft now. Spending two more lookups could prevent a repair.
      if (pinned && !planned) {
        earlierPin = required.slice(stops.length + 1).find((pin) => {
          const place = catalog.get(pin.id);
          const hours = place ? periods(place, trip.date, trip.holiday) : [];
          return hours.length > 0 && hours.every(([, end]) => end <= window.start);
        })?.id;
        if (earlierPin) break;
      }
      // Reuse only identical lookups within this build. Reserve a validator call
      // before acquiring any new leg/menu, even when an attempt did not fit.
      const needed = reserve + Number(!legs.has(leg)) + Number(!menus.has(id));
      if (run.toolsLeft < needed) {
        // Spend the reserved calls on an existing prefix before reporting a
        // blocked pin. A warning prevents every subsequent tool call.
        if (!stops.length && (pinned || !skippedForBudget)) run.warning = "TOOLS";
        pinBlocked = pinned;
        break;
      }
      if (!legs.has(leg)) {
        const value = run.tool("get_travel_time", { from: prev, to: id }, () => gap);
        if (value === undefined) break;
        legs.set(leg, value);
      }
      const entries = menus.get(id) ?? run.tool("get_menu", { place: id }, () => menu(id));
      if (!entries) break;
      menus.set(id, entries);
      const item = selectItem(entries, cheaper);
      if (!item) continue;
      if (!pinned && spent + item.price_vnd > ceiling) {
        skippedForBudget = true;
        continue;
      }
      stops.push({
        id,
        start: clock(window.start),
        end: clock(window.end),
        items: members.map(() => item.item_id),
      });
      spent += item.price_vnd;
      at = window.end;
      prev = id;
      if (spent > ceiling) break;
    }
    if (!run.active(reserve)) break;
    const args = { stops: toWire(trip.date, stops, members) };
    const cost = best
      ? undefined
      : run.tool("compute_cost", args, () => computeCost(stops, members.length));
    const report = run.tool("validate_plan", args, () => validatePlan(trip, stops, rain, cost));
    if (!report) {
      run.warning ||= "SCHEMA";
      break;
    }
    const missing = pins.filter((pin) => !stops.some((s) => s.id === pin));
    if (missing.length) report.errors.push("PIN");
    const checked = { stops, report };
    if (!best || preferDraft(checked, best, pins)) best = checked;
    if (pinBlocked) run.warning ||= "TOOLS";
    if (!run.active() || !report.errors.length || !run.beginRepair(1)) break;

    if (earlierPin)
      required.sort((a, b) => Number(b.id === earlierPin) - Number(a.id === earlierPin));
    else if (compact && missing.length)
      required.sort((a, b) => Number(missing.includes(b.id)) - Number(missing.includes(a.id)));
    compact ||= report.errors.some(
      (e) =>
        ["PIN", "HOURS", "TRAVEL", "RAIN", "FORECAST"].includes(e) ||
        (e === "EMPTY" && !skippedForBudget),
    );
    cheaper ||= report.errors.some(
      (e) => e === "CAP" || e === "TOTAL" || (e === "EMPTY" && skippedForBudget),
    );
  }
  // Never run unlogged validation after a limit. Only return a checked draft.
  return (
    best ?? {
      stops: [],
      report: { errors: [run.warning || "SCHEMA"], legs: [], costs: [], perPerson: [], total: 0 },
    }
  );
}
