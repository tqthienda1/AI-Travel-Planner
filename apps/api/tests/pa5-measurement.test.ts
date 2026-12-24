import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { expect, it, vi } from "vitest";
import { buildApp } from "../src/app.js";
import * as provider from "../src/planner/provider.js";
import type { Stop } from "../src/planner/catalog.js";

const file = (path: string) => new URL(`../../../scripts/pa5/${path}`, import.meta.url);
const cases: {
  id: string;
  first: string;
  people: number;
  date: string;
  start: string;
  end: string;
  budget: number;
  origin: string;
}[] = JSON.parse(readFileSync(file("requests.json"), "utf8"));
const study = await import(file("study.mjs").href);

it("validates all ten case windows and budgets with the offline agent and manual APIs", async () => {
  const app = buildApp();
  const join = async (invite?: string) => {
    const session = await app.inject({
      method: "POST",
      url: "/planner/session",
      payload: { invite },
    });
    const cookie = String(session.headers["set-cookie"]).split(";")[0] ?? "";
    const post = async (action: string, payload: object) => {
      const r = await app.inject({
        method: "POST",
        url: `/planner/${action}`,
        headers: { cookie },
        payload,
      });
      expect(r.statusCode, `${action} ${r.statusCode === 200 ? "" : r.body}`).toBe(200);
      return r.json();
    };
    return { post, ...session.json<{ invite: string; member: string }>() };
  };
  try {
    expect(cases).toHaveLength(10);
    const interests = ["food", "cafe"];
    for (const [i, c] of cases.entries()) {
      expect(c.first).toBe(i % 2 ? "agent" : "manual");
      const owner = await join();
      if (c.people === 2) {
        const guest = await join(owner.invite);
        await guest.post("cap", { member: guest.member, cap: null, interests });
      }
      const input = {
        date: c.date,
        start: c.start,
        end: c.end,
        budget: c.budget,
        origin: c.origin,
        cap: null,
        interests,
      };
      const proposal = await owner.post("propose", { ...input, stopCount: 3 });
      expect(proposal.live).toBe(false);
      const confirmed = await owner.post("confirm", {
        draft: proposal.draft,
        pins: [],
        remove: [],
      });
      expect(confirmed.stops, c.id).toHaveLength(3);
      await owner.post("save", { draft: proposal.draft, stops: confirmed.stops });
      // A feasibility check only. The real comparison requires independent human choices.
      const manual = await owner.post("manual", input);
      const chosen = await owner.post("confirm", {
        draft: manual.draft,
        places: confirmed.stops.map((s: Stop) => s.id),
      });
      const saved = await owner.post("save", { draft: manual.draft, stops: chosen.stops });
      expect(saved.perPerson).toHaveLength(c.people);
    }
  } finally {
    await app.close();
  }
}, 30000);

// Test-only records stay in memory. They are never shipped with the runner.
function example() {
  const lines: Record<string, unknown>[] = [];
  const session: Record<string, unknown> = {
    origin: "https://example.test",
    tester: "Test operator",
  };
  let t = 100000;
  for (const [i, c] of cases.entries()) {
    const pair = {
      seen: "no",
      manual: randomUUID(),
      agent: randomUUID(),
      note: i === 9 ? "Test loss." : "",
    };
    session[c.id] = pair;
    for (const mode of (c.first === "agent" ? ["agent", "manual"] : ["manual", "agent"]) as (
      | "manual"
      | "agent"
    )[]) {
      const runId = pair[mode];
      const ms =
        mode === "manual"
          ? 10000
          : ([1000, 2000, 3000, 3100, 4000, 6000, 7000, 8000, 9000, 11000][i] ?? 1);
      if (mode === "agent")
        lines.push({
          runId,
          level: 30,
          time: t,
          event: "planner.ranking",
          source: "groq",
          lastHttpStatus: 200,
          attempts: 1,
          repairs: 0,
          warning: null,
          msg: "Planner ranking",
        });
      for (const stage of [mode === "manual" ? "manual" : "propose", "confirm", "save"]) {
        const elapsedMs = stage === "save" ? ms : stage === "confirm" ? 10 : 1;
        lines.push({
          runId,
          mode,
          stage,
          level: 30,
          time: t + elapsedMs,
          openedAtMs: t,
          edits: 0,
          event: "planner.trace",
          status: 200,
          outcome: stage === "save" ? "saved" : "ok",
          durationMs: 1,
          elapsedMs,
          steps: [],
          toolCalls: 0,
          repairs: 0,
          warning: null,
          validation: stage === "confirm" || stage === "save" ? "passed" : null,
          errors: [],
          msg: "Planner trace",
        });
      }
      t += ms + 20;
    }
  }
  const analyze = () =>
    study.analyze(cases, session, lines.map((line) => JSON.stringify(line)).join("\n"));
  return { session, lines, analyze };
}

