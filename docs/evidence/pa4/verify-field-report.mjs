// Recompute the arithmetic in the field report from the shared course data.
// Times, quantities and displayed totals are manual transcriptions of the linked images.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

function catalog(file) {
  const url = new URL(`../../../data/atp-data-export/${file}.json`, import.meta.url);
  return JSON.parse(readFileSync(url, "utf8"));
}

const menu = new Map(catalog("menu_items").map((row) => [row.item_id, row.price_vnd]));
const places = new Map(catalog("places").map((row) => [row.id, row]));
const matrix = catalog("travel_time_matrix");
function price(id) {
  assert(menu.has(id), `Unknown menu item ${id}`);
  return menu.get(id);
}
function minutes(time) {
  const [h, m] = time.split(":").map(Number);
  return 60 * h + m;
}
function checkSunday(stops) {
  const gaps = [];
  const required = [];
  const outside = [];
  for (const [i, [id, start, end]] of stops.entries()) {
    const hours = places.get(id).opening_hours.sun;
    if (!hours.some(([open, close]) => open <= start && end <= close)) outside.push(id);
    if (i === 0) continue;
    const [from, , previousEnd] = stops[i - 1];
    const row = matrix.place_ids.indexOf(from);
    const col = matrix.place_ids.indexOf(id);
    const travel = matrix.minutes[row]?.[col];
    assert(Number.isFinite(travel), `Missing travel time from ${from} to ${id}`);
    const gap = minutes(start) - minutes(previousEnd);
    assert(gap >= travel, `Insufficient time from ${from} to ${id}`);
    gaps.push(gap);
    required.push(travel);
  }
  return { gaps, required, outside };
}

// TC1 ticket editor. The three adult prices are alternatives, one per museum.
const museums = ["p002", "p003", "p004"];
const changes = museums.map((id) => price(`${id}-m1`) - price(`${id}-m3`));
assert.deepEqual(changes, [60000, 60000, 60000]);
const totals = [20000];
for (const change of changes) totals.push(totals.at(-1) + change);
assert.deepEqual(totals, [20000, 80000, 140000, 200000]);
console.log("TC1 VND remaining for 0 to 3 replacements", totals.map((cost) => 150000 - cost));

// TC1 itinerary summary only. The initial Step 1 list differs.
assert.equal(new Date("2026-12-20T00:00:00Z").getUTCDay(), 0);
const summary = checkSunday([
  ["p013", "08:00", "09:00"],
  ["p001", "09:10", "10:00"],
  ["p005", "10:10", "11:30"],
  ["p002", "13:00", "14:00"],
  ["p003", "14:10", "15:00"],
  ["p004", "15:10", "16:00"],
  ["p008", "16:10", "17:00"],
  ["p014", "17:15", "18:30"],
]);
assert.deepEqual(summary.outside, []);
console.log("TC1 summary, minutes", summary);

// TC1b is a separate draft. Only the quantity rows establish active items.
const activeRows = [
  "p025-m1", "p037-m1", "p038-m1", "p005-m1",
  "p008-m1", "p013-m2", "p014-m1", "p001-m3",
];
const activePrices = activeRows.map(price);
assert.deepEqual(activePrices, [0, 60000, 0, 0, 0, 40000, 0, 0]);
const activeTotal = activePrices.reduce((total, amount) => total + amount, 0);
assert.equal(activeTotal, 100000);
// The tester reported clicking Add only for parking. Exclude the donation selector.
const parking = ["p038-m2", "p014-m2"].map(price);
assert.deepEqual(parking, [5000, 5000]);
const expectedTotal = parking.reduce((total, amount) => total + amount, activeTotal);
assert.equal(expectedTotal, 110000);
const displayedAfter = 100000;
assert.equal(expectedTotal - displayedAfter, 10000);
console.log("TC1b VND after recalculation", displayedAfter, "if both additions applied", expectedTotal);

// V2 on stop 4 in TC1b is distinct from the partial overlap in TC6.
const [[, morningEnd], [afternoonStart]] = places.get("p005").opening_hours.sun;
assert(morningEnd <= "11:30" && "12:00" <= afternoonStart);
const closedVisit = minutes("12:00") - minutes("11:30");
assert.equal(closedVisit, 30);
console.log("TC1b stop 4, closed minutes", closedVisit);

// TC4 quantities are one each. The full bill is outside the screenshot.
const subtotal = ["p103-m1", "p106-m1", "p109-m1"].reduce((sum, id) => sum + price(id), 0);
assert.equal(subtotal, 144000);
console.log("TC4 VND over budget, visible items and reported total", subtotal - 20000, 326000 - 20000);

// TC6 Sunday comes from the V2 warning. No calendar date is assumed.
const review = checkSunday([
  ["p005", "08:00", "09:35"],
  ["p008", "09:45", "11:45"],
]);
assert.deepEqual(review.outside, ["p008"]);
const [[open, close], [reopens]] = places.get("p008").opening_hours.sun;
assert(open <= "09:45" && "09:45" < close && "11:45" < reopens);
const overlap = minutes("11:45") - minutes(close);
assert.equal(overlap, 15);
console.log("TC6 review, minutes", review, "closed minutes", overlap);
