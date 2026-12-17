import { afterEach, expect, it, vi } from "vitest";
import { buildApp } from "../src/app.js";
import type { Stop } from "../src/planner/catalog.js";

const museum: Stop = { id: "p001", start: "09:00", end: "10:00", items: ["p001-m1", "p001-m1"] };
const outdoor: Stop = { id: "p015", start: "09:00", end: "10:00", items: ["p015-m1", "p015-m1"] };
const cases: { rule: string; code: string; edit: Stop[]; cap?: number }[] = [
  { rule: "V1 unknown place", code: "PLACE", edit: [{ ...museum, id: "p000" }] },
  { rule: "V1 unknown item", code: "ITEM", edit: [{ ...museum, items: ["invented", "p001-m1"] }] },
  {
    rule: "V2 crossing the 11:00 closure",
    code: "HOURS",
    edit: [{ ...outdoor, start: "10:45", end: "11:15" }],
  },
  {
    rule: "V3 one minute for a seven-minute leg",
    code: "TRAVEL",
    edit: [{ ...museum, start: "08:01" }],
  },
  { rule: "V4 lower member cap after confirmation", code: "CAP", edit: [museum], cap: 59999 },
  {
    rule: "V4 group total",
    code: "TOTAL",
    edit: [museum, { id: "p004", start: "10:30", end: "11:30", items: ["p004-m1", "p004-m1"] }],
  },
  { rule: "V5 outdoor visit at 61% rain on day seven", code: "RAIN", edit: [outdoor] },
];

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it.each(cases)(
  "$rule gives matching review and Save errors and stays private",
  async ({ code, edit, cap }) => {
    vi.setSystemTime(new Date("2026-12-14T01:00:00Z"));
    vi.stubEnv("ATP_LIVE_MODEL", "0");
    vi.stubEnv("NODE_ENV", "development");
    const rain = Array(24).fill(60);
    rain[9] = 61;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ hourly: { precipitation_probability: rain } })),
    );
    const app = buildApp();
    const post = (action: string, cookie = "", payload: object = {}) =>
      app.inject({ method: "POST", url: `/planner/${action}`, headers: { cookie }, payload });
    try {
      const ownerSession = await post("session");
      const guestSession = await post("session", "", { invite: ownerSession.json().invite });
      const ownerCookie = ownerSession.headers["set-cookie"]?.toString().split(";")[0] ?? "";
      const guestCookie = guestSession.headers["set-cookie"]?.toString().split(";")[0] ?? "";
      expect(guestSession.json().members).toHaveLength(2);
      const proposal = await post("propose", ownerCookie, {
        origin: "p014",
        date: "2026-12-20",
        start: "08:00",
        end: "12:00",
        budget: 200000,
        interests: ["history"],
      });
      expect(proposal.statusCode).toBe(200);
      const { draft, choices } = proposal.json();
      const offered = choices.map((place: { id: string }) => place.id);
      expect(offered).toEqual(expect.arrayContaining(["p001", "p004", "p015"]));
      const confirmed = await post("confirm", ownerCookie, { draft, pins: [], remove: [] });
      expect(confirmed.json()).toMatchObject({ confirmed: true, report: { errors: [] } });
      if (cap) {
        const changed = await post("cap", guestCookie, { member: guestSession.json().member, cap });
        expect(changed.statusCode).toBe(200);
      }

      const details = { draft, stops: edit };
      const review = await post("review", ownerCookie, details);
      expect(review.statusCode).toBe(200);
      if (code === "PLACE") expect(review.json().errors).toContain("PLACE");
      else expect(review.json().errors).toEqual([code]);
      const rejected = await post("save", ownerCookie, details);
      expect(rejected.statusCode).toBe(422);
      expect(rejected.json().errors).toEqual(review.json().errors);
      expect((await post("state", guestCookie)).json().saved).toEqual([]);

      // The same draft remains editable. Free admission and 60% rain are valid, even at the lower cap.
      const corrected = { draft, stops: [{ ...outdoor, start: "10:00", end: "10:30" }] };
      expect((await post("review", ownerCookie, corrected)).json()).toMatchObject({
        errors: [],
        total: 0,
      });
      expect((await post("state", guestCookie)).json().saved).toEqual([]);
      const saved = await post("save", ownerCookie, corrected);
      expect(saved.statusCode).toBe(200);
      expect((await post("state", guestCookie)).json().saved).toEqual([saved.json()]);
    } finally {
      await app.close();
    }
  },
);

