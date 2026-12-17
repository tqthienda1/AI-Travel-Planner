import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../../../", import.meta.url));

function writeRunFixture(
  dir: string,
  opts: {
    pass: boolean;
    rate: number;
    correct: number;
    total: number;
    p90: number;
    violations?: Array<{ request: string; rule: string }>;
    tokens?: number;
  },
) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, "plans.jsonl"),
    `${[
      JSON.stringify({ requestId: "d01", stops: [], perPersonCost: { me: 0 }, toolCalls: 6 }),
      JSON.stringify({ requestId: "d02", stops: [], perPersonCost: { me: 0 }, toolCalls: 6 }),
    ].join("\n")}\n`,
  );
  writeFileSync(
    join(dir, "report.json"),
    JSON.stringify({
      pass: opts.pass,
      requests: 2,
      plansRead: 2,
      metrics: {
        toolStructure: { correct: opts.correct, total: opts.total, rate: opts.rate },
        p90Seconds: opts.p90,
        slowestSeconds: opts.p90,
        mostToolCalls: 6,
      },
      violations: opts.violations ?? [],
      toolProblems: [],
    }),
  );
  writeFileSync(
    join(dir, "audit.jsonl"),
    `${JSON.stringify({
      requestId: "d01",
      calls: [{ promptTokens: opts.tokens ?? 700, completionTokens: 300 }],
    })}\n`,
  );
}

describe("eval run comparator (KAN-55)", () => {
  it("reports zero changed requests when all three runs pass identically", () => {
    const base = mkdtempSync(join(tmpdir(), "kan55-stable-"));
    try {
      const r1 = join(base, "r1");
      const r2 = join(base, "r2");
      const r3 = join(base, "r3");
      const outJson = join(base, "summary.json");
      writeRunFixture(r1, { pass: true, rate: 1, correct: 12, total: 12, p90: 1.5, tokens: 800 });
      writeRunFixture(r2, { pass: true, rate: 0.9, correct: 9, total: 10, p90: 2.2, tokens: 900 });
      writeRunFixture(r3, { pass: true, rate: 1, correct: 12, total: 12, p90: 1.8, tokens: 1000 });

      execFileSync(
        process.execPath,
        ["scripts/compare-eval-runs.mjs", "--run", r1, "--run", r2, "--run", r3, "--json", outJson],
        { cwd: root },
      );

      const summary = JSON.parse(readFileSync(outJson, "utf8"));
      expect(summary.runCount).toBe(3);
      expect(summary.changedRequests).toBe(0);
      expect(summary.changedIds).toEqual([]);
      expect(summary.toolStructureRate).toEqual({ min: 0.9, max: 1 });
      expect(summary.p90Seconds).toEqual({ min: 1.5, max: 2.2 });
      expect(summary.averageTotalTokens).toBe(1200);
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });

  it("detects request IDs that flip between pass and fail across runs", () => {
    const base = mkdtempSync(join(tmpdir(), "kan55-flaky-"));
    try {
      const r1 = join(base, "r1");
      const r2 = join(base, "r2");
      const r3 = join(base, "r3");
      const outJson = join(base, "summary.json");
      writeRunFixture(r1, { pass: true, rate: 1, correct: 12, total: 12, p90: 1.2 });
      writeRunFixture(r2, {
        pass: false,
        rate: 0.85,
        correct: 11,
        total: 13,
        p90: 3.4,
        violations: [{ request: "d02", rule: "REPAIRS" }],
      });
      writeRunFixture(r3, { pass: true, rate: 0.95, correct: 19, total: 20, p90: 2.0 });

      execFileSync(
        process.execPath,
        ["scripts/compare-eval-runs.mjs", "--run", r1, "--run", r2, "--run", r3, "--json", outJson],
        { cwd: root },
      );

      const summary = JSON.parse(readFileSync(outJson, "utf8"));
      expect(summary.changedRequests).toBe(1);
      expect(summary.changedIds).toEqual(["d02"]);
      expect(summary.toolStructureRate).toEqual({ min: 0.85, max: 1 });
      expect(summary.p90Seconds).toEqual({ min: 1.2, max: 3.4 });
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });
});
