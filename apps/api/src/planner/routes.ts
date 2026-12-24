import { randomUUID } from "node:crypto";
import { command } from "./community.js";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { propose, buildSchedule, type Candidate, type Model } from "./agent.js";
import { retimeStops } from "./day.js";
import { manualConflict, manualPlaces, manualStops } from "./manual.js";
import { traceStage, WebRun, type ModelTelemetry, type ObservabilitySink } from "./trace.js";
import { stopReports } from "./stop-reports.js";
import {
  inputs,
  money,
  catalog,
  id,
  schedule,
  travel,
  validatePlan,
  menu,
  type Trip,
  type Forecast,
} from "./catalog.js";
import { configureGroq, configuredGroqModelName, liveWeather, type GroqCall } from "./provider.js";
import { MAX_STOPS, webHoliday } from "@ai-travel-planner/shared";

import { openDatabase, type Database, type Member, type Group } from "./database.js";
import { sessionKey, authRoutes } from "./auth.js";
import type { SendMail } from "./mail.js";
import { ExpiringMap } from "./limits.js";
import { visitRequest, updateVisits, type Visit } from "./visits.js";
type Draft = {
  key: string;
  trip: Trip;
  run: WebRun;
  selection:
    | { mode: "agent"; choices: Candidate[] }
    | { mode: "manual"; choices: ReturnType<typeof manualPlaces> };
  rain: Forecast;
  confirmed?: { pins: string[]; remove: string[]; stopIds: string[] };
};
type Session = { group: Group; user: Member; draft?: Draft };
const uuid = z.string().uuid();
const details = z.object({ draft: uuid, stops: schedule }).strict();
const editKey = z.object({ draft: uuid }).strict();
const editDetails = details.extend({ version: z.number().int().positive() });
const editPayload = z.discriminatedUnion("action", [
  z.object({ action: z.literal("edit-open"), body: editKey }),
  z.object({
    action: z.literal("edit-review"),
    body: editDetails.extend({ reorder: z.literal(true).optional() }),
  }),
  z.object({ action: z.literal("edit-save"), body: editDetails }),
]);
const reviewDetails = details.extend({ reorder: z.literal(true).optional() });
const manualSelection = z
  .object({ draft: uuid, places: z.array(id).min(1).max(MAX_STOPS) })
  .strict();
const selection = z
  .object({ draft: uuid, pins: z.array(id).max(MAX_STOPS), remove: z.array(id).max(MAX_STOPS) })
  .strict();
const requestSchema = inputs
  .extend({
    interests: z.array(z.string().max(32)).max(17),
    cap: money.nullable().optional(),
    stopCount: z.union([z.literal("auto"), z.number().int().min(1).max(MAX_STOPS)]).optional(),
  })
  .strict();
const interests = new Set([...catalog.values()].flatMap((p) => p.interests));
const profile = z
  .object({
    member: uuid,
    cap: money.nullable(),
    interests: z.array(z.string()).max(17).optional(),
  })
  .strict();
