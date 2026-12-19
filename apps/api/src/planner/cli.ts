import { readFileSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { z } from "zod";
import { Run, propose, buildSchedule, toWire, type Model } from "./agent.js";
import { id, time } from "./catalog.js";
import { configuredModel, hourlyRain, inForecast, type GroqCall } from "./provider.js";

// The evaluator allows zero VND and an explicit null for an unset member cap.
const money = z.number().int().safe().nonnegative();
const request = z.object({
  id: z.string(),
  asOf: z.string().date(),
  dates: z.array(z.string().date()).nonempty(),
  startingPoint: id,
  hours: z.object({ from: time, to: time }),
  budget: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("individual"), amount: money }),
    z.object({
      kind: z.literal("group"),
      total: money,
      members: z.array(z.object({ id: z.string(), cap: money.nullish() })).nonempty(),
    }),
  ]),
  interests: z.record(z.array(z.string())),
});
const [dir, file, out, mode, ...extra] = process.argv.slice(2);
if (!dir || !file || !out || (mode !== undefined && mode !== "--require-model") || extra.length)
  throw new Error("Usage: pnpm agent DATA REQUESTS OUTPUT [--require-model]");
for (const name of ["plans", "tool-log", "audit"]) {
  if (existsSync(join(out, `${name}.jsonl`)))
    throw new Error("Use a new output folder to preserve the previous run.");
}
for (const name of ["places.json", "menu_items.json", "travel_time_matrix.json"]) {
  const pinned = readFileSync(new URL(`../../../../data/atp-data-export/${name}`, import.meta.url));
  if (!readFileSync(join(dir, name)).equals(pinned))
    throw new Error(`Expected product owner release 50d277c for ${name}`);
}
const weather = z
  .object({
    days: z.record(
      z.object({
        rain: hourlyRain,
        holiday: z.string().nullable(),
      }),
    ),
  })
  .parse(JSON.parse(readFileSync(join(dir, "weather.json"), "utf8")));
const calls: GroqCall[] = [];
let lastResponse = 0;
const rank = configuredModel((call) => {
  lastResponse = Date.now();
  calls.push(call);
  console.log(
    "Groq HTTP",
    call.status,
    ...(call.failure ? [call.failure] : []),
    "tokens",
    call.promptTokens + call.completionTokens,
    "remaining",
    call.remainingTokens,
    "of",
    call.tokenLimit,
  );
});
if (mode === "--require-model" && !rank)
  throw new Error("--require-model needs live server configuration. Check marking.env.");

// Pace one ranking at a time, including day two and repairs. The Run clock and
// abort signal cover both the quota wait and the provider's own retry delay.
const model: Model | undefined =
  rank &&
  (async (prompt, signal, relaxed) => {
    const last = calls.at(-1);
    if (last && last.tokenLimit > 0) {
      const reserve = Math.min(
        last.tokenLimit,
        Math.max(2000, last.promptTokens + last.completionTokens + 500),
      );
      const deficit = reserve + last.completionTokens - last.remainingTokens;
      const waitMs = Math.ceil((60000 * deficit) / last.tokenLimit) - (Date.now() - lastResponse);
      if (waitMs > 0) await pause(waitMs + 250, undefined, { signal });
    }
    return rank(prompt, signal, relaxed);
  });

mkdirSync(out, { recursive: true });
let completed = 0;
let warnings = 0;
let incomplete = false;
const writeRows = (name: string, rows: unknown[]) => {
  writeFileSync(
    join(out, `${name}.jsonl`),
    rows.map((row) => `${JSON.stringify(row)}\n`).join(""),
    {
      flag: completed === 0 ? "wx" : "a",
    },
  );
};
for (const line of readFileSync(file, "utf8")
  .split(/\r?\n/)
  .filter((s) => s.trim())) {
  const r = request.parse(JSON.parse(line));
  const group = r.budget.kind === "group" ? r.budget : null;
  const total = r.budget.kind === "individual" ? r.budget.amount : r.budget.total;
  const members = group?.members.map((m) => m.id) ?? ["me"];
  const caps = group?.members.map((m) => m.cap ?? total) ?? [total];
  const profiles = members.map((m) => r.interests[m] ?? []);
  const offset = calls.length;
  const run = new Run();
  const all: ReturnType<typeof toWire> = [];
  const spent = members.map(() => 0);
  for (const [index, date] of r.dates.entries()) {
    const remaining = r.dates.length - index;
    const day = weather.days[date];
    const trip = {
      date,
      holiday: day?.holiday ?? null,
      origin: r.startingPoint,
      start: r.hours.from,
      end: r.hours.to,
      budget: Math.floor((total - spent.reduce((a, b) => a + b, 0)) / remaining),
      caps: caps.map((cap) =>
        Math.floor((Math.min(...caps, cap) - Math.max(...spent)) / remaining),
      ),
    };
    const rain = inForecast(date, r.asOf) ? (day?.rain ?? {}) : null;
    const choices = await propose(run, trip, profiles, rain, model, members[0]);
    const fresh = choices.filter((p) => !all.some((s) => s.place === p.id));
    const { stops, report } = buildSchedule(
      run,
      trip,
      fresh,
      [],
      rain,
      members,
      // Profile and search are shared. For two days, each day has one
      // weather, menu, inter-stop leg, cost and validation call.
      r.dates.length === 1 ? undefined : r.dates.length === 2 ? 2 : 1,
    );
    all.push(...toWire(date, stops, members));
    report.perPerson.forEach((cost, i) => {
      spent[i] = (spent[i] ?? 0) + cost;
    });
  }
  const seconds = (Date.now() - run.started) / 1000;
  if (model && run.warning === "MODEL")
    throw new Error("Groq request failed. Stopping the batch without offline substitution.");
  writeRows(
    "tool-log",
    run.log.map((row) => ({ requestId: r.id, ...row })),
  );
  writeRows("audit", [
    {
      requestId: r.id,
      mode: model ? "groq" : "offline",
      ...(model ? { model: process.env.GROQ_MODEL, calls: calls.slice(offset) } : {}),
      warning: run.warning,
      prompts: run.prompts,
    },
  ]);
  writeRows("plans", [
    {
      requestId: r.id,
      stops: all,
      perPersonCost: Object.fromEntries(members.map((key, i) => [key, spent[i]])),
      toolCalls: run.log.length,
      seconds,
    },
  ]);
  completed++;
  if (run.warning) warnings++;
  if (!run.prompts.length) incomplete = true;
  if (model) console.log(r.id, run.warning || "OK", seconds, "s", all.length, "stops");
}
if (!completed) throw new Error("No evaluation requests supplied.");
console.log(completed, "requests", model ? "Groq" : "offline", warnings, "warnings");
if (model && (warnings || incomplete)) {
  console.error("Incomplete Groq run. Check warnings in audit.jsonl before scoring.");
  process.exitCode = 1;
}
