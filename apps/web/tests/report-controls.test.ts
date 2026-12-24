import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { SavedCalendar, type SavedPlan } from "../app/trips/new/saved-calendar";

const plan: SavedPlan = {
  draft: "saved",
  date: "2035-12-15",
  version: 1,
  runId: "run",
  stops: [{ id: "p001", start: "09:00", end: "10:00", items: ["p001-m1"] }],
  perPerson: [60000],
  total: 60000,
};

it.each([true, false])("synchronizes all three report actions with calendar busy=%s", (busy) => {
  const html = renderToStaticMarkup(
    createElement(SavedCalendar, {
      saved: [plan],
      places: [{ id: "p001", name: "Museum", district: "Q3" }],
      owner: true,
      busy,
      onPlanDate: () => {},
      onEdit: () => {},
      onReports: () => {},
    }),
  );
  const buttons = html.match(/<button[^>]*aria-haspopup="dialog"[^>]*>/g) ?? [];
  expect(buttons).toHaveLength(3);
  for (const button of buttons) expect(button.includes("disabled")).toBe(busy);
});
