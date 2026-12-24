import { afterEach, expect, it, vi } from "vitest";
import { buildApp } from "../src/app.js";
import * as provider from "../src/planner/provider.js";
import { WebRun } from "../src/planner/trace.js";

const trip = {
  origin: "p001",
  date: "2035-12-18",
  start: "08:00",
  end: "12:00",
  budget: 600000,
  interests: ["history", "Example Person", "private@example.test"],
};

const header = "x-planner-run-id";
const TRACE_KEYS = new Set([
  "event",
  "runId",
  "mode",
  "openedAtMs",
  "edits",
  "stage",
  "status",
  "outcome",
  "durationMs",
  "elapsedMs",
  "steps",
  "toolCalls",
  "repairs",
  "warning",
  "validation",
  "errors",
]);
const RANKING_KEYS = new Set([
  "event",
  "runId",
  "source",
  "lastHttpStatus",
  "attempts",
  "repairs",
  "warning",
]);

const apps: ReturnType<typeof buildApp>[] = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()));
  vi.restoreAllMocks();
});

async function fixture() {
  const app = buildApp();
  apps.push(app);
  const events: Record<string, unknown>[] = [];
  app.addHook("onRequest", async (req) => {
    const capture =
      (bindings: Record<string, unknown> = {}) =>
      (entry: unknown) => {
        if (entry && typeof entry === "object" && "event" in entry) {
          events.push({ ...bindings, ...(entry as Record<string, unknown>) });
        }
      };
    vi.spyOn(req.log, "info").mockImplementation(capture());
    const originalChild = req.log.child.bind(req.log);
    vi.spyOn(req.log, "child").mockImplementation((bindings, options) => {
      const child = originalChild(bindings, options);
      vi.spyOn(child, "info").mockImplementation(capture(bindings as Record<string, unknown>));
      return child;
    });
  });
  const post = (action: string, payload: object = {}, cookie = "") =>
    app.inject({
      method: "POST",
      url: `/planner/${action}`,
      headers: { cookie },
      payload,
    });
  async function join(payload: object = {}) {
    const response = await post("session", payload);
    const cookie = response.headers["set-cookie"]?.toString().split(";")[0] ?? "";
    return { ...response.json(), cookie };
  }
  const owner = await join();
  const send = (action: string, payload: object = {}) => post(action, payload, owner.cookie);
  return { post, join, send, owner, events };
}

it("emits correlated tool, model, repair and run events for a group agent run without altering KAN-73 payloads", async () => {
  let attempt = 0;
  vi.spyOn(provider, "configureGroq").mockReturnValue((record) => async (prompt, _signal) => {
    attempt++;
    if (attempt === 1) {
      record?.({
        status: 400,
        failure: "invalid-ranking",
        promptTokens: 0,
        completionTokens: 0,
        tokenLimit: 8000,
        remainingTokens: 8000,
      });
      return undefined;
    }
    record?.({
      status: 200,
      promptTokens: 720,
      completionTokens: 310,
      tokenLimit: 8000,
      remainingTokens: 6970,
    });
    return {
      scores: prompt.places.slice(0, Math.min(8, prompt.places.length)).map((p) => ({
        id: p.id,
        period: p.period,
        ratings: prompt.interests.map(() => 8),
        reason: "Phù hợp lịch trình",
      })),
    };
  });

  const { send, join, owner, events } = await fixture();
  const guest = await join({ invite: owner.invite });
  expect(guest.invite).toBe(owner.invite);

  const proposed = await send("propose", trip);
  expect(proposed.statusCode).toBe(200);
  const runId = proposed.headers[header];
  expect(runId).toMatch(/^[a-f0-9-]{36}$/);
  const { draft, choices } = proposed.json();

  const confirmed = await send("confirm", {
    draft,
    pins: [choices[0].id],
    remove: [],
  });
  expect(confirmed.statusCode).toBe(200);
  const { stops } = confirmed.json();

  const invalid = await send("save", {
    draft,
    stops: [{ ...stops[0], start: "01:00" }, ...stops.slice(1)],
  });
  expect(invalid.statusCode).toBe(422);

  const saved = await send("save", { draft, stops });
  expect(saved.statusCode).toBe(200);

  const byEvent = (name: string) => events.filter((e) => e.event === name);
  const traceEvents = byEvent("planner.trace");
  const rankingEvents = byEvent("planner.ranking");
  const toolEvents = byEvent("planner.tool");
  const modelEvents = byEvent("planner.model");
  const repairEvents = byEvent("planner.repair");
  const runEvents = byEvent("planner.run_event");

  expect(traceEvents.length).toBeGreaterThanOrEqual(4);
  expect(rankingEvents).toHaveLength(1);
  expect(toolEvents.length).toBeGreaterThanOrEqual(4);
  expect(modelEvents).toHaveLength(2);
  expect(repairEvents.length).toBeGreaterThanOrEqual(1);
  expect(runEvents).toHaveLength(traceEvents.length);

  // Every event carries the same runId matching x-planner-run-id.
  for (const event of events) {
    expect(event.runId).toBe(runId);
  }

  // New observability events carry service identifier.
  for (const event of [...toolEvents, ...modelEvents, ...repairEvents, ...runEvents]) {
    expect(event.service).toBe("ai-travel-planner-api");
  }

  // Strict KAN-73 compatibility: zero extra keys on planner.trace and planner.ranking.
  for (const event of traceEvents) {
    for (const key of Object.keys(event)) expect(TRACE_KEYS.has(key)).toBe(true);
  }
  for (const event of rankingEvents) {
    for (const key of Object.keys(event)) expect(RANKING_KEYS.has(key)).toBe(true);
  }

  // Tool event shape.
  expect(toolEvents[0]).toMatchObject({
    service: "ai-travel-planner-api",
    runId,
    seq: 1,
    tool: "get_profile",
    schemaValid: true,
    mode: "agent",
    stage: "propose",
    atMs: expect.any(Number),
    durationMs: expect.any(Number),
  });

  // Model event shape.
  expect(modelEvents[0]).toMatchObject({
    attempt: 1,
    relaxed: false,
    status: 400,
    failure: "invalid-ranking",
    durationMs: expect.any(Number),
    promptTokens: 0,
    completionTokens: 0,
    totalTokens: 0,
    costUsd: 0,
    pricingSource: "groq-free",
  });
  expect(modelEvents[1]).toMatchObject({
    attempt: 2,
    relaxed: true,
    status: 200,
    failure: null,
    promptTokens: 720,
    completionTokens: 310,
    totalTokens: 1030,
    costUsd: 0,
    pricingSource: "groq-free",
  });

  // Repair event records duration and recovered outcome.
  expect(repairEvents[0]).toMatchObject({
    round: 1,
    atMs: expect.any(Number),
    durationMs: expect.any(Number),
    outcome: "recovered",
    mode: "agent",
    stage: "propose",
  });

  // Final run event aggregates run metrics cleanly.
  const finalRun = runEvents.at(-1);
  expect(finalRun).toMatchObject({
    mode: "agent",
    stage: "save",
    status: 200,
    outcome: "saved",
    openedAtMs: expect.any(Number),
    elapsedMs: expect.any(Number),
    durationMs: expect.any(Number),
    edits: expect.any(Number),
    toolCalls: expect.any(Number),
    toolValidCount: expect.any(Number),
    toolInvalidCount: 0,
    repairs: 1,
    repairExhausted: false,
    limitHit: null,
    validation: "passed",
    errors: [],
    costUsd: 0,
  });

  // Privacy: no invite, member, cookie, draft, PII, place IDs, args or prompts.
  const serialized = JSON.stringify(events);
  for (const value of [
    owner.invite,
    owner.member,
    guest.member,
    owner.cookie,
    guest.cookie,
    draft,
    ...trip.interests,
    "p001",
    "args",
    "prompts",
    "Phù hợp lịch trình",
  ]) {
    expect(serialized).not.toContain(value);
  }
});

