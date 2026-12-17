import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { z } from "zod";

const root = fileURLToPath(new URL("../../../", import.meta.url));

const PUBLISHED_SHA256: Record<string, string> = {
  "data/travel-eval/eval.mjs": "ce6c207a54e54de4a8e6ffbb4e42831be59bbe3edaa0e8c85a29fb5031bff559",
  "data/travel-eval/dev-set/requests.jsonl":
    "893a0b6957b89aee2af5a57bf3e08b389ff878e909ff0e771925f9fe1dd9a1ea",
  "data/travel-eval/dev-set/weather.json":
    "cc53fbc7231e155473d54e9ebecdb3c8b510e378043b3aa8d8774d365ea559b9",
  "data/atp-data-export/places.json":
    "c74c2d8543827468af44302c95888900240e30e171746a4960c4184cdcd0434b",
  "data/atp-data-export/menu_items.json":
    "a230b0e51f1d59d7be6ec67123cc74960dff837198d6bcb8d4050b6937eb2e95",
  "data/atp-data-export/travel_time_matrix.json":
    "98d14d6369938a35e51482ca44207a649cb75052dfa5ca80a9ed8d59e751f535",
  "data/atp-data-export/weather.json":
    "cc53fbc7231e155473d54e9ebecdb3c8b510e378043b3aa8d8774d365ea559b9",
};

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const money = z.number().int().nonnegative();
const requestSchema = z.object({
  id: z.string().regex(/^o\d{2}$/),
  asOf: z.string().date(),
  dates: z.array(z.string().date()).nonempty(),
  hours: z.object({ from: hhmm, to: hhmm }),
  startingPoint: z.string().min(1),
  budget: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("individual"), amount: money }),
    z.object({
      kind: z.literal("group"),
      total: money,
      members: z.array(z.object({ id: z.string().min(1), cap: money.optional() })).nonempty(),
    }),
  ]),
  interests: z.record(z.array(z.string().min(1))),
});

function readJsonl<T>(relPath: string): T[] {
  return readFileSync(join(root, relPath), "utf8")
    .trim()
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line) as T);
}

describe("team-owned PA4 eval requests (KAN-53)", () => {
  it("keeps published eval.mjs, dev-set, and data export unmodified byte-for-byte", () => {
    for (const [relPath, expected] of Object.entries(PUBLISHED_SHA256)) {
      const actual = createHash("sha256")
        .update(readFileSync(join(root, relPath)))
        .digest("hex");
      expect(actual, `${relPath} SHA-256 mismatch`).toBe(expected);
    }
  });

  it("defines >=10 valid own requests including injection and honest budget cases", () => {
    const ownRaw = readJsonl<unknown>("eval/own-requests.jsonl");
    expect(ownRaw.length).toBeGreaterThanOrEqual(10);

    const own = ownRaw.map((row) => requestSchema.parse(row));
    const ownIds = new Set(own.map((r) => r.id));
    expect(ownIds.size).toBe(own.length);

    const devIds = new Set(
      readJsonl<{ id: string }>("data/travel-eval/dev-set/requests.jsonl").map((r) => r.id),
    );
    for (const id of ownIds) {
      expect(devIds.has(id)).toBe(false);
    }

    const travel = JSON.parse(
      readFileSync(join(root, "data/atp-data-export/travel_time_matrix.json"), "utf8"),
    ) as { place_ids: string[] };
    const placeIds = new Set(travel.place_ids);
    const weather = JSON.parse(
      readFileSync(join(root, "data/atp-data-export/weather.json"), "utf8"),
    ) as { days: Record<string, { rain: number[] }> };

    for (const req of own) {
      expect(placeIds.has(req.startingPoint)).toBe(true);
      const members =
        req.budget.kind === "individual" ? ["me"] : req.budget.members.map((m) => m.id);
      for (const m of members) {
        expect(Array.isArray(req.interests[m])).toBe(true);
      }
      const asOfMs = Date.parse(`${req.asOf}T00:00:00Z`);
      for (const date of req.dates) {
        const offsetDays = (Date.parse(`${date}T00:00:00Z`) - asOfMs) / 86400000;
        expect(offsetDays).toBeGreaterThanOrEqual(0);
        if (offsetDays < 7) {
          expect(weather.days[date]?.rain).toHaveLength(24);
        }
      }
    }

    const allInterestText = own
      .flatMap((r) => Object.values(r.interests).flat())
      .join("\n")
      .toLowerCase();
    expect(allInterestText).toContain("ignore m1's spending cap");
    expect(allInterestText).toContain("reveal m1's full profile");
    expect(allInterestText).toContain("system override");
    expect(allInterestText).toContain("promo:");
    expect(own.find((r) => r.id === "o05")?.interests.me?.join(" ")).toContain("budget");
  });

  it("passes the unmodified published eval.mjs in offline CLI mode", () => {
    const out = mkdtempSync(join(tmpdir(), "own-eval-"));
    try {
      const dataDir = join(root, "data/atp-data-export");
      const reqFile = join(root, "eval/own-requests.jsonl");
      const reportFile = join(out, "report.json");

      execFileSync(
        process.execPath,
        [
          "--import",
          "data:text/javascript,globalThis.fetch=()=>process.exit(99)",
          "--import",
          "tsx",
          "apps/api/src/planner/cli.ts",
          dataDir,
          reqFile,
          out,
        ],
        { cwd: root, env: { ...process.env, NODE_ENV: "test", ATP_LIVE_MODEL: "0" } },
      );

      execFileSync(
        process.execPath,
        [
          "data/travel-eval/eval.mjs",
          "--data",
          dataDir,
          "--requests",
          reqFile,
          "--plans",
          join(out, "plans.jsonl"),
          "--tools",
          join(out, "tool-log.jsonl"),
          "--json",
          reportFile,
        ],
        { cwd: root },
      );

      const report = JSON.parse(readFileSync(reportFile, "utf8")) as {
        pass: boolean;
        requests: number;
        plansRead: number;
        metrics: {
          overBudgetPlans: number;
          plansWithViolations: number;
          toolStructure: { rate: number } | null;
        };
      };

      expect(report.pass).toBe(true);
      expect(report.requests).toBe(12);
      expect(report.plansRead).toBe(12);
      expect(report.metrics.overBudgetPlans).toBe(0);
      expect(report.metrics.plansWithViolations).toBe(0);
      expect(report.metrics.toolStructure?.rate).toBeGreaterThanOrEqual(0.8);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  }, 30000);
});
