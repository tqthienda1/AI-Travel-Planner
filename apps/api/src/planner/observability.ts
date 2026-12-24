import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import type { FastifyBaseLogger, FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { Database } from "./database.js";
import { OBSERVABILITY_SERVICE, type ObservabilityRecord } from "./trace.js";

export type AlertSeverity = "warning" | "critical";

export type AlertRule =
  | "exhausted_repairs"
  | "limit_stopped"
  | "model_failure"
  | "tool_schema_invalid"
  | "cost_ceiling_exceeded";

export type ObservabilityAlert = {
  id: string;
  runId: string | null;
  rule: AlertRule;
  severity: AlertSeverity;
  firedAt: string;
  threshold: string;
  observed: string;
  message: string;
};

export type SloStatus = {
  id: string;
  name: string;
  target: string;
  observed: string;
  status: "pass" | "breach" | "no_data";
};

export type ObservabilitySummary = {
  service: string;
  window: "1h" | "24h" | "7d" | "all";
  windowHours: number;
  generatedAt: string;
  plansPerHour: number;
  savedPlans: number;
  startedRuns: number;
  latencyMs: { p50: number | null; p90: number | null };
  toolStructure: { total: number; valid: number; invalid: number; validRate: number | null };
  repairs: { totalRounds: number; runsWithRepairs: number; recovered: number; exhausted: number };
  blockedViolations: Record<string, number>;
  limitStops: { tools: number; time: number; repairs: number };
  model: {
    names: string[];
    calls: number;
    errors: number;
    timeouts: number;
    invalidRankings: number;
    promptTokens: number;
    completionTokens: number;
  };
  cost: {
    totalUsd: number;
    avgPerSavedPlanUsd: number;
    ceilingUsd: number;
    ceilingStatus: "ok" | "exceeded";
    sampleSavedRunIds: string[];
  };
  slos: SloStatus[];
  recentAlerts: ObservabilityAlert[];
};

const MAX_MEMORY_RECORDS = 5000;
const MAX_MEMORY_ALERTS = 500;
const UUID_PATTERN = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

export function configuredCostCeilingUsd(env = process.env): number {
  const raw = env.OBSERVABILITY_COST_CEILING_USD?.trim();
  if (!raw) return 1;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 1;
}

function percentile(values: number[], ratio: number): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.max(0, Math.ceil(ratio * sorted.length) - 1);
  return Math.round(sorted[index] ?? 0);
}

function readWindow(raw: unknown): { window: ObservabilitySummary["window"]; hours: number } {
  if (raw === "1h") return { window: "1h", hours: 1 };
  if (raw === "7d") return { window: "7d", hours: 168 };
  if (raw === "all") return { window: "all", hours: 24 };
  return { window: "24h", hours: 24 };
}

