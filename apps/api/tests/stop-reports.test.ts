import { afterEach, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { buildApp } from "../src/app.js";

const trip = {
  origin: "p001",
  date: "2035-12-15",
  start: "08:00",
  end: "18:00",
  budget: 900000,
  interests: ["history", "private@example.test"],
};
const apps: ReturnType<typeof buildApp>[] = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()));
  vi.restoreAllMocks();
});

async function fixture(mode = "manual") {
  const app = buildApp();
  apps.push(app);
  const logged: Record<string, unknown>[] = [];
  app.addHook("onRequest", async (req) => {
    vi.spyOn(req.log, "info").mockImplementation((entry: unknown) => {
      if (
        entry &&
        typeof entry === "object" &&
        "event" in entry &&
        entry.event === "planner.stop_report"
      )
        logged.push(entry as Record<string, unknown>);
    });
  });
  const client =
    (cookie = "") =>
    (action: string, payload: object = {}) =>
      app.inject({ method: "POST", url: `/planner/${action}`, payload, headers: { cookie } });
  const anonymous = client();
  async function join(invite?: string) {
    const response = await anonymous("session", { invite });
    return {
      post: client(response.headers["set-cookie"]?.toString().split(";")[0]),
      ...response.json<{ invite: string; member: string }>(),
    };
  }
  const owner = await join();
  const guest = await join(owner.invite);
  const outside = await join();
  const opened = await owner.post(mode, trip);
  const runId = opened.headers["x-planner-run-id"];
  const { draft } = opened.json();
  const confirm = await owner.post(
    "confirm",
    mode === "manual" ? { draft, places: ["p001", "p004"] } : { draft, pins: ["p001"], remove: [] },
  );
  expect(confirm.json().confirmed).toBe(true);
  const { stops } = confirm.json();
  const report = { draft, version: 1, place: "p001", reason: "closed" };
  const save = () => owner.post("save", { draft, stops });
  return { owner, guest, outside, anonymous, runId, draft, stops, save, report, logged };
}

it.each(["manual", "propose"])(
  "links a %s stop report to its original safe trace and back",
  async (mode) => {
    const { owner, guest, runId, save, report, logged, draft } = await fixture(mode);
    const saved = await save();
    expect(saved.json().runId).toBe(runId);
    expect(saved.json()).not.toHaveProperty("runLog");
    const posted = await guest.post("report-stop", report);
    expect(posted.statusCode).toBe(200);
    const entry = posted.json();
    expect(entry).toMatchObject({ ...report, runId, date: trip.date, id: expect.any(String) });
    expect((await owner.post("stop-reports")).json()).toEqual([entry]);
    const detail = await owner.post("run-log", { runId: entry.runId });
    expect(detail.json().reports).toEqual([entry]);
    expect(detail.json().run).toMatchObject({
      runId,
      mode: mode === "manual" ? "manual" : "agent",
      validation: "passed",
    });
    if (mode === "propose")
      expect(detail.json().run.steps).toContainEqual(
        expect.objectContaining({ tool: "validate_plan" }),
      );
    expect(logged).toEqual([
      expect.objectContaining({ runId, reportId: entry.id, reason: "closed" }),
    ]);
    for (const value of [
      owner.member,
      guest.member,
      owner.invite,
      trip.interests[1],
      "constraints",
      "origin",
      "prompts",
      "args",
      "profiles",
    ]) {
      expect(detail.body).not.toContain(value);
    }
    expect(JSON.stringify(logged)).not.toContain(draft);
  },
);

it("separates two runs on the same date and keeps rejected validation codes on the right run", async () => {
  const { owner, save, draft, report, runId, stops } = await fixture();
  const invalid = await owner.post("save", {
    draft,
    stops: [{ ...stops[0], start: "01:00" }, stops[1]],
  });
  expect(invalid.statusCode).toBe(422);
  await save();
  const first = (await owner.post("report-stop", report)).json();
  const next = await owner.post("manual", trip);
  const nextDraft = next.json().draft;
  const secondStops = (await owner.post("confirm", { draft: nextDraft, places: ["p001"] })).json()
    .stops;
  await owner.post("save", { draft: nextDraft, stops: secondStops });
  const second = (await owner.post("report-stop", { ...report, draft: nextDraft })).json();
  expect(second.runId).not.toBe(runId);
  expect((await owner.post("stop-reports")).json()).toHaveLength(2);
  const original = (await owner.post("run-log", { runId })).json();
  expect(original.reports).toEqual([first]);
  expect(original.run.blocked.HOURS).toBe(1);
  const other = (await owner.post("run-log", { runId: second.runId })).json();
  expect(other.reports).toEqual([second]);
  expect(other.run.blocked).toEqual({});
});

it("blocks anonymous and cross-group reads and writes, including before Save", async () => {
  const { guest, outside, anonymous, runId, save, report } = await fixture();
  expect((await guest.post("report-stop", report)).statusCode).toBe(403);
  expect((await guest.post("run-log", { runId })).statusCode).toBe(403);
  await save();
  await guest.post("report-stop", report);
  for (const [action, body] of [
    ["report-stop", report],
    ["run-log", { runId }],
  ] as const) {
    expect((await anonymous(action, body)).statusCode).toBe(401);
    expect((await outside.post(action, body)).statusCode).toBe(403);
  }
  expect((await anonymous("stop-reports")).statusCode).toBe(401);
  expect((await outside.post("stop-reports")).json()).toEqual([]);
  expect((await outside.post("stop-reports", { invite: guest.invite })).statusCode).toBe(400);
});

it("rejects invented stops and client metadata, deduplicates retries and binds reports to versions", async () => {
  const { owner, guest, runId, draft, save, report, stops, logged } = await fixture();
  await save();
  for (const extra of [
    { reason: "other" },
    { runId: randomUUID() },
    { text: "private@example.test" },
    { version: -1 },
  ]) {
    expect((await guest.post("report-stop", { ...report, ...extra })).statusCode).toBe(400);
  }
  expect((await guest.post("report-stop", { ...report, place: "p002" })).statusCode).toBe(422);
  for (const reason of ["closed", "wrong_price", "too_far", "poor_fit"]) {
    const body = { ...report, reason };
    const replies = await Promise.all([
      owner.post("report-stop", body),
      guest.post("report-stop", body),
    ]);
    expect(replies[0].json()).toEqual(replies[1].json());
  }
  expect(logged).toHaveLength(4);
  const edited = await guest.post("edit-save", { draft, version: 1, stops });
  expect(edited.json().runId).toBe(runId);
  expect((await guest.post("report-stop", report)).statusCode).toBe(409);
  const second = await guest.post("report-stop", { ...report, version: 2 });
  expect(second.json().version).toBe(2);
  expect((await owner.post("run-log", { runId })).json().reports).toHaveLength(5);
});
