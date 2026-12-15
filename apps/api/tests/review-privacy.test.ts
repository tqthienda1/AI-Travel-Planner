import { expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import type { Stop } from "../src/planner/catalog.js";

it("keeps reviewed edits private and publishes only the first accepted Save", async () => {
  const app = buildApp();
  const post = (action: string, cookie = "", payload: object = {}) =>
    app.inject({
      method: "POST",
      url: `/planner/${action}`,
      headers: { cookie },
      payload,
    });
  async function join(payload: object = {}) {
    const res = await post("session", "", payload);
    expect(res.statusCode).toBe(200);
    const cookie = res.headers["set-cookie"]?.toString().split(";")[0] ?? "";
    return {
      invite: res.json().invite,
      call: (action: string, data: object = {}) => post(action, cookie, data),
    };
  }
  try {
    const owner = await join();
    const guest = await join({ invite: owner.invite });
    const shared = async () => (await guest.call("state")).json().saved;
    const proposal = await owner.call("propose", {
      origin: "p014",
      date: "2035-12-18",
      start: "08:00",
      end: "18:00",
      interests: ["art"],
      budget: 800000,
    });
    expect(proposal.statusCode).toBe(200);
    const { draft, choices } = proposal.json();
    const pins = [choices[0].id];
    const remove = [choices[1].id];
    expect((await owner.call("save", { draft, stops: [] })).statusCode).toBe(409);
    expect(await shared()).toEqual([]);
    const selection = await owner.call("confirm", { draft, pins, remove });
    expect(selection.json()).toMatchObject({ confirmed: true, report: { errors: [] } });
    const stops: Stop[] = selection.json().stops;
    const ids = stops.map((stop) => stop.id);
    expect(ids).toContain(pins[0]);
    expect(ids).not.toContain(remove[0]);
    expect(await shared()).toEqual([]);
    const changed = {
      draft,
      stops: stops.map((stop, i) => (i === 0 ? { ...stop, start: "01:00" } : stop)),
    };
    expect((await guest.call("review", changed)).statusCode).toBe(403);
    expect((await owner.call("review", changed)).json().errors).toContain("HOURS");
    expect((await owner.call("save", changed)).statusCode).toBe(422);
    const corrected = { draft, stops };
    expect((await owner.call("review", corrected)).json().errors).toEqual([]);
    expect((await guest.call("save", corrected)).statusCode).toBe(403);
    expect(await shared()).toEqual([]);
    const saved = await owner.call("save", corrected);
    expect(saved.statusCode).toBe(200);
    expect(saved.json().stops).toEqual(stops);
    const retry = await owner.call("save", corrected);
    expect(retry.statusCode).toBe(200);
    expect(retry.json()).toEqual(saved.json());
    expect(await shared()).toEqual([saved.json()]);
  } finally {
    await app.close();
  }
});