it("emits run lifecycle events for manual mode with zero model calls and cost", async () => {
  const { send, events } = await fixture();
  const opened = await send("manual", { ...trip, end: "18:00" });
  expect(opened.statusCode).toBe(200);
  const { draft } = opened.json();
  const runId = opened.headers[header];

  const confirmed = await send("confirm", { draft, places: ["p001"] });
  expect(confirmed.statusCode).toBe(200);
  const { stops } = confirmed.json();

  const blocked = await send("save", {
    draft,
    stops: [{ ...stops[0], start: "01:00" }],
  });
  expect(blocked.statusCode).toBe(422);

  const edited = { ...stops[0], items: ["p001-m2"] };
  const reviewed = await send("review", { draft, stops: [edited] });
  expect(reviewed.statusCode).toBe(200);

  const saved = await send("save", { draft, stops: [edited] });
  expect(saved.statusCode).toBe(200);

  const runEvents = events.filter((e) => e.event === "planner.run_event");
  expect(runEvents.length).toBe(5);
  expect(events.filter((e) => e.event === "planner.model")).toHaveLength(0);
  expect(events.filter((e) => e.event === "planner.ranking")).toHaveLength(0);
  for (const event of runEvents) {
    expect(event.service).toBe("ai-travel-planner-api");
    expect(event.runId).toBe(runId);
    expect(event.mode).toBe("manual");
    expect(event.modelCalls).toBe(0);
    expect(event.costUsd).toBe(0);
  }
  expect(runEvents[2]).toMatchObject({ stage: "save", status: 422, validation: "failed" });
  expect(runEvents[4]).toMatchObject({
    stage: "save",
    status: 200,
    outcome: "saved",
    validation: "passed",
  });
  expect((runEvents[4]?.edits as number) ?? 0).toBeGreaterThanOrEqual(1);
});

it("distinguishes exhausted repairs from recovered repairs", async () => {
  vi.spyOn(provider, "configureGroq").mockReturnValue((record) => async () => {
    record?.({
      status: 400,
      failure: "invalid-ranking",
      promptTokens: 0,
      completionTokens: 0,
      tokenLimit: 8000,
      remainingTokens: 8000,
    });
    return undefined;
  });

  const { send, events } = await fixture();
  const proposed = await send("propose", trip);
  expect(proposed.json().warning).toBe("REPAIRS");

  const repairs = events.filter((e) => e.event === "planner.repair");
  expect(repairs.length).toBeGreaterThanOrEqual(2);
  expect(repairs.at(-1)?.outcome).toBe("exhausted");

  const runEvents = events.filter((e) => e.event === "planner.run_event");
  expect(runEvents[0]).toMatchObject({
    stage: "propose",
    repairs: 2,
    repairExhausted: true,
    limitHit: "REPAIRS",
  });
});

it("records schemaValid false when a tool receives invalid arguments", () => {
  const run = new WebRun("agent");
  const result = run.tool("get_menu", { place: "invalid" }, () => "never");
  expect(result).toBeUndefined();
  expect(run.toolTelemetry).toEqual([
    expect.objectContaining({
      seq: 1,
      tool: "get_menu",
      schemaValid: false,
      errors: [],
    }),
  ]);
});