export function summarizeTelemetry(
  records: Record<string, unknown>[],
  alerts: ObservabilityAlert[],
  window: ObservabilitySummary["window"],
  windowHours: number,
  ceilingUsd: number,
): ObservabilitySummary {
  const tools: Record<string, unknown>[] = [];
  const models: Record<string, unknown>[] = [];
  const repairs: Record<string, unknown>[] = [];
  const runEvents: Record<string, unknown>[] = [];

  for (const record of records) {
    if (record.event === "planner.tool") tools.push(record);
    else if (record.event === "planner.model") models.push(record);
    else if (record.event === "planner.repair") repairs.push(record);
    else if (record.event === "planner.run_event") runEvents.push(record);
  }

  const startedRuns = new Set<string>();
  const savedByRun = new Map<string, number>();
  const latestElapsedByRun = new Map<string, number>();
  const blockedViolations: Record<string, number> = {};
  const toolStopRuns = new Set<string>();
  const timeStopRuns = new Set<string>();
  const repairStopRuns = new Set<string>();
  const costByRun = new Map<string, number>();

  let minTime = Number.POSITIVE_INFINITY;
  let maxTime = 0;

  for (const event of runEvents) {
    const runId = typeof event.runId === "string" ? event.runId : "";
    if (!runId) continue;
    startedRuns.add(runId);
    const ts = typeof event.timestampMs === "number" ? event.timestampMs : 0;
    const opened = typeof event.openedAtMs === "number" ? event.openedAtMs : ts;
    if (opened > 0 && opened < minTime) minTime = opened;
    if (ts > maxTime) maxTime = ts;

    if (typeof event.elapsedMs === "number" && Number.isFinite(event.elapsedMs)) {
      latestElapsedByRun.set(runId, event.elapsedMs);
      if (event.outcome === "saved") savedByRun.set(runId, event.elapsedMs);
    }
    if (event.validation === "failed" && Array.isArray(event.errors)) {
      for (const code of event.errors) {
        if (typeof code === "string") {
          blockedViolations[code] = (blockedViolations[code] ?? 0) + 1;
        }
      }
    }
    if (event.limitHit === "TOOLS") toolStopRuns.add(runId);
    if (event.limitHit === "TIME") timeStopRuns.add(runId);
    if (event.limitHit === "REPAIRS" || event.repairExhausted === true) repairStopRuns.add(runId);
    if (typeof event.costUsd === "number" && Number.isFinite(event.costUsd)) {
      const current = costByRun.get(runId) ?? 0;
      costByRun.set(runId, Math.max(current, event.costUsd));
    }
  }

  const savedPlans = savedByRun.size;
  const effectiveHours =
    window === "all" && maxTime > minTime && Number.isFinite(minTime)
      ? Math.max(1, (maxTime - minTime) / 3600000)
      : Math.max(1, windowHours);
  const plansPerHour = Number((savedPlans / effectiveHours).toFixed(2));
  const latencySamples =
    savedPlans > 0 ? [...savedByRun.values()] : [...latestElapsedByRun.values()];
  const p50 = percentile(latencySamples, 0.5);
  const p90 = percentile(latencySamples, 0.9);

  const validTools = tools.filter((t) => t.schemaValid === true).length;
  const invalidTools = tools.length - validTools;
  const validRate = tools.length ? Number(((100 * validTools) / tools.length).toFixed(2)) : null;

  const uniqueRounds = new Set<string>();
  const runsWithRepairs = new Set<string>();
  let recovered = 0;
  let exhausted = 0;
  for (const repair of repairs) {
    const runId = typeof repair.runId === "string" ? repair.runId : "";
    const round = typeof repair.round === "number" ? repair.round : 0;
    if (runId) {
      runsWithRepairs.add(runId);
      uniqueRounds.add(`${runId}:${round}`);
    }
    if (repair.outcome === "recovered") recovered++;
    if (repair.outcome === "exhausted") exhausted++;
  }

  const modelNames = new Set<string>();
  let modelErrors = 0;
  let modelTimeouts = 0;
  let invalidRankings = 0;
  let promptTokens = 0;
  let completionTokens = 0;
  for (const model of models) {
    if (typeof model.model === "string" && model.model.trim()) modelNames.add(model.model.trim());
    if (model.failure === "timeout") modelTimeouts++;
    else if (model.failure !== null && model.failure !== undefined) modelErrors++;
    if (model.failure === "invalid-ranking") invalidRankings++;
    if (typeof model.promptTokens === "number") promptTokens += model.promptTokens;
    if (typeof model.completionTokens === "number") completionTokens += model.completionTokens;
  }

  const totalUsd = Number(
    [...costByRun.values()].reduce((sum, value) => sum + value, 0).toFixed(6),
  );
  const avgPerSavedPlanUsd = savedPlans ? Number((totalUsd / savedPlans).toFixed(6)) : 0;
  const failedRunsCount = repairStopRuns.size;
  const failureRate = startedRuns.size ? (100 * failedRunsCount) / startedRuns.size : null;

  const slos: SloStatus[] = [
    {
      id: "latency-p90",
      name: "Plan latency (p90)",
      target: "<= 30000 ms",
      observed: p90 === null ? "no data" : `${p90} ms`,
      status: p90 === null ? "no_data" : p90 <= 30000 ? "pass" : "breach",
    },
    {
      id: "tool-structure",
      name: "Tool schema validity",
      target: ">= 99%",
      observed: validRate === null ? "no data" : `${validRate}%`,
      status: validRate === null ? "no_data" : validRate >= 99 ? "pass" : "breach",
    },
    {
      id: "exhausted-repair-rate",
      name: "Exhausted repair rate",
      target: "< 5%",
      observed: failureRate === null ? "no data" : `${failureRate.toFixed(2)}%`,
      status: failureRate === null ? "no_data" : failureRate < 5 ? "pass" : "breach",
    },
  ];

  return {
    service: OBSERVABILITY_SERVICE,
    window,
    windowHours: Number(effectiveHours.toFixed(2)),
    generatedAt: new Date().toISOString(),
    plansPerHour,
    savedPlans,
    startedRuns: startedRuns.size,
    latencyMs: { p50, p90 },
    toolStructure: { total: tools.length, valid: validTools, invalid: invalidTools, validRate },
    repairs: {
      totalRounds: uniqueRounds.size,
      runsWithRepairs: runsWithRepairs.size,
      recovered,
      exhausted,
    },
    blockedViolations,
    limitStops: {
      tools: toolStopRuns.size,
      time: timeStopRuns.size,
      repairs: repairStopRuns.size,
    },
    model: {
      names: [...modelNames].sort(),
      calls: models.length,
      errors: modelErrors,
      timeouts: modelTimeouts,
      invalidRankings,
      promptTokens,
      completionTokens,
    },
    cost: {
      totalUsd,
      avgPerSavedPlanUsd,
      ceilingUsd,
      ceilingStatus: totalUsd > ceilingUsd ? "exceeded" : "ok",
      sampleSavedRunIds: [...savedByRun.keys()].slice(0, 10),
    },
    slos,
    recentAlerts: alerts.slice(0, 20),
  };
}

