import { afterEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app.js";
import { buildSchedule, type Model, propose, Run } from "../src/planner/agent.js";
import type { Stop } from "../src/planner/catalog.js";

const trip = {
  date: "2035-12-18",
  start: "08:00",
  end: "18:00",
  origin: "p001",
  budget: 500000,
};
const tools = [
  "get_profile",
  "search_places",
  "get_menu",
  "get_travel_time",
  "get_weather",
  "compute_cost",
  "validate_plan",
];
const privateValues = ["Example Person", "viewer@example.invalid"];
const fixtureKey = "fixture-only-value";
const apps: ReturnType<typeof buildApp>[] = [];

afterEach(async () => {
  vi.useRealTimers();
  await Promise.all(apps.splice(0).map((app) => app.close()));
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function ranking({ places }: Parameters<Model>[0]) {
  return {
    scores: places.slice(0, 8).map(({ id, period }) => ({
      id,
      period,
      ratings: [8],
      reason: "A match for history.",
    })),
  };
}

function response(result: unknown) {
  return Response.json({ choices: [{ message: { content: JSON.stringify(result) } }] });
}

// Exercise Fastify and the real provider adapter with a transport that never opens a socket.
async function planner(enabled = true) {
  const transport = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", transport);
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("ATP_LIVE_MODEL", enabled ? "1" : "0");
  vi.stubEnv("GROQ_API_KEY", fixtureKey);
  vi.stubEnv("GROQ_MODEL", "fixture-model");
  const app = buildApp();
  apps.push(app);
  const log = vi.fn();
  app.addHook("onRequest", async (req) => {
    vi.spyOn(req.log, "info").mockImplementation((...args: unknown[]) => {
      if (args[1] !== "incoming request" && args[1] !== "request completed") log(...args);
    });
  });
  const session = await app.inject({ method: "POST", url: "/planner/session", payload: {} });
  const cookie = session.headers["set-cookie"]?.toString().split(";")[0] ?? "";
  const post = (action: string, payload: Record<string, unknown>) =>
    app.inject({ method: "POST", url: `/planner/${action}`, headers: { cookie }, payload });
  const request = () => post("propose", { ...trip, interests: ["history", ...privateValues] });
  return { transport, post, request, log, member: session.json().member };
}

describe("KAN-31 · ranking evidence", () => {
  it.each(["broken-json", "wrong-shape"])(
    "records a 200 with %s once and keeps the body private",
    async (kind) => {
      const { transport, request, log } = await planner();
      const raw =
        kind === "broken-json"
          ? "private diagnostic"
          : JSON.stringify({ choices: "private diagnostic" });
      transport.mockResolvedValueOnce(new Response(raw, { status: 200 }));
      const proposal = await request();
      expect(proposal.json()).toMatchObject({ live: false, warning: "MODEL" });
      expect(transport).toHaveBeenCalledTimes(1);
      expect(log).toHaveBeenCalledWith(
        {
          event: "planner.ranking",
          source: "fallback",
          lastHttpStatus: 200,
          attempts: 1,
          repairs: 0,
          warning: "MODEL",
        },
        "Planner ranking",
      );
      expect(JSON.stringify(log.mock.calls)).not.toContain("private diagnostic");
      expect(proposal.body).not.toContain("private diagnostic");
    },
  );

  it("discards a model total, restricts both prompts and charges the server's menu prices", async () => {
    const { transport, post, request, log, member } = await planner();
    transport.mockImplementation(async (_, init) => {
      const body = JSON.parse(String(init?.body));
      const prompt = JSON.parse(body.messages[1].content);
      const output = ranking(prompt);
      return response(transport.mock.calls.length === 1 ? { ...output, total: 1 } : output);
    });
    const proposal = await request();
    expect(proposal.statusCode).toBe(200);
    const { draft, choices, live, warning } = proposal.json();
    expect({ live, warning }).toEqual({ live: true, warning: "" });
    expect(transport).toHaveBeenCalledTimes(2);
    for (const [url, init] of transport.mock.calls) {
      expect(url).toBe("https://api.groq.com/openai/v1/chat/completions");
      const raw = String(init?.body);
      for (const value of [...privateValues, member, fixtureKey]) expect(raw).not.toContain(value);
      const body = JSON.parse(raw);
      const prompt = JSON.parse(body.messages[1].content);
      expect(Object.keys(prompt).sort()).toEqual(["interests", "places"]);
      expect(prompt.interests).toEqual([["history"]]);
      for (const place of prompt.places)
        expect(Object.keys(place).sort()).toEqual([
          "category",
          "district",
          "id",
          "interests",
          "period",
        ]);
      expect(body.response_format.json_schema.strict).toBe(true);
    }
    expect(log).toHaveBeenCalledWith(
      {
        event: "planner.ranking",
        source: "groq",
        lastHttpStatus: 200,
        attempts: 2,
        repairs: 1,
        warning: null,
      },
      "Planner ranking",
    );
    expect(JSON.stringify(log.mock.calls)).not.toContain(fixtureKey);
    const confirmed = await post("confirm", { draft, pins: ["p001"], remove: [] });
    expect(confirmed.statusCode).toBe(200);
    const built = confirmed.json();
    expect(built.confirmed).toBe(true);
    expect(new Set(built.tools)).toEqual(new Set(tools));
    expect(built.tools.length).toBeLessThanOrEqual(12);
    const expected = built.stops.reduce((sum: number, stop: Stop) => {
      const place = choices.find((entry: { id: string }) => entry.id === stop.id);
      return sum + place.menu.find((item: { id: string }) => item.id === stop.items[0]).price;
    }, 0);
    expect(expected).toBeGreaterThanOrEqual(60000);
    expect(built.report).toMatchObject({ errors: [], total: expected, perPerson: [expected] });
  });

  it("requires integer ratings on the server as well as in the provider schema", async () => {
    const { transport, request } = await planner();
    transport.mockImplementation(async (_, init) => {
      const body = JSON.parse(String(init?.body));
      const output = ranking(JSON.parse(body.messages[1].content));
      if (transport.mock.calls.length === 1) output.scores[0]?.ratings.splice(0, 1, 7.5);
      return response(output);
    });
    const proposal = (await request()).json();
    expect(transport).toHaveBeenCalledTimes(2);
    expect(proposal).toMatchObject({ live: true, warning: "" });
    expect(proposal.choices[0].ratings).toEqual([8]);
  });

  it("marks fallback after exactly two unsuccessful repairs, even with HTTP 200", async () => {
    const { transport, request, post, log } = await planner();
    transport.mockImplementation(async () => response({ scores: [] }));
    const proposal = (await request()).json();
    expect(transport).toHaveBeenCalledTimes(3);
    expect(proposal).toMatchObject({ live: false, warning: "REPAIRS" });
    expect(proposal.choices.length).toBeGreaterThanOrEqual(8);
    expect((await post("save", { draft: proposal.draft, stops: [] })).statusCode).toBe(409);
    expect(log).toHaveBeenCalledWith(
      {
        event: "planner.ranking",
        source: "fallback",
        lastHttpStatus: 200,
        attempts: 3,
        repairs: 2,
        warning: "REPAIRS",
      },
      "Planner ranking",
    );
  });

  it("keeps provider diagnostics, request inputs and credentials out of fallback evidence", async () => {
    const { transport, request, log } = await planner();
    transport.mockResolvedValueOnce(new Response("fixture diagnostic", { status: 503 }));
    const proposal = await request();
    expect(proposal.json()).toMatchObject({ live: false, warning: "MODEL" });
    expect(transport).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith(
      {
        event: "planner.ranking",
        source: "fallback",
        lastHttpStatus: 503,
        attempts: 1,
        repairs: 0,
        warning: "MODEL",
      },
      "Planner ranking",
    );
    for (const value of [...privateValues, fixtureKey, "fixture diagnostic"]) {
      expect(proposal.body).not.toContain(value);
      expect(JSON.stringify(log.mock.calls)).not.toContain(value);
    }
  });

  it("distinguishes intentional offline ranking from a fallback", async () => {
    const { transport, request, log } = await planner(false);
    expect((await request()).json()).toMatchObject({ live: false, warning: "" });
    expect(transport).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith(
      {
        event: "planner.ranking",
        source: "offline",
        lastHttpStatus: null,
        attempts: 0,
        repairs: 0,
        warning: null,
      },
      "Planner ranking",
    );
  });
});

describe("KAN-31 · shared request limits", () => {
  const day = { ...trip, caps: [trip.budget] };
  it("allows the twelfth tool, blocks the thirteenth and never starts another model call", async () => {
    const fake = vi.fn<Model>(async (prompt) => ranking(prompt));
    const run = new Run();
    const choices = await propose(run, day, [["history"]], null, fake);
    buildSchedule(run, day, choices, [], null);
    expect(new Set(run.log.map((row) => row.tool))).toEqual(new Set(tools));
    const read = vi.fn(() => []);
    for (let i = run.log.length; i < 12; i++) run.tool("get_menu", { place: "p001" }, read);
    expect(run.warning).toBe("");
    expect(run.log.at(-1)?.seq).toBe(12);
    await propose(run, { ...day, date: "2035-12-19" }, [["history"]], null, fake);
    expect(run.log).toHaveLength(12);
    expect(run.warning).toBe("TOOLS");
    expect(fake).toHaveBeenCalledTimes(1);
  });

  it("aborts a stalled retry at the original 90-second deadline", async () => {
    vi.useFakeTimers();
    const fake = vi
      .fn<Model>()
      .mockImplementationOnce(
        () => new Promise((resolve) => setTimeout(() => resolve({ scores: [] }), 35000)),
      )
      .mockImplementationOnce(() => new Promise(() => {}));
    const run = new Run();
    const result = propose(run, day, [["history"]], null, fake);
    await vi.advanceTimersByTimeAsync(89999);
    expect(fake).toHaveBeenCalledTimes(2);
    const signal = fake.mock.calls[1]?.[1];
    expect(signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await result;
    expect(signal?.aborted).toBe(true);
    expect(run.warning).toBe("TIME");
    expect(run.repairs).toBe(1);
    expect(fake).toHaveBeenCalledTimes(2);
  });
});
