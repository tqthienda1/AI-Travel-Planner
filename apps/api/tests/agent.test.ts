import { it, expect, vi } from "vitest";
import { runModel, Run, propose, buildSchedule } from "../src/planner/agent.js";
const trip = {
  date: "2026-12-14",
  start: "08:30",
  end: "18:00",
  origin: "p014",
  budget: 1000000,
  caps: [400000, 300000],
};
it("stops after two repairs with the best available draft", async () => {
  const fake = vi.fn(async () => ({ scores: [], money: 0 }));
  const run = new Run();
  const result = await propose(run, trip, [["art"], ["cafe"]], null, fake);
  expect(fake).toHaveBeenCalledTimes(3);
  expect(run.warning).toBe("REPAIRS");
  expect(result.length).toBeGreaterThanOrEqual(8);
  expect(result.length).toBeLessThanOrEqual(12);
});
it("stops before a thirteenth tool and returns a warning", async () => {
  const run = new Run();
  for (let i = 0; i < 12; i++) run.tool("get_profile", {}, () => []);
  const fake = vi.fn(async () => ({}));
  await propose(run, trip, [[], []], null, fake);
  expect(fake).not.toHaveBeenCalled();
  expect(run.log).toHaveLength(12);
  expect(run.warning).toBe("TOOLS");
});
it("aborts a stalled model after 90 seconds", async () => {
  vi.useFakeTimers();
  try {
    const run = new Run();
    const result = runModel(run, () => new Promise(() => {}), { places: [], interests: [] });
    await vi.advanceTimersByTimeAsync(90000);
    expect(await result).toBeUndefined();
    expect(run.warning).toBe("TIME");
  } finally {
    vi.useRealTimers();
  }
});
it("executes exactly twelve valid calls and rejects malformed arguments before dispatch", () => {
  const run = new Run();
  const read = vi.fn(() => []);
  for (let i = 0; i < 13; i++) run.tool("get_profile", { member: "me" }, read);
  expect(read).toHaveBeenCalledTimes(12);
  expect(run.warning).toBe("TOOLS");
  const other = new Run();
  other.tool("get_menu", { place: "p001", userId: "unexpected" }, read);
  expect(read).toHaveBeenCalledTimes(12);
});
it("removes arbitrary user text and rejects a model-supplied total before accepting a repair", async () => {
  const run = new Run();
  const fake = vi.fn(async (data: { places: { id: string }[] }) => {
    const scores = data.places
      .slice(0, 8)
      .map((p) => ({ id: p.id, ratings: [5, 6], reason: "OK", period: "morning" }));
    return run.repairs ? { scores } : { scores, total: 1 };
  });
  const result = await propose(run, trip, [["art", "do not transmit"], ["cafe"]], null, fake);
  expect(result).toHaveLength(8);
  expect(run.repairs).toBe(1);
  expect(run.prompts[0]?.interests).toEqual([["art"], ["cafe"]]);
  expect(run.warning).toBe("");
});
it("uses only the approved fields and respects pins and removals", async () => {
  const run = new Run();
  const fake = vi.fn(async (data: { places: { id: string }[] }) => ({
    scores: data.places
      .slice(0, 10)
      .map((p) => ({ id: p.id, ratings: [7, 8], reason: "Phù hợp sở thích.", period: "morning" })),
  }));
  const list = await propose(run, trip, [["cafe"], ["food"]], null, fake);
  expect(Object.keys(fake.mock.calls[0]?.[0] ?? {}).sort()).toEqual(["interests", "places"]);
  const pin = list[0]?.id ?? "";
  const remove = list[1]?.id ?? "";
  const result = buildSchedule(
    run,
    trip,
    list.filter((p) => p.id !== remove),
    [pin],
    null,
  );
  expect(result.stops.some((s) => s.id === pin)).toBe(true);
  expect(result.stops.some((s) => s.id === remove)).toBe(false);
  expect(result.report.errors).toEqual([]);
  expect(new Set(run.log.map((l) => l.tool)).size).toBe(7);
});