it("prices the submitted edit again and enforces the current caps even after a valid review", async () => {
  const app = buildApp();
  const post = (action: string, cookie = "", payload: object = {}) =>
    app.inject({ method: "POST", url: `/planner/${action}`, headers: { cookie }, payload });
  try {
    const owner = await post("session");
    const guest = await post("session", "", { invite: owner.json().invite });
    const ownerCookie = owner.headers["set-cookie"]?.toString().split(";")[0] ?? "";
    const guestCookie = guest.headers["set-cookie"]?.toString().split(";")[0] ?? "";
    expect(guest.json().members).toHaveLength(2);
    const proposal = await post("propose", ownerCookie, {
      origin: "p014",
      date: "2035-12-18",
      start: "08:00",
      end: "12:00",
      budget: 239999,
      interests: ["history"],
    });
    expect(proposal.statusCode).toBe(200);
    const { draft, choices } = proposal.json();
    expect(choices.map((place: { id: string }) => place.id)).toEqual(
      expect.arrayContaining(["p001", "p004"]),
    );
    const built = await post("confirm", ownerCookie, { draft, pins: [], remove: [] });
    expect(built.json()).toMatchObject({ confirmed: true, report: { errors: [] } });

    const visit: Stop = { id: "p001", start: "09:00", end: "10:00", items: ["p001-m1", "p001-m2"] };
    const plan = { draft, stops: [visit] };
    const review = await post("review", ownerCookie, plan);
    expect(review.statusCode).toBe(200);
    expect(review.json()).toMatchObject({ errors: [], perPerson: [60000, 30000], total: 90000 });

    async function reject(body: object, error: string) {
      const response = await post("save", ownerCookie, body);
      expect(response.statusCode).toBe(422);
      expect(response.json().errors).toEqual([error]);
      for (const cookie of [ownerCookie, guestCookie]) {
        const state = await post("state", cookie);
        expect(state.statusCode).toBe(200);
        expect(state.json().saved).toEqual([]);
      }
      return response.json();
    }
    // Skip review for every edit below. A previous valid review cannot authorize it.
    await reject({ ...plan, total: 0, perPerson: [0, 0] }, "SCHEMA");
    await reject({ draft, stops: [{ ...visit, items: ["invented", "p001-m2"] }] }, "ITEM");
    const bothFull = {
      draft,
      stops: [
        { ...visit, items: ["p001-m1", "p001-m1"] },
        { id: "p004", start: "10:30", end: "11:30", items: ["p004-m1", "p004-m1"] },
      ],
    };
    expect(await reject(bothFull, "TOTAL")).toMatchObject({
      total: 240000,
      perPerson: [120000, 120000],
    });

    async function setGuestCap(cap: number) {
      const response = await post("cap", guestCookie, { member: guest.json().member, cap });
      expect(response.statusCode).toBe(200);
    }
    // Only the owner exceeds the guest's cap. Each person's own limit still holds.
    await setGuestCap(59999);
    expect(await reject(plan, "CAP")).toMatchObject({ total: 90000, perPerson: [60000, 30000] });
    // Now only the guest exceeds the limit, by one dong.
    const guestFull = { draft, stops: [{ ...visit, items: ["p001-m2", "p001-m1"] }] };
    expect(await reject(guestFull, "CAP")).toMatchObject({
      total: 90000,
      perPerson: [30000, 60000],
    });
    await setGuestCap(60000);
    const saved = await post("save", ownerCookie, guestFull);
    expect(saved.statusCode).toBe(200);
    expect(saved.json()).toMatchObject({ ...guestFull, perPerson: [30000, 60000], total: 90000 });
    expect((await post("state", guestCookie)).json().saved).toEqual([saved.json()]);
  } finally {
    await app.close();
  }
});
