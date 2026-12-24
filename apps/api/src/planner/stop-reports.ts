import { randomUUID } from "node:crypto";
import { stopReasons, type StopReport } from "@ai-travel-planner/shared";
import type { FastifyRequest, FastifyReply } from "fastify";
import { z } from "zod";
import { id } from "./catalog.js";
import type { Database, Group } from "./database.js";

const create = z
  .object({
    draft: z.string().uuid(),
    version: z.number().int().nonnegative(),
    place: id,
    reason: z.enum(stopReasons),
  })
  .strict();
const lookup = z.object({ runId: z.string().uuid() }).strict();
const list = z.object({}).strict();

export async function stopReports(
  action: "report-stop" | "stop-reports" | "run-log",
  req: FastifyRequest,
  reply: FastifyReply,
  group: Group,
  token: string,
  db: Database | undefined,
) {
  const fail = (status: number, error: string) => reply.code(status).send({ errors: [error] });
  const reports = (draft?: string) =>
    db
      ? db.listReports(token, group.invite, draft)
      : (group.reports ?? []).filter((row) => !draft || row.draft === draft);
  if (action === "stop-reports") {
    if (!list.safeParse(req.body).success) return fail(400, "SCHEMA");
    return reports();
  }
  if (action === "run-log") {
    const parsed = lookup.safeParse(req.body);
    if (!parsed.success) return fail(400, "SCHEMA");
    const saved = group.saved.find((plan) => plan.runLog?.runId === parsed.data.runId);
    if (!saved?.runLog) return fail(403, "PRIVATE");
    reply.header("x-planner-run-id", saved.runLog.runId);
    return { run: saved.runLog, reports: await reports(saved.draft) };
  }
  const parsed = create.safeParse(req.body);
  if (!parsed.success) return fail(400, "SCHEMA");
  const data = parsed.data;
  const saved = group.saved.find((plan) => plan.draft === data.draft);
  if (!saved) return fail(403, "PRIVATE");
  if (data.version !== (saved.constraints ? (saved.version ?? 0) : 0))
    return fail(409, "REPORT_STALE");
  if (!saved.stops.some((stop) => stop.id === data.place)) return fail(422, "PLACE");
  const entry: StopReport = {
    ...data,
    id: randomUUID(),
    date: saved.date,
    reportedAt: new Date().toISOString(),
    runId: saved.runLog?.runId ?? null,
  };
  if (db) {
    const result = await db.addReport(token, group.invite, entry);
    if (result === "PRIVATE") return fail(403, result);
    if (result === "REPORT_STALE") return fail(409, result);
    if (result.id !== entry.id) return result;
  } else {
    group.reports ??= [];
    const rows = group.reports;
    const existing = rows.find(
      (row) =>
        row.draft === data.draft &&
        row.version === data.version &&
        row.place === data.place &&
        row.reason === data.reason,
    );
    if (existing) return existing;
    rows.unshift(entry);
  }
  req.log.info(
    {
      event: "planner.stop_report",
      reportId: entry.id,
      runId: entry.runId,
      reason: entry.reason,
      version: entry.version,
    },
    "Stop reported",
  );
  return entry;
}
