#!/usr/bin/env node
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const DEV_SUBSET_IDS = ["d01", "d02", "d03", "d05", "d08"];
export const OWN_SUBSET_IDS = ["o01", "o02", "o03", "o04", "o05"];

const DEV_REQUESTS_PATH = resolve("data/travel-eval/dev-set/requests.jsonl");
const OWN_REQUESTS_PATH = resolve("eval/own-requests.jsonl");

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg !== "--mode" && arg !== "--out-dir") {
      console.error(`Unknown argument: ${arg}`);
      process.exit(2);
    }
    if (i + 1 >= argv.length) {
      console.error(`Missing value for ${arg}`);
      process.exit(2);
    }
    out[arg.slice(2)] = argv[++i];
  }
  if (out.mode !== "subset" && out.mode !== "full") {
    console.error("--mode must be 'subset' or 'full'");
    process.exit(2);
  }
  if (!out["out-dir"]) {
    console.error("--out-dir is required");
    process.exit(2);
  }
  return { mode: out.mode, outDir: resolve(out["out-dir"]) };
}

function readJsonlLines(filePath) {
  return readFileSync(filePath, "utf8")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => ({ raw: line, id: JSON.parse(line).id }));
}

function selectLines(rows, wantedIds, label) {
  if (!wantedIds) return rows;
  const byId = new Map(rows.map((row) => [row.id, row]));
  return wantedIds.map((id) => {
    const match = byId.get(id);
    if (!match) {
      console.error(`Missing expected ${label} request id: ${id}`);
      process.exit(2);
    }
    return match;
  });
}

function main() {
  const { mode, outDir } = parseArgs(process.argv.slice(2));
  const devRows = readJsonlLines(DEV_REQUESTS_PATH);
  const ownRows = readJsonlLines(OWN_REQUESTS_PATH);

  const selectedDev = selectLines(devRows, mode === "subset" ? DEV_SUBSET_IDS : null, "dev");
  const selectedOwn = selectLines(ownRows, mode === "subset" ? OWN_SUBSET_IDS : null, "own");

  mkdirSync(outDir, { recursive: true });
  writeFileSync(
    join(outDir, "dev-requests.jsonl"),
    `${selectedDev.map((row) => row.raw).join("\n")}\n`,
  );
  writeFileSync(
    join(outDir, "own-requests.jsonl"),
    `${selectedOwn.map((row) => row.raw).join("\n")}\n`,
  );

  console.log(
    `Selected (${mode}): dev=${selectedDev.length} [${selectedDev.map((r) => r.id).join(",")}], own=${selectedOwn.length} [${selectedOwn.map((r) => r.id).join(",")}]`,
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
