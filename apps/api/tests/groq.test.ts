import { afterEach, expect, it, vi } from "vitest";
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

it.each([
  { tool_calls: [{ type: "function", function: { name: "save_plan", arguments: "{}" } }] },
  { tool_calls: [{ type: "function", function: { name: "get_menu", arguments: "{}" } }] },
  { function_call: { name: "share_plan", arguments: "{}" } },
])("rejects unsolicited provider calls even with valid rankings (case %#)", async (call) => {
  const send = mockTransport();
  const scores = prompt.places.slice(0, 8).map(({ id, period }) => ({
    id,
    period,
    ratings: [8, 5],
    reason: "Art",
  }));
  const message = {
    content: JSON.stringify({ scores }),
    ...call,
  };
  send.mockResolvedValueOnce(Response.json({ choices: [{ message }] }));
  const model = configuredModel();
  if (!model) throw new Error("Missing mock");
  await expect(model(prompt, new AbortController().signal)).rejects.toThrow();
  expect(send).toHaveBeenCalledTimes(1);
});

it("constrains the Groq response to the shortlist and group size and records numeric usage", async () => {
  const send = mockTransport();
  const scores = prompt.places
    .slice(0, 8)
    .map((p) => ({ id: p.id, ratings: [8, 5], period: p.period, reason: "Art" }));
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
