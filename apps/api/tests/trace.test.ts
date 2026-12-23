import { randomUUID } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { buildApp } from "../src/app.js";
import * as provider from "../src/planner/provider.js";

const trip = {
  origin: "p001",
  date: "2035-12-18",
  start: "08:00",
  end: "09:30",
  budget: 300000,
  interests: ["history", "Example Person", "private@example.test"],
};
const header = "x-planner-run-id";
const apps: ReturnType<typeof buildApp>[] = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()));
  vi.restoreAllMocks();
});

async function fixture() {
  const app = buildApp();
  apps.push(app);
  const injectedId = randomUUID();
  const events: Record<string, unknown>[] = [];
  app.addHook("onRequest", async (req) => {
    vi.spyOn(req.log, "info").mockImplementation((entry: unknown) => {
      if (entry && typeof entry === "object" && "event" in entry && entry.event === "planner.trace")
        events.push(entry as Record<string, unknown>);
    });
  });
  const post = (action: string, payload: object = {}, cookie = "") =>
    app.inject({
      method: "POST",
      url: `/planner/${action}`,
      headers: { cookie, [header]: injectedId },
      payload,
    });
  async function join(payload: object = {}) {
    const response = await post("session", payload);
    const cookie = response.headers["set-cookie"]?.toString().split(";")[0] ?? "";
    return { ...response.json(), cookie };
  }
  const owner = await join();
  const send = (action: string, payload: object = {}) => post(action, payload, owner.cookie);
  return { post, join, send, owner, injectedId, events };
}

it("counts only the changed route on manual reselection and resets the edit baseline", async () => {
  const { send, events } = await fixture();
  const { draft } = (await send("manual", { ...trip, end: "18:00" })).json();
  const first = (await send("confirm", { draft, places: ["p001"] })).json();
  const edited = { ...first.stops[0], items: ["p001-m2"] };
  await send("review", { draft, stops: [edited] });
  const selection = { draft, places: ["p004", "p001"] };
  const next = (await send("confirm", selection)).json();
  expect(next.stops[1].start).not.toBe(edited.start);
  expect(next.stops[1].items).not.toEqual(edited.items);
  await send("confirm", selection);
  await send("review", { draft, stops: next.stops });
  expect(events.map((e) => e.edits)).toEqual([0, 0, 1, 2, 2, 2]);
  expect((await send("save", { draft, stops: [edited] })).json().errors).toContain("SELECTION");
  expect((await send("save", { draft, stops: next.stops })).statusCode).toBe(200);
  expect((await send("confirm", selection)).statusCode).toBe(409);
});

it.each(["manual", "propose"])(
  "tracks %s edits without counting repeated reviews or Save retries",
  async (action) => {
    const { send, events } = await fixture();
    const { draft } = (await send(action, trip)).json();
    const selection =
      action === "manual" ? { draft, places: ["p001"] } : { draft, pins: ["p001"], remove: [] };
    const { stops } = (await send("confirm", selection)).json();
    expect(stops[0].id).toBe("p001");
    const body = { draft, stops: [{ ...stops[0], items: ["p001-m2"] }] };
    for (const stage of ["review", "review", "save", "save"])
      expect((await send(stage, body)).statusCode).toBe(200);
    expect(events.map((event) => event.edits)).toEqual([0, 0, 1, 1, 1, 1]);
    expect(events[4]).toMatchObject({
      outcome: "saved",
      mode: action === "manual" ? "manual" : "agent",
      openedAtMs: expect.any(Number),
    });
    expect(events[5]?.outcome).toBe("replayed");
    expect(JSON.stringify(events)).not.toContain("p001");
  },
);