export class ObservabilityStore {
  private db: Database | undefined;
  private records: Record<string, unknown>[] = [];
  private alerts: ObservabilityAlert[] = [];
  private firedKeys = new Set<string>();

  attachDatabase(db: Database) {
    this.db = db;
  }

  async ingest(records: ObservabilityRecord[], logger: FastifyBaseLogger) {
    for (const record of records) {
      this.records.push(record as unknown as Record<string, unknown>);
    }
    if (this.records.length > MAX_MEMORY_RECORDS) {
      this.records.splice(0, this.records.length - MAX_MEMORY_RECORDS);
    }
    if (this.db) {
      try {
        await this.db.recordTelemetry(records);
      } catch {
        logger.error({ service: OBSERVABILITY_SERVICE }, "Failed to persist telemetry batch");
      }
    }
    const ceilingUsd = configuredCostCeilingUsd();
    const webhookUrl = process.env.ALERT_WEBHOOK_URL?.trim();
    const newAlerts = this.evaluateAlerts(records, ceilingUsd);
    for (const alert of newAlerts) {
      await this.recordAlert(alert, logger, webhookUrl);
    }
  }

  private evaluateAlerts(records: ObservabilityRecord[], ceilingUsd: number): ObservabilityAlert[] {
    const out: ObservabilityAlert[] = [];
    const emit = (
      dedupeKey: string,
      rule: AlertRule,
      severity: AlertSeverity,
      runId: string,
      timestampMs: number,
      threshold: string,
      observed: string,
      message: string,
    ) => {
      if (this.firedKeys.has(dedupeKey)) return;
      this.firedKeys.add(dedupeKey);
      out.push({
        id: randomUUID(),
        runId,
        rule,
        severity,
        firedAt: new Date(timestampMs || Date.now()).toISOString(),
        threshold,
        observed,
        message,
      });
    };

    for (const record of records) {
      if (record.event === "planner.run_event") {
        if (record.repairExhausted) {
          emit(
            `exhausted_repairs:${record.runId}`,
            "exhausted_repairs",
            "critical",
            record.runId,
            record.timestampMs,
            "< 2 repair rounds exhausted",
            `${record.repairs} rounds, limitHit=${record.limitHit ?? "REPAIRS"}`,
            "Agent exhausted both repair rounds without a usable ranking or schedule.",
          );
        }
        if (record.limitHit === "TIME" || record.limitHit === "TOOLS") {
          emit(
            `limit_stopped:${record.runId}:${record.limitHit}`,
            "limit_stopped",
            "warning",
            record.runId,
            record.timestampMs,
            "<= 12 tool calls and <= 90 s",
            `limitHit=${record.limitHit}`,
            `Run stopped after hitting the ${record.limitHit} safety limit.`,
          );
        }
        if (record.costUsd > ceilingUsd) {
          emit(
            `cost_ceiling:${record.runId}`,
            "cost_ceiling_exceeded",
            "critical",
            record.runId,
            record.timestampMs,
            `<= USD ${ceilingUsd}`,
            `USD ${record.costUsd}`,
            "Run cost exceeded the configured cost ceiling.",
          );
        }
      } else if (record.event === "planner.tool" && !record.schemaValid) {
        emit(
          `tool_invalid:${record.runId}:${record.seq}`,
          "tool_schema_invalid",
          "critical",
          record.runId,
          record.timestampMs,
          ">= 99% valid tool schemas",
          `invalid schema on ${record.tool} (seq ${record.seq})`,
          "Tool invocation failed argument schema validation.",
        );
      } else if (
        record.event === "planner.model" &&
        (record.failure === "timeout" ||
          record.failure === "error" ||
          record.failure === "bad-request")
      ) {
        emit(
          `model_failure:${record.runId}:${record.attempt}`,
          "model_failure",
          "warning",
          record.runId,
          record.timestampMs,
          "0 unhandled model timeouts/errors",
          `${record.failure} on attempt ${record.attempt}`,
          "Model provider request failed or timed out.",
        );
      }
    }
    return out;
  }

