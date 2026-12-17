import { afterEach, expect, it, vi } from "vitest";
import { ZodError } from "zod";
import { propose, Run } from "../src/planner/agent.js";
import { configuredModel } from "../src/planner/provider.js";

const prompt = {
  interests: [["art"], ["food"]],
  places: Array.from({ length: 10 }, (_, i) => ({
    id: `p${String(i + 1).padStart(3, "0")}`,
    category: "museum",
    district: "Quận 3",
    interests: ["art"],
    period: "morning",
  })),
};

function mockTransport() {
  const send = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", send);
  vi.stubEnv("GROQ_API_KEY", "test-placeholder");
  vi.stubEnv("GROQ_MODEL", "openai/gpt-oss-20b");
  vi.stubEnv("ATP_LIVE_MODEL", "1");
  expect(configuredModel()).toBeUndefined();
  vi.stubEnv("NODE_ENV", "development");
  return send;
}
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("rejects malformed ranking JSON inside a successful provider response", async () => {
  const send = mockTransport();
  send.mockResolvedValueOnce(Response.json({ choices: [{ message: { content: '{"scores":[' } }] }));
  const model = configuredModel();
  if (!model) throw new Error("Missing mock");
  await expect(model(prompt, new AbortController().signal)).rejects.toThrow(SyntaxError);
  expect(send).toHaveBeenCalledTimes(1);
});

const unsolicitedCalls = [
  { tool_calls: [{ type: "function", function: { name: "save_plan", arguments: "{}" } }] },
  { tool_calls: [{ type: "function", function: { name: "get_menu", arguments: "{}" } }] },
  { function_call: { name: "share_plan", arguments: "{}" } },
];

const scores = prompt.places.slice(0, 8).map(({ id, period }) => ({
  id,
  period,
  ratings: [8, 5],
  reason: "Art",
}));

function reply(extra: object) {
  const message = { role: "assistant", content: JSON.stringify({ scores }), ...extra };
  return Response.json({ choices: [{ message }] });
}

it.each(unsolicitedCalls)(
  "rejects unsolicited provider calls even with valid rankings (case %#)",
  async (call) => {
    const send = mockTransport();
    send.mockResolvedValueOnce(reply(call));
    const record = vi.fn();
    const model = configuredModel(record);
    if (!model) throw new Error("Missing mock");
    await expect(model(prompt, new AbortController().signal)).rejects.toThrow(ZodError);
    expect(record).toHaveBeenCalledTimes(1);
    expect(record).toHaveBeenCalledWith(expect.objectContaining({ status: 200 }));
    expect(send).toHaveBeenCalledTimes(1);
  },
);

it.each([{ tool_calls: null }, { tool_calls: [] }])(
  "accepts assistant rankings with no requested actions (case %#)",
  async (fields) => {
    const send = mockTransport();
    send.mockResolvedValueOnce(reply({ ...fields, function_call: null }));
    const model = configuredModel();
    if (!model) throw new Error("Missing mock");
    await expect(model(prompt, new AbortController().signal)).resolves.toEqual({ scores });
  },
);

it.each(unsolicitedCalls)(
  "falls back in propose without dispatching a provider call (case %#)",
  async (call) => {
    const send = mockTransport();
    send.mockResolvedValueOnce(reply(call));
    const trip = {
      date: "2035-12-18",
      start: "08:00",
      end: "18:00",
      origin: "p001",
      budget: 600000,
      caps: [300000, 300000],
    };
    const run = new Run();
    const fallback = await propose(new Run(), trip, prompt.interests, null);
    expect(fallback.length).toBeGreaterThanOrEqual(8);
    const choices = await propose(run, trip, prompt.interests, null, configuredModel());
    expect(run.warning).toBe("MODEL");
    expect(run.repairs).toBe(0);
    expect(send).toHaveBeenCalledTimes(1);
    expect(run.log.map(({ tool }) => tool)).toEqual([
      "get_profile",
      "get_weather",
      "search_places",
    ]);
    expect(choices).toEqual(fallback);
  },
);

