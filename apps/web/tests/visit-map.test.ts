import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { VisitMap, visibleTiles } from "../app/visit-map";

const museum = { name: "Bảo tàng Chứng tích Chiến tranh", lat: 10.7795, lon: 106.692 };

it("keeps the museum pin at the center across a tile boundary on mobile and desktop", () => {
  for (const width of [320, 1024]) {
    const tiles = visibleTiles(museum, width);
    expect(tiles.find((t) => t.x === 26095 && t.y === 15396)).toMatchObject({
      left: -88,
      top: -252,
    });
    expect(tiles.find((t) => t.x === 26095 && t.y === 15397)?.top).toBe(4);
    for (const tile of tiles) {
      expect(tile.left).toBeLessThan(width / 2);
      expect(tile.left + 256).toBeGreaterThan(-width / 2);
      expect(tile.top).toBeLessThan(160);
      expect(tile.top + 256).toBeGreaterThan(-160);
    }
    for (const x of [-width / 2, width / 2 - 1]) {
      for (const y of [-160, 159]) {
        expect(
          tiles.some((t) => t.left <= x && x < t.left + 256 && t.top <= y && y < t.top + 256),
        ).toBe(true);
      }
    }
  }
});

it("renders a named map, coordinates and attribution without the failing iframe", () => {
  const html = renderToStaticMarkup(createElement(VisitMap, museum));
  expect(html).not.toContain("<iframe");
  expect(html).toContain(museum.name);
  expect(html).toContain("10.7795,106.692");
  expect(html).toContain("© OpenStreetMap contributors");
});
