import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { buildSchedule, propose, Run } from "../src/planner/agent.js";

type Wire = { place: string; date: string; items: { item: string }[] };
type Plan = { requestId: string; stops: Wire[]; toolCalls: number };
type Call = {
  requestId: string;
  tool: string;
  seq: number;
  args: { from?: string; to?: string; place?: string; stops?: Wire[] };
};
const root = fileURLToPath(new URL("../../../", import.meta.url));

it("keeps a checked single visit instead of exceeding the day allocation", async () => {
  const run = new Run();
  const trip = {
    date: "2026-12-14",
    origin: "p014",
    start: "08:00",
    end: "17:00",
    budget: 120000,
    caps: [90000, 60000],
  };
  const choices = await propose(run, trip, [["history"], ["history"]], null);
  const pair = choices.filter((c) => c.id === "p001" || c.id === "p004");
  expect(pair).toHaveLength(2);
  const result = buildSchedule(run, trip, pair, [], null, ["a", "b"], 2);
  expect(result.stops).toHaveLength(1);
  expect(result.report).toMatchObject({ errors: [], total: 120000, perPerson: [60000, 60000] });
  expect(run.log.map((c) => c.tool)).toEqual([
    "get_profile",
    "get_weather",
    "search_places",
    "get_menu",
    "compute_cost",
    "validate_plan",
  ]);
  expect(run.warning).toBe("");
});

it("spreads two-day CLI requests over distinct visits within one logged budget", () => {
  const out = mkdtempSync(join(tmpdir(), "planner-pair-"));
  function rows<T>(path: string): T[] {
    return readFileSync(path, "utf8")
      .trim()
      .split(/\r?\n/)
      .map((row) => JSON.parse(row));
  }
  try {
    const data = join(root, "data/atp-data-export");
    const file = join(root, "data/travel-eval/dev-set/requests.jsonl");
    const requests = rows<{ id: string; dates: string[] }>(file).filter(
      (r) => r.dates.length === 2,
    );
    expect(requests.length).toBeGreaterThan(0);
    execFileSync(
      process.execPath,
      [
        "--import",
        "data:text/javascript,globalThis.fetch=()=>process.exit(99)",
        "--import",
        "tsx",
        "apps/api/src/planner/cli.ts",
        data,
        file,
        out,
      ],
      { cwd: root, env: { ...process.env, NODE_ENV: "test", ATP_LIVE_MODEL: "0" } },
    );
    const plans = rows<Plan>(join(out, "plans.jsonl"));
    const tools = rows<Call>(join(out, "tool-log.jsonl"));
    const audit = rows<{ requestId: string; warning: string }>(join(out, "audit.jsonl"));
    for (const request of requests) {
      const plan = plans.find((p) => p.requestId === request.id);
      if (!plan) throw new Error("Missing plan");
      const calls = tools.filter((c) => c.requestId === request.id);
      expect(calls).toHaveLength(plan.toolCalls);
      expect(calls.length).toBeLessThanOrEqual(12);
      expect(calls.map((c) => c.seq)).toEqual(calls.map((_, i) => i + 1));
      expect(audit.find((a) => a.requestId === request.id)?.warning).toBe("");
      expect(new Set(plan.stops.map((s) => s.place)).size).toBe(plan.stops.length);
      for (const date of request.dates) {
        const visits = plan.stops.filter((s) => s.date === date);
        expect(visits.length).toBeGreaterThanOrEqual(2);
        expect(calls).toContainEqual(
          expect.objectContaining({
            tool: "get_travel_time",
            args: { from: visits[0]?.place, to: visits[1]?.place },
          }),
        );
        expect(
          calls.some((c) => c.tool === "get_menu" && visits.some((v) => v.place === c.args.place)),
        ).toBe(true);
        for (const tool of ["compute_cost", "validate_plan"]) {
          expect(
            calls.find((c) => c.tool === tool && c.args.stops?.[0]?.date === date)?.args.stops,
          ).toEqual(visits);
        }
      }
    }
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}, 20000);
