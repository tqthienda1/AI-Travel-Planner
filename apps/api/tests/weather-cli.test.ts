import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

it("uses the supplied holiday and hourly rain offline, including dates after day seven", () => {
  const root = fileURLToPath(new URL("../../../", import.meta.url));
  const dir = mkdtempSync(join(tmpdir(), "planner-weather-"));
  try {
    for (const name of ["places.json", "menu_items.json", "travel_time_matrix.json"])
      copyFileSync(join(root, "data/atp-data-export", name), join(dir, name));
    const cases = [
      ["2026-12-14", "p009", 60, null],
      ["2026-12-15", "p009", 61, null],
      ["2026-12-16", "p009", null, null],
      ["2026-12-21", "p009", 99, null],
      ["2026-12-22", "p141", 0, null],
      ["2026-12-23", "p141", 0, "Mùng 1 Tết"],
    ] as const;
    const days = Object.fromEntries(
      cases.map(([date, , chance, holiday]) => [date, { rain: Array(24).fill(chance), holiday }]),
    );
    writeFileSync(join(dir, "weather.json"), JSON.stringify({ days }));
    const requests = cases.map(([date, startingPoint]) =>
      JSON.stringify({
        id: date,
        dates: [date],
        asOf: "2026-12-14",
        startingPoint,
        hours: { from: "09:00", to: "10:00" },
        budget: { kind: "individual", amount: 500000 },
        interests: { me: ["history"] },
      }),
    );
    const file = join(dir, "requests.jsonl");
    writeFileSync(file, requests.join("\n"));
    // Fail even if the provider catches network errors and silently falls back.
    const guard = "data:text/javascript,globalThis.fetch=()=>process.exit(99)";
    execFileSync(
      process.execPath,
      ["--import", guard, "--import", "tsx", "apps/api/src/planner/cli.ts", dir, file, dir],
      {
        cwd: root,
        env: { ...process.env, NODE_ENV: "test", ATP_LIVE_MODEL: "0" },
      },
    );
    const plans = readFileSync(join(dir, "plans.jsonl"), "utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as { stops: { place: string }[] });
    expect(plans.map((plan, i) => plan.stops.some((s) => s.place === cases[i]?.[1]))).toEqual([
      true,
      false,
      false,
      true,
      true,
      false,
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 20000);