it("links tools and repairs to a private run and separates invalid review, rejected Save and retries", async () => {
  const { send, owner, injectedId, events } = await fixture();
  const proposed = await send("propose", trip);
  const runId = proposed.headers[header];
  const { draft } = proposed.json();
  expect(runId).toMatch(/^[a-f0-9-]{36}$/);
  expect(runId).not.toBe(draft);
  expect(runId).not.toBe(injectedId);
  expect(proposed.body).not.toContain("runId");
  const early = await send("save", { draft, stops: [] });
  expect(early.statusCode).toBe(409);
  const confirmed = await send("confirm", { draft, pins: ["p001", "p004"], remove: ["p005"] });
  const { stops, tools } = confirmed.json();
  expect(confirmed.json().confirmed).toBe(true);
  const invalid = { draft, stops: [{ ...stops[0], start: "01:00" }, stops[1]] };
  const valid = { draft, stops };
  const review = await send("review", invalid);
  const refused = await send("save", invalid);
  expect(refused.statusCode).toBe(422);
  expect((await send("state")).json().saved).toHaveLength(0);
  const saved = await send("save", valid);
  const retry = await send("save", valid);
  for (const reply of [early, confirmed, review, refused, saved, retry])
    expect(reply.headers[header]).toBe(runId);
  expect(events.map((e) => e.stage)).toEqual([
    "propose",
    "save",
    "confirm",
    "review",
    "save",
    "save",
    "save",
  ]);
  for (const event of events) {
    expect(event.runId).toBe(runId);
    expect(event.elapsedMs).toBeGreaterThanOrEqual(0);
    expect(event.durationMs).toBeGreaterThanOrEqual(0);
  }
  expect(events[1]).toMatchObject({ status: 409, errors: ["CONFIRM"], validation: null });
  expect(events[2]).toMatchObject({ status: 200, repairs: 1, validation: "passed" });
  expect(events[3]).toMatchObject({
    status: 200,
    validation: "failed",
    errors: expect.arrayContaining(["HOURS"]),
  });
  expect(events[4]).toMatchObject({
    status: 422,
    validation: "failed",
    errors: review.json().errors,
  });
  expect(events[5]).toMatchObject({ status: 200, validation: "passed", outcome: "saved" });
  expect(events[6]).toMatchObject({ status: 200, validation: null, outcome: "replayed" });
  const steps = events.flatMap((e) => e.steps as { tool?: string; seq?: number; round?: number }[]);
  expect(steps.filter((s) => s.tool).map((s) => s.tool)).toEqual(tools);
  expect(steps.filter((s) => s.tool).map((s) => s.seq)).toEqual(
    tools.map((_: string, i: number) => i + 1),
  );
  const repair = steps.findIndex((s) => s.round === 1);
  expect(steps[repair - 1]).toMatchObject({ tool: "validate_plan", errors: ["PIN"] });
  expect(steps.at(-1)?.tool).toBe("validate_plan");
  const serialized = JSON.stringify(events);
  for (const value of [
    owner.invite,
    owner.member,
    owner.cookie,
    draft,
    injectedId,
    ...trip.interests,
    "p001",
    "args",
    "stops",
    "prompts",
  ])
    expect(serialized).not.toContain(value);
});

it("does not attach a run to a foreign draft and isolates replacement proposals", async () => {
  const { send, post, join, owner, events } = await fixture();
  const guest = await join({ invite: owner.invite });
  const proposal = await send("propose", trip);
  const denied = await post("save", { draft: proposal.json().draft, stops: [] }, guest.cookie);
  expect(denied.statusCode).toBe(403);
  expect(denied.headers[header]).toBeUndefined();
  expect((await post("state", {}, guest.cookie)).headers[header]).toBeUndefined();
  const next = await send("propose", trip);
  expect(events).toHaveLength(2);
  expect(next.headers[header]).toBeTruthy();
  expect(next.headers[header]).not.toBe(proposal.headers[header]);
});

it("records ranking repair rounds without logging raw model output", async () => {
  vi.spyOn(provider, "configureGroq").mockReturnValue(() => async () => ({
    diagnostic: "never-log-me",
  }));
  const { send, events } = await fixture();
  const proposal = await send("propose", trip);
  expect(proposal.json().warning).toBe("REPAIRS");
  expect(events[0]).toMatchObject({
    stage: "propose",
    repairs: 2,
    warning: "REPAIRS",
    outcome: "blocked",
    validation: null,
    steps: expect.arrayContaining([
      expect.objectContaining({ round: 1 }),
      expect.objectContaining({ round: 2 }),
    ]),
  });
  expect(JSON.stringify(events)).not.toContain("never-log-me");
});

it("distinguishes an expired selection from a failed validator", async () => {
  let now = Date.parse("2026-12-14T01:00:00Z");
  vi.spyOn(Date, "now").mockImplementation(() => now);
  const { send, events } = await fixture();
  const { draft } = (await send("propose", trip)).json();
  now += 90000;
  const result = await send("confirm", { draft, pins: [], remove: [] });
  expect(result.json()).toMatchObject({ confirmed: false, warning: "TIME" });
  expect(events[1]).toMatchObject({
    elapsedMs: 90000,
    durationMs: 0,
    warning: "TIME",
    steps: [],
    outcome: "blocked",
    validation: null,
  });
});