it("constrains the Groq response to the shortlist and group size and records numeric usage", async () => {
  const send = mockTransport();
  send.mockResolvedValueOnce(
    Response.json(
      {
        choices: [{ message: { content: JSON.stringify({ scores }) } }],
        usage: { prompt_tokens: 700, completion_tokens: 301 },
      },
      { headers: { "x-ratelimit-limit-tokens": "8000", "x-ratelimit-remaining-tokens": "6000" } },
    ),
  );
  const record = vi.fn();
  const model = configuredModel(record);
  expect(await model?.(prompt, new AbortController().signal)).toEqual({ scores });
  const body = JSON.parse(String(send.mock.calls[0]?.[1]?.body));
  expect(body.response_format.json_schema.strict).toBe(true);
  const list = body.response_format.json_schema.schema.properties.scores;
  expect(list).toMatchObject({ minItems: 8, maxItems: 12 });
  expect(list.items.properties.id.enum).toEqual(prompt.places.map((p) => p.id));
  expect(list.items.properties.ratings).toMatchObject({ minItems: 2, maxItems: 2 });
  expect(record).toHaveBeenCalledWith({
    status: 200,
    promptTokens: 700,
    completionTokens: 301,
    tokenLimit: 8000,
    remainingTokens: 6000,
  });
});

it("stops on a long rate limit without exposing the provider response or trying a different model", async () => {
  const send = mockTransport();
  send.mockResolvedValueOnce(
    new Response("private diagnostic", { status: 429, headers: { "retry-after": "90" } }),
  );
  const model = configuredModel();
  if (!model) throw new Error("Missing mock");
  await expect(model(prompt, new AbortController().signal)).rejects.toThrow(
    /^Ranking unavailable$/,
  );
  expect(send).toHaveBeenCalledTimes(1);
});

it("retries once with a non-strict json_schema after Groq 400 json_validate_failed", async () => {
  const send = mockTransport();
  send
    .mockResolvedValueOnce(
      Response.json(
        { error: { code: "json_validate_failed", message: "Failed to generate JSON" } },
        { status: 400 },
      ),
    )
    .mockResolvedValueOnce(
      Response.json({
        choices: [{ message: { content: JSON.stringify({ scores }) } }],
        usage: { prompt_tokens: 720, completion_tokens: 340 },
      }),
    );
  const record = vi.fn();
  const model = configuredModel(record);
  if (!model) throw new Error("Missing mock");
  await expect(model(prompt, new AbortController().signal)).resolves.toEqual({ scores });
  expect(send).toHaveBeenCalledTimes(2);
  const firstBody = JSON.parse(String(send.mock.calls[0]?.[1]?.body));
  const secondBody = JSON.parse(String(send.mock.calls[1]?.[1]?.body));
  expect(firstBody.response_format.json_schema.strict).toBe(true);
  expect(secondBody.response_format.json_schema.strict).toBe(false);
  expect(secondBody.response_format.json_schema.schema.properties.scores).toMatchObject({
    minItems: 8,
    maxItems: 12,
  });
  expect(record).toHaveBeenCalledTimes(1);
  expect(record).toHaveBeenCalledWith(expect.objectContaining({ status: 200 }));
});

it("does not retry non-validation HTTP 400 errors and hides provider diagnostics", async () => {
  const send = mockTransport();
  send.mockResolvedValueOnce(
    new Response('{"error":{"code":"invalid_request_error","message":"secret detail"}}', {
      status: 400,
    }),
  );
  const model = configuredModel();
  if (!model) throw new Error("Missing mock");
  await expect(model(prompt, new AbortController().signal)).rejects.toThrow(
    /^Ranking unavailable$/,
  );
  expect(send).toHaveBeenCalledTimes(1);
});
