import { expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { catalog, completePlace, candidates } from "../src/planner/catalog.js";
it("excludes incomplete candidates without losing published venues", () => {
  expect(candidates.length).toBe(150);
  const place = catalog.get("p001");
  if (!place) throw Error("missing museum");
  for (const patch of [
    { id: "p999" },
    { description: "" },
    { lat: Number.NaN },
    { images: [] },
    { price_level: 0 },
  ]) {
    expect(completePlace({ ...place, ...patch })).toBe(false);
  }
});
it("binds wishes, check-ins and integer reviews to the signed-in visitor", async () => {
  const app = buildApp();
  const post = (cookie: string, payload: object, url = "visits") =>
    app.inject({ method: "POST", url: `/planner/${url}`, headers: { cookie }, payload });
  const login = async () =>
    (await post("", {}, "session")).headers["set-cookie"]?.toString().split(";")[0] ?? "";
  try {
    const a = await login();
    const b = await login();
    const place = "p001";
    expect((await post("", {})).statusCode).toBe(401);
    expect((await post(a, { place: "p999", checkIn: true })).statusCode).toBe(400);
    expect((await post(a, { place, wish: true })).json()).toEqual([
      { place, wish: true, visited: false, stars: null },
    ]);
    expect((await post(a, { place, stars: 4 })).statusCode).toBe(403);
    expect((await post(a, { place, checkIn: true, stars: 4 })).statusCode).toBe(400);
    expect((await post(a, { place, checkIn: true })).statusCode).toBe(200);
    expect((await post(b, { place, stars: 5 })).statusCode).toBe(403);
    expect((await post(b, {})).json()).toEqual([]);
    for (const stars of [0, 1.5, 6]) expect((await post(a, { place, stars })).statusCode).toBe(400);
    for (const stars of [1, 2, 3, 4, 5])
      expect((await post(a, { place, stars })).json()).toEqual([
        { place, wish: false, visited: true, stars },
      ]);
    expect((await post(a, {})).json()).toEqual([{ place, wish: false, visited: true, stars: 5 }]);
  } finally {
    await app.close();
  }
});
