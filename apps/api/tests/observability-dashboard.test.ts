import { randomBytes, randomUUID } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { buildApp } from "../src/app.js";
import * as provider from "../src/planner/provider.js";

const trip = {
  origin: "p001",
  date: "2035-12-18",
  start: "08:00",
  end: "12:00",
  budget: 600000,
  interests: ["history", "Example Person", "private@example.test"],
};

const apps: ReturnType<typeof buildApp>[] = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()));
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

async function makeApp() {
  const app = buildApp({ logger: false });
  apps.push(app);
  const alertsLogged: Record<string, unknown>[] = [];
  const capture = (entry: unknown) => {
    if (entry && typeof entry === "object" && "event" in entry && entry.event === "planner.alert") {
      alertsLogged.push(entry as Record<string, unknown>);
    }
  };
  vi.spyOn(app.log, "warn").mockImplementation(capture);
  vi.spyOn(app.log, "error").mockImplementation(capture);
  app.addHook("onRequest", async (req) => {
    vi.spyOn(req.log, "warn").mockImplementation(capture);
    vi.spyOn(req.log, "error").mockImplementation(capture);
  });
  const post = (action: string, payload: object = {}, cookie = "") =>
    app.inject({
      method: "POST",
      url: `/planner/${action}`,
      headers: { cookie },
      payload,
    });
  async function join() {
    const res = await post("session", {});
    const cookie = res.headers["set-cookie"]?.toString().split(";")[0] ?? "";
    return { ...res.json(), cookie };
  }
  return { app, post, join, alertsLogged };
}

it("fails closed when OBSERVABILITY_TOKEN is unset", async () => {
  vi.stubEnv("OBSERVABILITY_TOKEN", "");
  const { app } = await makeApp();
  const res = await app.inject({ method: "GET", url: "/observability/summary" });
  expect(res.statusCode).toBe(503);
});

