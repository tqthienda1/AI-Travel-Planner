import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { afterEach, expect, it } from "vitest";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const base = {
  asOf: "2026-12-14",
  dates: ["2026-12-14"],
  startingPoint: "p014",
  hours: { from: "08:00", to: "18:00" },
  budget: { kind: "individual", amount: 300000 },
  interests: { me: ["history", "culture"] },
};

// The subprocess never opens a socket, even when exercising the live-only CLI.
const transport = `
let count = 0;
globalThis.fetch = async (url, init) => {
  if (url !== "https://api.groq.com/openai/v1/chat/completions") process.exit(99);
  if (++count === 2 && process.env.FAIL_SECOND) return new Response(null, {status: 503});
  const body = JSON.parse(init.body);
  if (process.env.REJECT_STRICT && body.response_format.json_schema.strict) {
    return Response.json({error: {code: "json_validate_failed"}}, {status: 400});
  }
  const prompt = JSON.parse(body.messages[1].content);
  const scores = prompt.places.slice(0, 8).map(({id, period}) => ({
    id, period, ratings: [8], reason: "History",
  }));
  return Response.json({
    choices: [{message: {content: JSON.stringify({scores})}}],
    usage: {prompt_tokens: 800, completion_tokens: 400}
  }, {headers: {"x-ratelimit-limit-tokens": "120000", "x-ratelimit-remaining-tokens": "0"}});
};
`;

function batch(requests: object[], mode: "offline" | "missing" | "mock" | "fail" | "repair") {
  const dir = mkdtempSync(join(tmpdir(), "planner external "));
  dirs.push(dir);
  const data = join(dir, "published data");
  cpSync(join(root, "data/atp-data-export"), data, { recursive: true });
  const input = join(dir, "external requests.jsonl");
  const out = join(dir, "results");
  writeFileSync(
    input,
    requests.map((r, i) => JSON.stringify({ ...r, id: `new-${i}` })).join("\r\n"),
  );
  const mock = join(dir, "transport.mjs");
  writeFileSync(mock, transport);
  const env = {
    ...process.env,
    NODE_ENV: "production",
    ATP_LIVE_MODEL: mode === "missing" || mode === "offline" ? "0" : "1",
    REJECT_STRICT: mode === "repair" ? "1" : "",
    GROQ_API_KEY: randomUUID(),
    GROQ_MODEL: "mock-model",
    FAIL_SECOND: mode === "fail" ? "1" : "",
  };
  const result = spawnSync(
    process.execPath,
    [
      "--import",
      pathToFileURL(mock).href,
      "--import",
      "tsx",
      "apps/api/src/planner/cli.ts",
      data,
      input,
      out,
      ...(mode === "offline" ? [] : ["--require-model"]),
    ],
    { cwd: root, env, encoding: "utf8", timeout: 15000 },
  );
  if (result.error) throw result.error;
  function rows(name: string) {
    return readFileSync(join(out, `${name}.jsonl`), "utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
  }
  return { result, rows };
}

it("accepts explicit null and zero caps without charging the group above its lowest cap", () => {
  const { result, rows } = batch(
    [
      {
        ...base,
        budget: {
          kind: "group",
          total: 600000,
          members: [
            { id: "a", cap: null },
            { id: "b", cap: 0 },
          ],
        },
        interests: { a: ["history"], b: ["culture"] },
      },
    ],
    "offline",
  );
  expect(result.status, result.stderr).toBe(0);
  const [plan] = rows("plans");
  expect(plan.stops.length).toBeGreaterThan(0);
  expect(plan.perPersonCost).toEqual({ a: 0, b: 0 });
}, 20000);

it("refuses offline substitution when the marking command lacks model opt-in", () => {
  const { result } = batch([base], "missing");
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("--require-model");
}, 20000);

it("counts quota wait in elapsed time and matches plan counters to the actual tool log", () => {
  const { result, rows } = batch([base, base], "mock");
  expect(result.status, result.stderr).toBe(0);
  const plans = rows("plans");
  expect(plans).toHaveLength(2);
  expect(plans[1].seconds).toBeGreaterThanOrEqual(0.8);
  const calls = rows("tool-log");
  for (const plan of plans) {
    const log = calls.filter((row) => row.requestId === plan.requestId);
    expect(log.length).toBe(plan.toolCalls);
    expect(log.length).toBeLessThanOrEqual(12);
    expect(log.at(-1)?.tool).toBe("validate_plan");
  }
  expect(rows("audit").map((row) => row.mode)).toEqual(["groq", "groq"]);
}, 20000);

it("forwards schema repair through CLI pacing after Groq rejects strict generation", () => {
  const { result, rows } = batch([base], "repair");
  const [audit] = rows("audit");
  expect(audit.calls.map((call: { status: number }) => call.status)).toEqual([400, 200]);
  expect(result.status, result.stderr).toBe(0);
  expect(audit.warning).toBe("");
  expect(rows("plans")[0].stops.length).toBeGreaterThan(0);
  expect(rows("tool-log").at(-1)?.tool).toBe("validate_plan");
}, 20000);

it("keeps completed output and exits nonzero when a later model request fails", () => {
  const { result, rows } = batch([base, base], "fail");
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("Groq request failed");
  expect(rows("plans").map((row) => row.requestId)).toEqual(["new-0"]);
  expect(rows("tool-log").at(-1)?.tool).toBe("validate_plan");
  expect(rows("audit")[0].warning).toBe("");
}, 20000);