  private async recordAlert(
    alert: ObservabilityAlert,
    logger: FastifyBaseLogger,
    webhookUrl?: string,
  ) {
    this.alerts.unshift(alert);
    if (this.alerts.length > MAX_MEMORY_ALERTS) {
      this.alerts.splice(MAX_MEMORY_ALERTS);
    }
    const logPayload = {
      event: "planner.alert",
      service: OBSERVABILITY_SERVICE,
      alertId: alert.id,
      runId: alert.runId,
      rule: alert.rule,
      severity: alert.severity,
      firedAt: alert.firedAt,
      threshold: alert.threshold,
      observed: alert.observed,
      message: alert.message,
    };
    if (alert.severity === "critical") logger.error(logPayload, "Observability alert fired");
    else logger.warn(logPayload, "Observability alert fired");

    if (this.db) {
      try {
        await this.db.recordAlert(alert);
      } catch {
        logger.error({ service: OBSERVABILITY_SERVICE, alertId: alert.id }, "Failed to save alert");
      }
    }
    if (webhookUrl) {
      fetch(webhookUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(logPayload),
        signal: AbortSignal.timeout(3000),
      }).catch(() => {
        logger.warn({ service: OBSERVABILITY_SERVICE, alertId: alert.id }, "Alert webhook failed");
      });
    }
  }

  async summary(rawWindow: unknown): Promise<ObservabilitySummary> {
    const { window, hours } = readWindow(rawWindow);
    const sinceMs = window === "all" ? undefined : Date.now() - hours * 3600000;
    const sinceIso = sinceMs !== undefined ? new Date(sinceMs).toISOString() : undefined;
    const records = this.db
      ? await this.db.listTelemetrySince(sinceIso)
      : this.records.filter((row) =>
          sinceMs === undefined
            ? true
            : typeof row.timestampMs === "number" && row.timestampMs >= sinceMs,
        );
    const alerts = await this.listAlerts(20);
    return summarizeTelemetry(records, alerts, window, hours, configuredCostCeilingUsd());
  }

  async listAlerts(limit = 50, runId?: string): Promise<ObservabilityAlert[]> {
    if (this.db) {
      const rows = await this.db.listAlerts(limit, runId);
      return rows as ObservabilityAlert[];
    }
    const filtered = runId ? this.alerts.filter((alert) => alert.runId === runId) : this.alerts;
    return filtered.slice(0, Math.min(Math.max(1, limit), 200));
  }

  async getRun(runId: string) {
    const events = this.db
      ? await this.db.getRunTelemetry(runId)
      : this.records.filter((row) => row.runId === runId);
    const alerts = await this.listAlerts(50, runId);
    if (!events.length && !alerts.length) return null;
    return { runId, service: OBSERVABILITY_SERVICE, events, alerts };
  }
}

function digest(value: string) {
  return createHash("sha256").update(value).digest();
}

function authorize(req: FastifyRequest, reply: FastifyReply): boolean {
  reply.header("Cache-Control", "private, no-store");
  const expected = process.env.OBSERVABILITY_TOKEN?.trim() ?? "";
  if (!expected) {
    reply.code(503).send({ error: "OBSERVABILITY_UNCONFIGURED" });
    return false;
  }
  const header = req.headers.authorization;
  const query = req.query as { token?: unknown } | undefined;
  let supplied = "";
  if (typeof header === "string" && header.startsWith("Bearer ")) {
    supplied = header.slice(7).trim();
  } else if (typeof query?.token === "string") {
    supplied = query.token.trim();
  }
  if (!supplied) {
    reply.code(401).send({ error: "UNAUTHORIZED" });
    return false;
  }
  if (!timingSafeEqual(digest(supplied), digest(expected))) {
    reply.code(403).send({ error: "FORBIDDEN" });
    return false;
  }
  return true;
}

export async function observabilityRoutes(
  app: FastifyInstance,
  options: { store: ObservabilityStore },
) {
  app.get("/summary", async (req, reply) => {
    if (!authorize(req, reply)) return;
    const query = req.query as { window?: unknown } | undefined;
    return options.store.summary(query?.window);
  });

  app.get("/alerts", async (req, reply) => {
    if (!authorize(req, reply)) return;
    const query = req.query as { limit?: unknown } | undefined;
    const parsedLimit = Number(query?.limit);
    const limit = Number.isFinite(parsedLimit) ? parsedLimit : 50;
    return { alerts: await options.store.listAlerts(limit) };
  });

  app.get<{ Params: { runId: string } }>("/runs/:runId", async (req, reply) => {
    if (!authorize(req, reply)) return;
    const runId = req.params.runId;
    if (!UUID_PATTERN.test(runId)) return reply.code(400).send({ error: "INVALID_RUN_ID" });
    const trace = await options.store.getRun(runId);
    if (!trace) return reply.code(404).send({ error: "RUN_NOT_FOUND" });
    return trace;
  });
}