// Derive travel times for old and new saves alike. The origin isn't in shared plans.
function withLegs(plan: Group["saved"][number]) {
  return {
    draft: plan.draft,
    date: plan.date,
    version: plan.constraints ? plan.version : undefined,
    runId: plan.runLog?.runId,
    stops: plan.stops,
    total: plan.total,
    perPerson: plan.perPerson,
    legs: plan.stops.map((stop, index) => {
      const previous = plan.stops[index - 1];
      return previous ? travel(previous.id, stop.id) : null;
    }),
  };
}
function state({ group, user }: Session) {
  return {
    member: user.member,
    invite: group.invite,
    budget: group.budget,
    members: group.members,
    saved: group.saved.map(withLegs),
  };
}
function caps(group: Group, budget: number) {
  return group.members.map((m) => m.cap ?? budget);
}
function describe(c: { id: string }) {
  const p = catalog.get(c.id);
  return {
    ...c,
    name: p?.name,
    district: p?.district,
    menu: menu(c.id).map((m) => ({ id: m.item_id, name: m.name, price: m.price_vnd })),
  };
}
export async function plannerRoutes(
  app: FastifyInstance,
  options: {
    databaseUrl: string | undefined;
    sendMail: SendMail | undefined;
    observability?: ObservabilitySink;
    onDatabaseReady?: (db: Database) => void;
  },
) {
  const db = options.databaseUrl ? await openDatabase(options.databaseUrl) : undefined;
  if (db) {
    options.onDatabaseReady?.(db);
    app.addHook("onClose", () => db.close());
  }
  const drafts = new ExpiringMap<{ invite: string; draft: Draft }>(500, 3600000);
  const cleanup = setInterval(() => drafts.prune(), 60000);
  cleanup.unref();
  app.addHook("onClose", async () => clearInterval(cleanup));
  const sessions = new Map<string, Session>();
  const groups = new Map<string, Group>();
  const visits = new Map<string, Visit[]>();
  const groq = configureGroq();
  async function identify(req: FastifyRequest): Promise<Session | "UNVERIFIED" | undefined> {
    if (db) {
      const key = sessionKey(req);
      if (!key) return;
      const session = await db.load(key);
      if (!session || session === "UNVERIFIED") return session;
      const current = drafts.get(key);
      if (current && current.invite === session.group.invite)
        return { ...session, draft: current.draft };
      return session;
    }
    const token = req.headers.cookie?.match(/(?:^|;\s*)atp_session=([a-f0-9-]+)/)?.[1];
    return token ? sessions.get(token) : undefined;
  }
  app.addHook("onRequest", async (req, reply) => {
    reply.header("Cache-Control", "private, no-store");
    if (
      ["cross-site", "same-site"].includes(String(req.headers["sec-fetch-site"])) ||
      req.headers["content-type"]?.split(";")[0] !== "application/json"
    )
      return reply.code(403).send({ errors: ["ORIGIN"] });
  });
  if (db) authRoutes(app, db, (key) => drafts.delete(key), options.sendMail);
  app.post("/community", { bodyLimit: 4096 }, async (req, reply) => {
    const account = await db?.me(sessionKey(req));
    if (!db || !account) return reply.code(401).send({ errors: ["SESSION"] });
    if (!account.verified) return reply.code(403).send({ errors: ["UNVERIFIED"] });
    const parsed = command.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ errors: ["INPUT"] });
    const result = await db.community(account.id, parsed.data);
    return result ?? reply.code(403).send({ errors: ["FORBIDDEN"] });
  });
  const status = { SESSION: 401, UNVERIFIED: 403, FULL: 409, INVITE: 404 };
  app.post("/session", async (req, reply) => {
    const body = z.object({ invite: uuid.optional() }).strict().safeParse(req.body);
    if (!body.success) return reply.code(400).send({ errors: ["INVITE"] });
    const invite = body.data.invite;
    if (db && invite) {
      const key = sessionKey(req);
      const error = await db.switchGroup(key, invite);
      if (error) return reply.code(status[error]).send({ errors: [error] });
      drafts.delete(key);
    }
    const current = await identify(req);
    if (current === "UNVERIFIED") return reply.code(403).send({ errors: [current] });
    if (db) return current ? state(current) : reply.code(401).send({ errors: ["SESSION"] });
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
      `atp_session=${token}; Path=/; HttpOnly; SameSite=Lax${process.env.NODE_ENV === "production" ? "; Secure" : ""}`,
    );
    return state({ user, group });
  });
  app.post<{ Params: { action: string } }>("/:action", async (req, reply) => {
    let trace: ReturnType<typeof traceStage> | undefined;
    const fail = (status: number, ...errors: string[]) => {
      if (trace) trace.errors = errors;
      return reply.code(status).send({ errors });
    };
    const token = sessionKey(req);
    const action = req.params.action;
    if (db && action === "home") {
      const error = await db.switchGroup(token);
      if (error) return fail(status[error], error);
      drafts.delete(token);
    }
    const session = await identify(req);
    if (!session) return fail(401, "SESSION");
    if (session === "UNVERIFIED") return fail(403, session);
    const { group, user } = session;
    if (action === "state" || action === "home") return state(session);
    if (action === "visits") {
      const parsed = visitRequest.safeParse(req.body);
      if (!parsed.success) return fail(400, "INPUT");
      const rows = db
        ? await db.visits(token, parsed.data)
        : updateVisits(visits.get(user.member) ?? [], parsed.data);
      if (!rows) return fail(403, "CHECK_IN");
      if (!db) visits.set(user.member, rows);
      return rows;
    }
    if (action === "report-stop" || action === "stop-reports" || action === "run-log")
      return stopReports(action, req, reply, group, token, db);
    if (action === "cap") {
      const parsed = profile.safeParse(req.body);
      if (!parsed.success)
        return fail(
          400,
          parsed.error.issues.some((issue) => issue.path[0] === "cap") ? "CAP_INPUT" : "INPUT",
        );
      if (parsed.data.member !== user.member) return fail(403, "OWN_CAP");
      user.cap = parsed.data.cap;
      if (parsed.data.interests)
        user.interests = parsed.data.interests.filter((t) => interests.has(t));
      if (db && !(await db.write(token, group, user))) return fail(409, "CHANGED");
      return state(session);
    }
    if (action === "propose" || action === "manual") {
      const parsed = requestSchema.safeParse(req.body);
      if (!parsed.success)
        return fail(
          400,
          parsed.error.issues.some((issue) => issue.path[0] === "cap") ? "CAP_INPUT" : "INPUT",
        );
      const { interests: tags, cap, ...input } = parsed.data;
      if (!catalog.has(input.origin) || input.start >= input.end) return fail(400, "INPUT");
      if (group.members[0] !== user) return fail(403, "OWNER");
      if (cap !== undefined) user.cap = cap;
      user.interests = tags.filter((t) => interests.has(t));
      const trip = { ...input, caps: caps(group, input.budget), holiday: webHoliday(input.date) };
      const run = new WebRun(action === "manual" ? "manual" : "agent");
      trace = traceStage(req, reply, run, action, options.observability);
      const rain = await liveWeather(trip.date);
      let selectionData: Draft["selection"];
      let live = false;
      if (action === "manual") {
        const choices = manualPlaces(trip, rain);
        if (!choices.length) return fail(422, "UNAVAILABLE");
        selectionData = { mode: "manual", choices };
      } else {
        let lastHttpStatus: number | null = null;
        const calls: GroqCall[] = [];
        const innerModel = groq?.((call) => {
          calls.push(call);
          lastHttpStatus = call.status;
        });
        const modelName = configuredGroqModelName() ?? (innerModel ? "configured-model" : null);
        let modelAttempt = 0;
        const model: Model | undefined = innerModel
          ? async (prompt, signal, relaxed = false) => {
              modelAttempt++;
              const before = calls.length;
              const started = Date.now();
              let failure: ModelTelemetry["failure"] = null;
              try {
                return await innerModel(prompt, signal, relaxed);
              } catch (error) {
                failure = signal.aborted ? "timeout" : "error";
                throw error;
              } finally {
                const call = calls.slice(before).at(-1);
                const promptTokens = call?.promptTokens ?? 0;
                const completionTokens = call?.completionTokens ?? 0;
                const tokenLimit =
                  call && Number.isFinite(call.tokenLimit) ? call.tokenLimit : null;
                const remainingTokens =
                  call && Number.isFinite(call.remainingTokens) ? call.remainingTokens : null;
                const resolvedFailure =
                  call?.failure ?? failure ?? (signal.aborted ? "timeout" : null);
                run.recordModelCall({
                  attempt: modelAttempt,
                  model: modelName,
                  relaxed,
                  status: call?.status ?? null,
                  failure: resolvedFailure,
                  durationMs: Math.max(0, Date.now() - started),
                  promptTokens,
                  completionTokens,
                  totalTokens: promptTokens + completionTokens,
                  costUsd: 0,
                  pricingSource: "groq-free",
                  tokenLimit,
                  remainingTokens,
                });
              }
            }
          : undefined;
        const choices = await propose(
          run,
          trip,
          group.members.map((m) => m.interests),
          rain,
          model,
        );
        live = !!model && run.prompts.length > 0 && !run.warning && choices.length >= 8;
        const source =
          choices.length < 8 ? "unavailable" : !model ? "offline" : live ? "groq" : "fallback";
        req.log.child({ runId: run.runId }).info(
          {
            event: "planner.ranking",
            source,
            lastHttpStatus,
            attempts: run.prompts.length,
            repairs: run.repairs,
            warning: run.warning || null,
          },
          "Planner ranking",
        );
        if (choices.length < 8) return fail(422, "FEW");
        selectionData = { mode: "agent", choices };
      }
      const key = randomUUID();
      group.budget = input.budget;
      if (db && !(await db.write(token, group, user))) return fail(409, "CHANGED");
      session.draft = { key, trip, run, selection: selectionData, rain };
      if (db) {
        drafts.set(token, {
          invite: group.invite,
          draft: session.draft,
        });
      }
      return {
        draft: key,
        mode: selectionData.mode,
        choices: selectionData.choices.map(describe),
        warning: run.warning,
        live,
        holiday: trip.holiday,
        missingWeather: rain !== null && !Object.keys(rain).length,
        remainingMs: Math.max(0, run.remaining()),
        group: state(session),
      };
    }
    if (action === "edit-open" || action === "edit-review" || action === "edit-save") {
      const parsed = editPayload.safeParse({ action, body: req.body });
      if (!parsed.success) return fail(400, "SCHEMA");
      const data = parsed.data.body;
      const index = group.saved.findIndex((p) => p.draft === data.draft);
      const saved = group.saved[index];
      if (!saved) return fail(403, "PRIVATE");
      const { version, constraints } = saved;
      if (!constraints || !version) return fail(409, "LEGACY");
      if ("version" in data && data.version !== version) return fail(409, "CONFLICT");
      const count = group.members.length;
      if (
        "stops" in data &&
        count > saved.perPerson.length &&
        data.stops.some((stop) => stop.items.length !== count)
      )
        return fail(409, "CHANGED");
      // Membership is append-only. New members get editable defaults on open.
      let stops =
        "stops" in data
          ? data.stops
          : saved.stops.map((stop) => ({
              ...stop,
              items: group.members.map((_, i) => stop.items[i] ?? menu(stop.id)[0]?.item_id ?? ""),
            }));
      const ids = new Set(stops.map((stop) => stop.id));
      if (
        ids.size !== stops.length ||
        saved.stops.length !== stops.length ||
        saved.stops.some((stop) => !ids.has(stop.id))
      )
        return fail(422, "SELECTION");
      const forecast = await liveWeather(saved.date);
      if (group.saved[index] !== saved) return fail(409, "CONFLICT");
      if (group.members.length !== count) return fail(409, "CHANGED");
      const trip = {
        ...constraints,
        date: saved.date,
        holiday: webHoliday(saved.date),
        caps: caps(group, constraints.budget),
      };
      if ("reorder" in data && data.reorder === true) {
        const ordered = retimeStops(trip, stops, forecast);
        if (!ordered) return fail(422, "ORDER");
        stops = ordered;
      }
      const report = validatePlan(trip, stops, forecast);
      if (action === "edit-open")
        return {
          version,
          stops,
          report,
          choices: saved.stops.map(({ id }) => describe({ id })),
          memberIds: group.members.map((m) => m.member),
          start: trip.start,
          end: trip.end,
          budget: trip.budget,
        };
      if (action === "edit-review") return { stops, report };
      if (report.errors.length) return reply.code(422).send(report);
      const next = {
        ...saved,
        version: version + 1,
        stops,
        total: report.total,
        perPerson: report.perPerson,
      };
      if (db) {
        const result = await db.write(token, group, user, next, version);
        if (result === "CONFLICT") return fail(409, "CONFLICT");
        if (typeof result !== "object") return fail(409, "CHANGED");
      } else group.saved[index] = next;
      return withLegs(next);
    }
    const draft = session.draft;
    if (!draft || draft.key !== (req.body as { draft?: unknown } | null)?.draft)
      return fail(403, "PRIVATE");
    const { key, trip, run, rain } = draft;
    if (
      action !== "confirm" &&
      action !== "review" &&
      action !== "save" &&
      action !== "manual-options"
    )
      return fail(404, "ROUTE");
    trace = traceStage(req, reply, run, action, options.observability);
    const saved = group.saved.find((s) => s.draft === key);
    if (saved && action === "save") {
      trace.replayed = true;
      return withLegs(saved);
    }
    if (group.members.length !== trip.caps.length) return fail(409, "CHANGED");
    trip.caps = caps(group, trip.budget);
    if (action === "manual-options") {
      if (draft.selection.mode !== "manual" || !draft.confirmed || saved)
        return fail(409, "SELECTION");
      if (!z.object({ draft: uuid }).strict().safeParse(req.body).success)
        return fail(400, "INPUT");
      const choices = manualPlaces(trip, rain);
      return {
        choices: choices.map(describe),
        missingWeather: rain !== null && !Object.keys(rain).length,
      };
    }
    if (action === "confirm") {
      if (draft.selection.mode === "manual") {
        const parsed = manualSelection.safeParse(req.body);
        if (saved) return fail(409, "SELECTION");
        if (!parsed.success) return fail(400, "SELECTION");
        const { places } = parsed.data;
        // Keep the previous confirmation intact until the replacement succeeds.
        const choices = draft.confirmed ? manualPlaces(trip, rain) : draft.selection.choices;
        const offered = new Set([...draft.selection.choices, ...choices].map((p) => p.id));
        if (new Set(places).size !== places.length || places.some((id) => !offered.has(id)))
          return fail(422, "SELECTION");
        const schedule = manualStops(trip, places, rain);
        if (!schedule) return fail(422, manualConflict(trip, places, rain));
        const { stops, shortened } = schedule;
        draft.selection.choices = choices;
        const report = validatePlan(trip, stops, rain);
        trace.report = report.errors;
        run.observe(stops, "selection");
        draft.confirmed = { pins: [], remove: [], stopIds: places };
        return { stops, shortened, report, warning: "", confirmed: true, tools: [] };
      }
      const { choices } = draft.selection;
      const parsed = selection.safeParse(req.body);
      if (!parsed.success || draft.confirmed) return fail(409, "SELECTION");
      const { pins, remove } = parsed.data;
      if (
        (typeof trip.stopCount === "number" && pins.length > trip.stopCount) ||
        new Set(pins).size !== pins.length ||
        [...pins, ...remove].some((k) => !choices.some((p) => p.id === k)) ||
        pins.some((k) => remove.includes(k))
      )
        return fail(400, "SELECTION");
      const eligible = choices.filter((p) => !remove.includes(p.id));
      if (!eligible.length) return fail(422, "EMPTY");
      const { stops, report } = buildSchedule(run, trip, eligible, pins, rain);
      trace.report = report.errors;
      if (!run.warning && !report.errors.length && stops.length) {
        run.observe(stops);
        draft.confirmed = { pins, remove, stopIds: stops.map((stop) => stop.id) };
      }
      return {
        stops,
        report,
        warning: run.warning,
        confirmed: !!draft.confirmed,
        tools: run.log.map((x) => x.tool),
      };
    }
    if (!draft.confirmed || run.warning) return fail(409, "CONFIRM");
    const parsed = (action === "review" ? reviewDetails : details).safeParse(req.body);
    if (!parsed.success) return fail(422, "SCHEMA");
    let { stops } = parsed.data;
    const reorder = action === "review" && "reorder" in parsed.data && parsed.data.reorder === true;
    if (reorder || draft.selection.mode === "manual") {
      const ids = new Set(stops.map((stop) => stop.id));
      const { stopIds } = draft.confirmed;
      if (
        stops.length !== stopIds.length ||
        ids.size !== stops.length ||
        stopIds.some((id) => !ids.has(id))
      )
        return fail(422, "SELECTION");
    }
    if (reorder) {
      const ordered = retimeStops(trip, stops, rain);
      if (!ordered) return fail(422, "ORDER");
      stops = ordered;
    }
    // A manual re-selection may arrive while Save refreshes the forecast.
    const confirmed = draft.confirmed;
    const forecast = action === "save" ? await liveWeather(trip.date) : rain;
    if (
      draft.confirmed !== confirmed ||
      (db ? drafts.get(token)?.draft : session.draft) !== draft ||
      group.members.length !== trip.caps.length
    )
      return fail(409, "CHANGED");
    const existing = group.saved.find((s) => s.draft === key);
    if (existing) {
      if (reorder) return fail(409, "PRIVATE");
      trace.replayed = true;
      return withLegs(existing);
    }
    // Even a rejected Save establishes the forecast for subsequent edits.
    if (action === "save") draft.rain = forecast;
    const report = validatePlan({ ...trip, caps: caps(group, trip.budget) }, stops, forecast);
    const { pins, remove } = draft.confirmed;
    if (pins.some((k) => !stops.some((s) => s.id === k))) report.errors.push("PIN");
    if (
      stops.some(
        (s) => remove.includes(s.id) || !draft.selection.choices.some((c) => c.id === s.id),
      )
    )
      report.errors.push("REMOVED");
    run.observe(stops, reorder ? "reorder" : "edit");
    trace.report = report.errors;
    if (action === "review") return reorder ? { stops, report } : report;
    if (report.errors.length) return reply.code(422).send(report);
    const result = {
      draft: key,
      date: trip.date,
      version: 1,
      runLog: run.snapshot(),
      constraints: { origin: trip.origin, start: trip.start, end: trip.end, budget: trip.budget },
      stops,
      perPerson: report.perPerson,
      total: report.total,
    };
    if (db) {
      const saved = await db.write(token, group, user, result);
      if (typeof saved !== "object") return fail(409, "CHANGED");
      // A concurrent save can win after the earlier in-memory checks. In that
      // case write() returns the stored plan instead of the submitted object.
      trace.replayed = saved !== result;
      return withLegs(saved);
    }
    group.saved.push(result);
    return withLegs(result);
  });
}