it("enforces read-only Bearer auth, computes 8 metrics and SLOs, fires correlated alerts, and serves single-ID traces", async () => {
  const readKey = randomBytes(24).toString("hex");
  const wrongKey = randomBytes(24).toString("hex");
  vi.stubEnv("OBSERVABILITY_TOKEN", readKey);
  vi.stubEnv("OBSERVABILITY_COST_CEILING_USD", "1.00");

  const { app, post, join, alertsLogged } = await makeApp();
  const authHeader = { authorization: `Bearer ${readKey}` };

  // Auth and read-only method checks.
  expect((await app.inject({ method: "GET", url: "/observability/summary" })).statusCode).toBe(401);
  expect(
    (
      await app.inject({
        method: "GET",
        url: "/observability/summary",
        headers: { authorization: `Bearer ${wrongKey}` },
      })
    ).statusCode,
  ).toBe(403);
  const postAttempt = await app.inject({
    method: "POST",
    url: "/observability/summary",
    headers: authHeader,
    payload: {},
  });
  expect([404, 405]).toContain(postAttempt.statusCode);

  const owner = await join();
  const send = (action: string, payload: object = {}) => post(action, payload, owner.cookie);

  // 1. Manual saved run.
  const manualOpen = await send("manual", { ...trip, end: "18:00" });
  const manualDraft = manualOpen.json().draft;
  const manualConfirm = await send("confirm", { draft: manualDraft, places: ["p001"] });
  expect(
    await send("save", { draft: manualDraft, stops: manualConfirm.json().stops }),
  ).toMatchObject({ statusCode: 200 });

  // 2. Agent saved run with 1 recovered repair and mocked usage.
  let attempt = 0;
  vi.spyOn(provider, "configureGroq").mockReturnValue((record) => async (prompt) => {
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
        reason: "Phù hợp",
      })),
    };
  });
  const appWithAgent = await makeApp();
  const agentOwner = await appWithAgent.join();
  const agentSend = (action: string, payload: object = {}) =>
    appWithAgent.post(action, payload, agentOwner.cookie);
  const agentOpen = await agentSend("propose", trip);
  const agentRunId = agentOpen.headers["x-planner-run-id"] as string;
  const agentDraft = agentOpen.json().draft;
  const agentConfirm = await agentSend("confirm", {
    draft: agentDraft,
    pins: [agentOpen.json().choices[0].id],
    remove: [],
  });
  const agentStops = agentConfirm.json().stops;

  // 3. Blocked invalid Save (HOURS).
  const blockedSave = await agentSend("save", {
    draft: agentDraft,
    stops: [{ ...agentStops[0], start: "01:00" }, ...agentStops.slice(1)],
  });
  expect(blockedSave.statusCode).toBe(422);

  // Valid Save for the agent run.
  expect((await agentSend("save", { draft: agentDraft, stops: agentStops })).statusCode).toBe(200);

  // 4. Exhausted repairs run (REPAIRS) -> must fire alert.
  vi.restoreAllMocks();
  vi.stubEnv("OBSERVABILITY_TOKEN", readKey);
  vi.stubEnv("OBSERVABILITY_COST_CEILING_USD", "1.00");
  let exhaustRepairs = true;
  vi.spyOn(provider, "configureGroq").mockReturnValue((record) => async (prompt) => {
    if (exhaustRepairs) {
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
      promptTokens: 500,
      completionTokens: 200,
      tokenLimit: 8000,
      remainingTokens: 7300,
    });
    return {
      scores: prompt.places.slice(0, Math.min(8, prompt.places.length)).map((p) => ({
        id: p.id,
        period: p.period,
        ratings: prompt.interests.map(() => 8),
        reason: "Phù hợp",
      })),
    };
  });
  const appFail = await makeApp();
  const failOwner = await appFail.join();
  const failOpen = await appFail.post("propose", trip, failOwner.cookie);
  const failRunId = failOpen.headers["x-planner-run-id"] as string;
  expect(failOpen.json().warning).toBe("REPAIRS");

  // 5. Time limit stop (agent confirm enforces the 90s shared clock).
  exhaustRepairs = false;
  let now = Date.parse("2026-12-24T10:00:00Z");
  vi.spyOn(Date, "now").mockImplementation(() => now);
  const timeoutOpen = await appFail.post("propose", trip, failOwner.cookie);
  const timeoutDraft = timeoutOpen.json().draft;
  now += 90000;
  await appFail.post("confirm", { draft: timeoutDraft, pins: [], remove: [] }, failOwner.cookie);

  // Summary on appWithAgent covers agent + recovered repair + blocked HOURS + valid Save.
  const summaryRes = await appWithAgent.app.inject({
    method: "GET",
    url: "/observability/summary?window=24h",
    headers: authHeader,
  });
  expect(summaryRes.statusCode).toBe(200);
  const summary = summaryRes.json();
  expect(summary.plansPerHour).toBeGreaterThan(0);
  expect(summary.savedPlans).toBe(1);
  expect(summary.startedRuns).toBe(1);
  expect(summary.latencyMs).toMatchObject({
    p50: expect.any(Number),
    p90: expect.any(Number),
  });
  expect(summary.toolStructure).toMatchObject({
    total: expect.any(Number),
    valid: expect.any(Number),
    invalid: 0,
    validRate: 100,
  });
  expect(summary.repairs).toMatchObject({
    totalRounds: expect.any(Number),
    runsWithRepairs: 1,
    recovered: expect.any(Number),
    exhausted: 0,
  });
  expect(summary.blockedViolations.HOURS).toBeGreaterThanOrEqual(1);
  expect(summary.limitStops).toEqual({ tools: 0, time: 0, repairs: 0 });
  expect(summary.model).toMatchObject({
    names: expect.any(Array),
    calls: 2,
    errors: 1,
    timeouts: 0,
    invalidRankings: 1,
    promptTokens: 720,
    completionTokens: 310,
  });
  expect(summary.cost).toMatchObject({
    totalUsd: 0,
    avgPerSavedPlanUsd: 0,
    ceilingUsd: 1,
    ceilingStatus: "ok",
    sampleSavedRunIds: [agentRunId],
  });
  expect(summary.slos).toHaveLength(3);
  for (const slo of summary.slos) {
    expect(slo).toMatchObject({
      id: expect.any(String),
      name: expect.any(String),
      target: expect.any(String),
      observed: expect.any(String),
      status: expect.stringMatching(/^(pass|breach|no_data)$/),
    });
  }

  // Alerts on appFail must contain exhausted_repairs matching the logged planner.alert.
  const alertsRes = await appFail.app.inject({
    method: "GET",
    url: "/observability/alerts",
    headers: authHeader,
  });
  expect(alertsRes.statusCode).toBe(200);
  const alerts = alertsRes.json().alerts as Record<string, unknown>[];
  const repairAlert = alerts.find((a) => a.rule === "exhausted_repairs" && a.runId === failRunId);
  expect(repairAlert).toBeDefined();
  expect(repairAlert).toMatchObject({
    id: expect.any(String),
    rule: "exhausted_repairs",
    severity: "critical",
    firedAt: expect.any(String),
    runId: failRunId,
    threshold: expect.any(String),
    observed: expect.any(String),
    message: expect.any(String),
  });
  const loggedRepairAlert = appFail.alertsLogged.find(
    (entry) => entry.alertId === repairAlert?.id && entry.runId === failRunId,
  );
  expect(loggedRepairAlert).toBeDefined();
  expect(loggedRepairAlert?.firedAt).toBe(repairAlert?.firedAt);

  // Also check TIME limit stop recorded on appFail summary.
  const failSummary = (
    await appFail.app.inject({
      method: "GET",
      url: "/observability/summary?window=24h",
      headers: authHeader,
    })
  ).json();
  expect(failSummary.limitStops.repairs).toBeGreaterThanOrEqual(1);
  expect(failSummary.limitStops.time).toBeGreaterThanOrEqual(1);

  // Single-ID trace endpoint.
  const traceRes = await appFail.app.inject({
    method: "GET",
    url: `/observability/runs/${failRunId}`,
    headers: authHeader,
  });
  expect(traceRes.statusCode).toBe(200);
  const traceBody = traceRes.json();
  expect(traceBody.runId).toBe(failRunId);
  expect(traceBody.events.some((e: { event: string }) => e.event === "planner.run_event")).toBe(
    true,
  );
  expect(traceBody.alerts.some((a: { rule: string }) => a.rule === "exhausted_repairs")).toBe(true);

  expect(
    (
      await appFail.app.inject({
        method: "GET",
        url: `/observability/runs/${randomUUID()}`,
        headers: authHeader,
      })
    ).statusCode,
  ).toBe(404);
  expect(
    (
      await appFail.app.inject({
        method: "GET",
        url: "/observability/runs/not-a-uuid",
        headers: authHeader,
      })
    ).statusCode,
  ).toBe(400);

  // Manual run summary check on primary app.
  const manualSummary = (
    await app.inject({
      method: "GET",
      url: "/observability/summary?window=24h",
      headers: authHeader,
    })
  ).json();
  expect(manualSummary.savedPlans).toBe(1);
  expect(manualSummary.model.calls).toBe(0);
  expect(alertsLogged).toHaveLength(0);

  // Privacy check across all observability payloads.
  const serialized = JSON.stringify([summary, alerts, traceBody, failSummary, manualSummary]);
  for (const sensitive of [
    readKey,
    wrongKey,
    owner.invite,
    owner.member,
    owner.cookie,
    agentOwner.invite,
    agentOwner.cookie,
    ...trip.interests,
    "p001",
    "Phù hợp",
  ]) {
    expect(serialized).not.toContain(sensitive);
  }
});
