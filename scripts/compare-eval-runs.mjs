#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

function parseArgs(argv) {
  const runs = [];
  let jsonOut = null;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--run") {
      if (i + 1 >= argv.length) {
        console.error("--run requires a directory path");
        process.exit(2);
      }
      runs.push(resolve(argv[++i]));
    } else if (arg === "--json") {
      if (i + 1 >= argv.length) {
        console.error("--json requires a file path");
        process.exit(2);
      }
      jsonOut = resolve(argv[++i]);
    } else {
      console.error(`Unknown argument: ${arg}`);
      process.exit(2);
    }
  }
  if (runs.length < 2) {
    console.error("Provide at least two --run <dir> arguments.");
    process.exit(2);
  }
  return { runs, jsonOut };
}

function readJsonl(filePath) {
  if (!existsSync(filePath)) return [];
  return readFileSync(filePath, "utf8")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => JSON.parse(line));
}

function summarizeRun(runDir) {
  const reportPath = join(runDir, "report.json");
  if (!existsSync(reportPath)) {
    throw new Error(`Missing report.json in ${runDir}`);
  }
  const report = JSON.parse(readFileSync(reportPath, "utf8"));
  const plans = readJsonl(join(runDir, "plans.jsonl"));
  const audit = readJsonl(join(runDir, "audit.jsonl"));

  const requestIds = new Set();
  for (const plan of plans) {
    if (typeof plan.requestId === "string") requestIds.add(plan.requestId);
  }
  const failedById = new Set();
  for (const v of report.violations ?? []) {
    if (typeof v.request === "string") {
      requestIds.add(v.request);
      failedById.add(v.request);
    }
  }
  for (const t of report.toolProblems ?? []) {
    if (typeof t.request === "string") {
      requestIds.add(t.request);
      failedById.add(t.request);
    }
  }

  const statuses = {};
  for (const id of [...requestIds].sort()) {
    statuses[id] = failedById.has(id) ? "fail" : "pass";
  }

  let promptTokens = 0;
  let completionTokens = 0;
  let modelCalls = 0;
  for (const row of audit) {
    for (const call of row.calls ?? []) {
      modelCalls++;
      promptTokens += Number(call.promptTokens ?? 0);
      completionTokens += Number(call.completionTokens ?? 0);
    }
  }

  return {
    dir: runDir,
    pass: Boolean(report.pass),
    requests: Number(report.requests ?? requestIds.size),
    plansRead: Number(report.plansRead ?? plans.length),
    statuses,
    toolStructureRate: report.metrics?.toolStructure?.rate ?? null,
    toolCorrect: report.metrics?.toolStructure?.correct ?? null,
    toolTotal: report.metrics?.toolStructure?.total ?? null,
    p90Seconds: report.metrics?.p90Seconds ?? null,
    slowestSeconds: report.metrics?.slowestSeconds ?? null,
    mostToolCalls: report.metrics?.mostToolCalls ?? null,
    tokens: {
      modelCalls,
      promptTokens,
      completionTokens,
      totalTokens: promptTokens + completionTokens,
    },
  };
}

export function compareEvalRuns(runDirs) {
  const runs = runDirs.map(summarizeRun);
  const allIds = [...new Set(runs.flatMap((r) => Object.keys(r.statuses)))].sort();

  const changedIds = [];
  for (const id of allIds) {
    const outcomes = new Set(runs.map((r) => r.statuses[id] ?? "missing"));
    if (outcomes.size > 1) changedIds.push(id);
  }

  const rates = runs.map((r) => r.toolStructureRate).filter((x) => typeof x === "number");
  const p90s = runs.map((r) => r.p90Seconds).filter((x) => typeof x === "number");
  const totalTokensList = runs.map((r) => r.tokens.totalTokens);
  const avgTokens =
    totalTokensList.length > 0
      ? Math.round(totalTokensList.reduce((a, b) => a + b, 0) / totalTokensList.length)
      : 0;

  return {
    runCount: runs.length,
    totalRequestIds: allIds.length,
    changedRequests: changedIds.length,
    changedIds,
    toolStructureRate: {
      min: rates.length ? Math.min(...rates) : null,
      max: rates.length ? Math.max(...rates) : null,
    },
    p90Seconds: {
      min: p90s.length ? Math.min(...p90s) : null,
      max: p90s.length ? Math.max(...p90s) : null,
    },
    averageTotalTokens: avgTokens,
    estimatedFreeTierCostUsd: 0,
    runs,
  };
}

function formatPct(rate) {
  return typeof rate === "number" ? `${(rate * 100).toFixed(1)}%` : "n/a";
}

function main() {
  const { runs, jsonOut } = parseArgs(process.argv.slice(2));
  const summary = compareEvalRuns(runs);

  console.log(`Compared ${summary.runCount} eval runs (${summary.totalRequestIds} request IDs)`);
  console.log(
    `Changed between pass and fail: ${summary.changedRequests}${summary.changedIds.length ? ` (${summary.changedIds.join(", ")})` : ""}`,
  );
  console.log(
    `Tool-structure rate range: ${formatPct(summary.toolStructureRate.min)} .. ${formatPct(summary.toolStructureRate.max)}`,
  );
  console.log(
    `p90 seconds range: ${summary.p90Seconds.min ?? "n/a"} s .. ${summary.p90Seconds.max ?? "n/a"} s`,
  );
  console.log(
    `Average model tokens per batch: ${summary.averageTotalTokens} (Groq Free Plan cost: $${summary.estimatedFreeTierCostUsd.toFixed(2)})`,
  );
  summary.runs.forEach((r, idx) => {
    const passed = Object.values(r.statuses).filter((s) => s === "pass").length;
    console.log(
      `  Run ${idx + 1}: pass=${r.pass} (${passed}/${r.requests} clean), tool=${formatPct(r.toolStructureRate)} (${r.toolCorrect ?? "?"}/${r.toolTotal ?? "?"}), p90=${r.p90Seconds ?? "n/a"} s, tokens=${r.tokens.totalTokens}`,
    );
  });

  if (jsonOut) {
    writeFileSync(jsonOut, `${JSON.stringify(summary, null, 2)}\n`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
