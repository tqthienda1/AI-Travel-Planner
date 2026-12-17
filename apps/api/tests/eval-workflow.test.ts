import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../../../", import.meta.url));

function readIds(filePath: string): string[] {
  return readFileSync(filePath, "utf8")
    .trim()
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0)
    .map((line) => (JSON.parse(line) as { id: string }).id);
}

describe("live eval CI workflow and request selector (KAN-54)", () => {
  it("selects the expected subset and full request sets without altering source files", () => {
    const outSubset = mkdtempSync(join(tmpdir(), "eval-subset-"));
    const outFull = mkdtempSync(join(tmpdir(), "eval-full-"));
    try {
      execFileSync(
        process.execPath,
        ["scripts/select-eval-requests.mjs", "--mode", "subset", "--out-dir", outSubset],
        { cwd: root },
      );
      expect(readIds(join(outSubset, "dev-requests.jsonl"))).toEqual([
        "d01",
        "d02",
        "d03",
        "d05",
        "d08",
      ]);
      expect(readIds(join(outSubset, "own-requests.jsonl"))).toEqual([
        "o01",
        "o02",
        "o03",
        "o04",
        "o05",
      ]);

      execFileSync(
        process.execPath,
        ["scripts/select-eval-requests.mjs", "--mode", "full", "--out-dir", outFull],
        { cwd: root },
      );
      expect(readIds(join(outFull, "dev-requests.jsonl"))).toHaveLength(12);
      expect(readIds(join(outFull, "own-requests.jsonl"))).toHaveLength(12);
    } finally {
      rmSync(outSubset, { recursive: true, force: true });
      rmSync(outFull, { recursive: true, force: true });
    }
  });

  it("enforces live model eval on dev and own requests with no bypasses", () => {
    const workflow = readFileSync(join(root, ".github/workflows/eval.yml"), "utf8");

    expect(workflow).toContain("name: eval");
    expect(workflow).toContain("pull_request:");
    expect(workflow).toContain('"pa4*"');
    expect(workflow).toContain('ATP_LIVE_MODEL: "1"');
    expect(workflow).toContain("secrets.GROQ_API_KEY");
    expect(workflow).toContain(
      'pnpm agent data/atp-data-export "$RUNNER_TEMP/eval-inputs/dev-requests.jsonl"',
    );
    expect(workflow).toContain(
      'pnpm agent data/atp-data-export "$RUNNER_TEMP/eval-inputs/own-requests.jsonl"',
    );
    expect(workflow).toContain("node data/travel-eval/eval.mjs");
    const commands = workflow.split("\n").filter((line) => line.includes("run: pnpm agent "));
    expect(commands).toHaveLength(2);
    for (const command of commands) expect(command.trim()).toMatch(/ --require-model$/);
    expect(workflow).not.toContain("continue-on-error");
    expect(workflow).not.toContain("|| true");
    expect(workflow).not.toMatch(/gsk_[A-Za-z0-9]{10,}/);
  });
});