it("uses the median of pair ratios and retains the exact source lines", () => {
  const { session, lines, analyze } = example();
  const rows = analyze();
  expect(study.median(rows)).toBe(0.5);
  const doc = study.report(cases, session, rows);
  expect(doc).toContain("meets the target");
  expect(doc).toContain(JSON.stringify(lines[0]));
  expect(doc.match(/### c\d+ ·/g)).toHaveLength(20);
  expect(() => study.report(cases, { ...session, c10: { seen: "yes", note: "" } }, rows)).toThrow(
    /Explain/,
  );
  expect(() => study.median(rows.slice(1))).toThrow();
});
it("rejects invalid or incomplete pairs and unexpected fields in chosen logs", () => {
  for (const change of [
    { outcome: "replayed" },
    { validation: "failed" },
    { status: 422 },
    { elapsedMs: 0 },
  ]) {
    const { analyze, lines } = example();
    Object.assign(lines.find((r) => r.stage === "save") ?? {}, change);
    expect(() => study.median(analyze())).toThrow();
  }
  const missing = example();
  missing.lines.shift();
  expect(missing.analyze()[0].manual.error).toBeTruthy();
  const duplicate = example();
  duplicate.session.c03 = duplicate.session.c01;
  expect(duplicate.analyze()[2].manual.error).toMatch(/Reused/);
  const reversed = example();
  expect(
    study.analyze(
      cases.map((c) => ({ ...c, first: "agent" })),
      reversed.session,
      reversed.lines.map((r) => JSON.stringify(r)).join("\n"),
    )[0].error,
  ).toMatch(/Reversed/);
  const offline = example();
  const ranking = offline.lines.find((r) => r.event === "planner.ranking");
  if (ranking) ranking.source = "offline";
  expect(offline.analyze()[0].agent.error).toBeTruthy();
  const scrambled = example();
  const mixed = scrambled.lines.find((r) => r.stage === "confirm");
  if (mixed) mixed.mode = "agent";
  expect(scrambled.analyze()[0].manual.error).toBeTruthy();
  const inconsistent = example();
  const end = inconsistent.lines.find((r) => r.stage === "save");
  if (end) end.elapsedMs = 1;
  expect(inconsistent.analyze()[0].manual.error).toBeTruthy();
  const unconfirmed = example();
  const manualConfirm = unconfirmed.lines.find((r) => r.stage === "confirm");
  if (manualConfirm) manualConfirm.status = 422;
  expect(unconfirmed.analyze()[0].manual.error).toBeTruthy();
  const unsafe = example();
  Object.assign(unsafe.lines[0] ?? {}, { extra: "unexpected" });
  expect(unsafe.analyze).toThrow(/Unexpected/);
});
it("reports an honest miss and rejects invalid deployment links", () => {
  const { session, lines, analyze } = example();
  const end = lines.find(
    (line) => line.mode === "agent" && line.stage === "save" && line.elapsedMs === 6000,
  );
  if (end) {
    end.elapsedMs = 6100;
    end.time = Number(end.openedAtMs) + 6100;
    expect(analyze()[5].error).toMatch(/overlapping/);
    // Keep the slower run within the original 20 ms gap for the verdict test.
    end.elapsedMs = 6010;
    end.time = Number(end.openedAtMs) + 6010;
  }
  const rows = analyze();
  expect(study.report(cases, session, rows)).toContain("misses the target");
  expect(() => study.site("https://example.test/?invite=private")).toThrow();
  const url = new URL(study.launch("https://example.test", cases[0]));
  expect(url.searchParams.get("origin")).toBe("p014");
  expect(url.searchParams.get("budget")).toBe("300000");
  expect(url.searchParams.get("start")).toBe("08:00");
});
it("accepts the actual trace field contract for a mock ranking and excludes replays", async () => {
  vi.spyOn(provider, "configureGroq").mockReturnValue(() => async (prompt) => ({
    scores: prompt.places
      .slice(0, 8)
      .map(({ id, period }) => ({ id, period, reason: "Test", ratings: [6] })),
  }));
  const app = buildApp();
  const lines: string[] = [];
  app.addHook("onRequest", async (req) => {
    const common = { level: 30, reqId: "req-1", pid: 1, hostname: "test" };
    vi.spyOn(req.log, "info").mockImplementation((row: unknown, msg?: string) => {
      if (row && typeof row === "object" && "event" in row && row.event === "planner.trace")
        lines.push(JSON.stringify({ ...common, time: Date.now(), ...row, msg }));
    });
    vi.spyOn(req.log, "child").mockImplementation((bindings) => ({
      ...req.log,
      info: (row: unknown, msg?: string) => {
        if (row && typeof row === "object" && "event" in row && row.event === "planner.ranking")
          lines.push(JSON.stringify({ ...common, ...bindings, time: Date.now(), ...row, msg }));
      },
    }));
  });
  try {
    const session = await app.inject({ method: "POST", url: "/planner/session", payload: {} });
    const cookie = String(session.headers["set-cookie"]).split(";")[0] ?? "";
    const post = (action: string, payload: object) =>
      app.inject({ method: "POST", url: `/planner/${action}`, headers: { cookie }, payload });
    const opened = await post("propose", {
      date: "2027-01-11",
      start: "08:00",
      end: "14:00",
      origin: "p014",
      budget: 300000,
      interests: ["food", "cafe"],
      stopCount: 3,
    });
    const { draft } = opened.json();
    const { stops } = (await post("confirm", { draft, pins: [], remove: [] })).json();
    await post("save", { draft, stops: stops.map((s: Stop) => ({ ...s, start: "01:00" })) });
    const saved = await post("save", { draft, stops });
    await post("save", { draft, stops });
    const { runId } = saved.json();
    expect(runId).toBeTruthy();
    const result = study.measure(study.readEvents(lines.join("\n"), [runId]).get(runId), "agent");
    expect(result.blocked).toContain("HOURS");
    expect(result.raw.join("\n")).not.toContain("replayed");
    expect(result.edits).toBeGreaterThan(0);
  } finally {
    await app.close();
    vi.restoreAllMocks();
  }
});
