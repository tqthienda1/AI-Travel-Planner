import { expect, it, vi } from "vitest";
import { buildApp } from "../src/app.js";
import * as agent from "../src/planner/agent.js";
import type { Stop } from "../src/planner/catalog.js";

it("builds only on the owner's selection and exposes exactly one schedule only after Save", async () => {
  const build = vi.spyOn(agent, "buildSchedule");
  const app = buildApp();
  const client =
    (cookie = "") =>
    (action: string, payload: object = {}) =>
      app.inject({ method: "POST", url: `/planner/${action}`, headers: { cookie }, payload });
  const anonymous = client();
  async function signIn(invite?: string) {
    const session = await anonymous("session", { invite });
    expect(session.statusCode).toBe(200);
    const cookie = session.headers["set-cookie"]?.toString().split(";")[0];
    expect(cookie).toBeTruthy();
    return { post: client(cookie), ...session.json<{ invite: string; member: string }>() };
  }
  try {
    const owner = await signIn();
    const guest = await signIn(owner.invite);
    const outsider = await signIn();
    expect(outsider.invite).not.toBe(owner.invite);
    const trip = {
      origin: "p014",
      date: "2035-12-18",
      start: "08:00",
      end: "18:00",
      interests: ["art"],
      budget: 800000,
    };
    const proposal = await owner.post("propose", trip);
    expect(proposal.statusCode).toBe(200);
    expect(proposal.json()).not.toHaveProperty("stops");
    const { draft, choices } = proposal.json();
    const selection = { draft, pins: [choices[0].id], remove: [choices[1].id] };
    const early = {
      draft,
      stops: [{ id: "p001", start: "09:00", end: "10:00", items: ["p001-m1", "p001-m1"] }],
    };

    // These actions return the full group state, including embedded plan details.
    async function checkVisibility(viewer: typeof guest, saved: unknown[]) {
      for (const action of ["session", "state", "home", "cap"]) {
        const payload = action === "cap" ? { member: viewer.member, cap: null } : {};
        const response = await viewer.post(action, payload);
        expect(response.statusCode).toBe(200);
        expect(response.headers["cache-control"]).toBe("private, no-store");
        expect(response.json().saved).toEqual(saved);
        if (!saved.length) {
          expect(response.body).not.toContain(draft);
          expect(response.body).not.toContain('"stops"');
        }
      }
    }
    async function denied(action: string, payload: object) {
      for (const viewer of [guest, outsider]) {
        const result = await viewer.post(action, payload);
        expect(result.statusCode).toBe(403);
        expect(result.json()).toEqual({ errors: ["PRIVATE"] });
      }
      const result = await anonymous(action, payload);
      expect(result.statusCode).toBe(401);
      expect(result.json()).toEqual({ errors: ["SESSION"] });
    }

    await checkVisibility(guest, []);
    const guestProposal = await guest.post("propose", trip);
    expect(guestProposal.statusCode).toBe(403);
    expect(guestProposal.json()).toEqual({ errors: ["OWNER"] });
    await denied("confirm", selection);
    const invalid = await owner.post("confirm", { ...selection, remove: selection.pins });
    expect(invalid.statusCode).toBe(400);
    for (const action of ["review", "save"]) {
      const result = await owner.post(action, early);
      expect(result.statusCode).toBe(409);
      expect(result.json()).toEqual({ errors: ["CONFIRM"] });
    }
    expect(build).not.toHaveBeenCalled();
    const confirmed = await owner.post("confirm", selection);
    expect(confirmed.statusCode).toBe(200);
    expect(confirmed.json()).toMatchObject({ confirmed: true, report: { errors: [] } });
    expect(build).toHaveBeenCalledTimes(1);
    const stops: Stop[] = confirmed.json().stops;
    const ids = stops.map((stop) => stop.id);
    expect(ids).toContain(selection.pins[0]);
    expect(ids).not.toContain(selection.remove[0]);
    await checkVisibility(guest, []);
    const plan = { draft, stops };
    await denied("review", plan);
    await denied("review", { ...plan, reorder: true });
    await denied("save", plan);
    const reviewed = await owner.post("review", plan);
    expect(reviewed.statusCode).toBe(200);
    expect(reviewed.json().errors).toEqual([]);
    await checkVisibility(guest, []);
    await checkVisibility(outsider, []);

    const saved = await owner.post("save", plan);
    expect(saved.statusCode).toBe(200);
    expect(saved.json()).toMatchObject(plan);
    const replay = await owner.post("save", plan);
    expect(replay.statusCode).toBe(200);
    expect(replay.json()).toEqual(saved.json());
    await checkVisibility(guest, [saved.json()]);
    await checkVisibility(outsider, []);
    await denied("save", plan);
    expect(build).toHaveBeenCalledTimes(1);
  } finally {
    build.mockRestore();
    await app.close();
  }
});
