import { expect, it, vi } from "vitest";
import { propose, Run, type Model } from "../src/planner/agent.js";
import { catalog, menu, type Place } from "../src/planner/catalog.js";

// These three near-origin records normally match the trip. Only the in-memory imports
// in this suite change. The product owners' release and the scorer stay untouched.
vi.mock("../../../data/atp-data-export/places.json", async (original) => {
  const { default: places } = await original<{ default: Place[] }>();
  return {
    default: places.map((place) => {
      if (place.id === "p001") return { ...place, opening_hours: null };
      if (place.id === "p004") return { ...place, ticket_price_vnd: null };
      return place;
    }),
  };
});
vi.mock("../../../data/atp-data-export/menu_items.json", async (original) => {
  const { default: items } = await original<{ default: ReturnType<typeof menu> }>();
  return { default: items.filter((item) => item.place_id !== "p008") };
});

const trip = {
  origin: "p014",
  date: "2026-12-20",
  start: "08:00",
  end: "12:00",
  budget: 200000,
  caps: [200000],
};
const rank: Model = async ({ places }) => ({
  scores: places.slice(0, 8).map(({ id, period }) => ({ id, period, ratings: [8], reason: "OK" })),
});

it("P4 keeps incomplete places out of model prompts and offline suggestions, retaining free entry", async () => {
  expect(catalog.get("p001")?.opening_hours).toBeNull();
  expect(catalog.get("p004")?.ticket_price_vnd).toBeNull();
  expect(catalog.has("p008")).toBe(true);
  expect(menu("p008")).toEqual([]);
  expect(catalog.get("p014")?.ticket_price_vnd).toBe(0);

  const run = new Run();
  const ranked = await propose(run, trip, [["history"]], null, rank);
  const offline = await propose(new Run(), trip, [["history"]], null);
  expect(run.warning).toBe("");
  expect(run.log.filter((call) => call.tool === "search_places")).toHaveLength(1);
  expect(run.prompts).toHaveLength(1);
  for (const list of [run.prompts[0]?.places ?? [], ranked, offline]) {
    const ids = list.map(({ id }) => id);
    expect(ids).toContain("p014");
    for (const missing of ["p001", "p004", "p008"]) expect(ids).not.toContain(missing);
  }
});

it("P4 rejects a ranking that inserts a place with a missing ticket price", async () => {
  const run = new Run();
  const choices = await propose(run, trip, [["history"]], null, async ({ places }) => ({
    scores: places.slice(0, 8).map(({ id, period }, index) => ({
      id: index === 0 ? "p004" : id,
      period,
      ratings: [8],
      reason: "OK",
    })),
  }));
  expect(run.repairs).toBe(2);
  expect(run.warning).toBe("REPAIRS");
  expect(run.prompts).toHaveLength(3);
  for (const prompt of run.prompts) {
    expect(prompt.places.map(({ id }) => id)).not.toContain("p004");
  }
  expect(choices.map(({ id }) => id)).not.toContain("p004");
});
