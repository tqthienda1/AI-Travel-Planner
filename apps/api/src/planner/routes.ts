import { randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { Run, propose, buildSchedule, type Candidate } from "./agent.js";
import {
  inputs,
  money,
  catalog,
  id,
  schedule,
  validatePlan,
  menu,
  type Trip,
  type Stop,
  type Forecast,
} from "./catalog.js";
import { configuredModel, liveWeather } from "./provider.js";

type Member = { member: string; cap: number | null; interests: string[] };
type Saved = { draft: string; date: string; stops: Stop[]; perPerson: number[]; total: number };
type Group = { invite: string; members: Member[]; saved: Saved[]; budget?: number };
type Draft = {
  key: string;
  trip: Trip;
  run: Run;
  choices: Candidate[];
  rain: Forecast;
  confirmed?: { pins: string[]; remove: string[] };
};
type Session = { group: Group; user: Member; draft?: Draft };
const uuid = z.string().uuid();
const selection = z
  .object({ draft: uuid, pins: z.array(id).max(3), remove: z.array(id).max(12) })
  .strict();
const requestSchema = inputs.extend({ interests: z.array(z.string().max(32)).max(17) }).strict();
const interests = new Set([...catalog.values()].flatMap((p) => p.interests));
const profile = z
  .object({
    member: uuid,
    cap: money.nullable(),
    interests: z.array(z.string()).max(17).optional(),
  })
  .strict();
function state({ group, user }: Session) {
  return {
    member: user.member,
    invite: group.invite,
    budget: group.budget,
    members: group.members,
    saved: group.saved,
  };
}
function caps(group: Group, budget: number) {
  return group.members.map((m) => m.cap ?? budget);
}
function describe(c: Candidate) {
  const p = catalog.get(c.id);
  return {
    ...c,
    name: p?.name,
    district: p?.district,
    menu: menu(c.id).map((m) => ({ id: m.item_id, name: m.name, price: m.price_vnd })),
  };
}
export async function plannerRoutes(app: FastifyInstance) {
  const sessions = new Map<string, Session>();
  const groups = new Map<string, Group>();
  const model = configuredModel();
  function identify(req: FastifyRequest) {
    const token = req.headers.cookie?.match(/(?:^|;\s*)atp_session=([a-f0-9-]+)/)?.[1];
    return token ? sessions.get(token) : undefined;
  }
  app.addHook("onRequest", async (req, reply) => {
    reply.header("Cache-Control", "private, no-store");
    if (
      req.headers["sec-fetch-site"] === "cross-site" ||
      req.headers["content-type"]?.split(";")[0] !== "application/json"
    )
      return reply.code(403).send({ errors: ["ORIGIN"] });
  });
  app.post("/session", async (req, reply) => {
    const body = z.object({ invite: uuid.optional() }).strict().safeParse(req.body);
    if (!body.success) return reply.code(400).send({ errors: ["INVITE"] });
    const current = identify(req);
    const invite = body.data.invite;
    if (current && (!invite || current.group.invite === invite)) return state(current);
    const group: Group | undefined = invite
      ? groups.get(invite)
      : { invite: randomUUID(), members: [], saved: [] };
    if (!group) return reply.code(404).send({ errors: ["INVITE"] });
    if (group.members.length >= 12) return reply.code(409).send({ errors: ["FULL"] });
    const user = { member: randomUUID(), cap: null, interests: [] };
    group.members.push(user);
    groups.set(group.invite, group);
    const token = randomUUID();
    sessions.set(token, { user, group });
    reply.header(
      "Set-Cookie",
      "atp_session=" +
        token +
        "; Path=/; HttpOnly; SameSite=Lax" +
        (process.env.NODE_ENV === "production" ? "; Secure" : ""),
    );
    return state({ user, group });
  });
  app.post<{ Params: { action: string } }>("/:action", async (req, reply) => {
    const fail = (status: number, ...errors: string[]) => reply.code(status).send({ errors });
    const session = identify(req);
    if (!session) return fail(401, "SESSION");
    const { group, user } = session;
    const action = req.params.action;
    if (action === "state") return state(session);
    if (action === "cap") {
      const parsed = profile.safeParse(req.body);
      if (!parsed.success) return fail(400, "INPUT");
      if (parsed.data.member !== user.member) return fail(403, "OWN_CAP");
      user.cap = parsed.data.cap;
      if (parsed.data.interests)
        user.interests = parsed.data.interests.filter((t) => interests.has(t));
      return state(session);
    }
    if (action === "propose") {
      const parsed = requestSchema.safeParse(req.body);
      if (!parsed.success) return fail(400, "INPUT");
      const { interests: tags, ...input } = parsed.data;
      if (!catalog.has(input.origin) || input.start >= input.end) return fail(400, "INPUT");
      if (group.members[0] !== user) return fail(403, "OWNER");
      user.interests = tags.filter((t) => interests.has(t));
      const trip = { ...input, caps: caps(group, input.budget) };
      const run = new Run();
      const rain = await liveWeather(trip.date);
      const choices = await propose(
        run,
        trip,
        group.members.map((m) => m.interests),
        rain,
        model,
      );
      if (choices.length < 8) return fail(422, "FEW");
      const key = randomUUID();
      group.budget = input.budget;
      session.draft = { key, trip, run, choices, rain };
      return {
        draft: key,
        choices: choices.map(describe),
        warning: run.warning,
        live: Boolean(model) && !run.warning,
        missingWeather: rain !== null && !Object.keys(rain).length,
        group: state(session),
      };
    }
    const draft = session.draft;
    if (!draft || draft.key !== (req.body as { draft?: unknown } | null)?.draft)
      return fail(403, "PRIVATE");
    const { key, trip, run, choices, rain } = draft;
    const saved = group.saved.find((s) => s.draft === key);
    if (saved && action === "save") return saved;
    if (group.members.length !== trip.caps.length) return fail(409, "CHANGED");
    trip.caps = caps(group, trip.budget);
    if (action === "confirm") {
      const parsed = selection.safeParse(req.body);
      if (!parsed.success || draft.confirmed) return fail(409, "SELECTION");
      const { pins, remove } = parsed.data;
      if (
        [...pins, ...remove].some((k) => !choices.some((p) => p.id === k)) ||
        pins.some((k) => remove.includes(k))
      )
        return fail(400, "SELECTION");
      const eligible = choices.filter((p) => !remove.includes(p.id));
      if (!eligible.length) return fail(422, "EMPTY");
      const { stops, report } = buildSchedule(run, trip, eligible, pins, rain);
      if (!run.warning && !report.errors.includes("PIN") && stops.length)
        draft.confirmed = { pins, remove };
      return {
        stops,
        report,
        warning: run.warning,
        confirmed: !!draft.confirmed,
        tools: run.log.map((x) => x.tool),
      };
    }
    if (action !== "save" && action !== "review") return fail(404, "ROUTE");
    if (!draft.confirmed || run.warning) return fail(409, "CONFIRM");
    const parsed = z.object({ draft: uuid, stops: schedule }).strict().safeParse(req.body);
    if (!parsed.success) return fail(422, "SCHEMA");
    const { stops } = parsed.data;
    const forecast = action === "save" ? await liveWeather(trip.date) : rain;
    if (session.draft !== draft || group.members.length !== trip.caps.length)
      return fail(409, "CHANGED");
    const existing = group.saved.find((s) => s.draft === key);
    if (existing) return existing;
    const report = validatePlan({ ...trip, caps: caps(group, trip.budget) }, stops, forecast);
    const { pins, remove } = draft.confirmed;
    if (pins.some((k) => !stops.some((s) => s.id === k))) report.errors.push("PIN");
    if (stops.some((s) => remove.includes(s.id) || !choices.some((c) => c.id === s.id)))
      report.errors.push("REMOVED");
    if (action === "review") return report;
    if (report.errors.length) return reply.code(422).send(report);
    const result = {
      draft: key,
      date: trip.date,
      stops,
      perPerson: report.perPerson,
      total: report.total,
    };
    group.saved.push(result);
    return result;
  });
}
