import { randomUUID } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import { Run } from "./agent.js";
import type { SavedRun } from "@ai-travel-planner/shared";
import type { Stop } from "./catalog.js";

export const OBSERVABILITY_SERVICE = "ai-travel-planner-api";

type Tool = Run["log"][number]["tool"];
type Step =
  | { seq: number; tool: Tool; atMs: number; durationMs: number; errors?: string[] }
  | { round: number; atMs: number };
type Stage = "manual" | "manual-options" | "propose" | "confirm" | "review" | "save";

export type ToolTelemetry = {
  seq: number;
  tool: Tool;
  atMs: number;
  durationMs: number;
  schemaValid: boolean;
  errors: string[];
};

export type ModelTelemetry = {
  attempt: number;
  model: string | null;
  relaxed: boolean;
  status: number | null;
  failure: "invalid-ranking" | "bad-request" | "timeout" | "error" | null;
  durationMs: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  costUsd: number;
  pricingSource: "groq-free" | "unknown";
  tokenLimit: number | null;
  remainingTokens: number | null;
};

export type RepairOutcome = "retry" | "recovered" | "exhausted" | "stopped";

export type RepairTelemetry = {
  round: number;
  atMs: number;
  startedAtMs: number;
  durationMs: number;
  outcome: RepairOutcome;
  finalized: boolean;
};

export type RunObservabilityEvent = {
  event: "planner.run_event";
  service: string;
  runId: string;
  timestampMs: number;
  mode: "agent" | "manual";
  stage: Stage;
  status: number;
  outcome: "ok" | "saved" | "blocked" | "replayed";
  openedAtMs: number;
  elapsedMs: number;
  durationMs: number;
  edits: number;
  toolCalls: number;
  toolValidCount: number;
  toolInvalidCount: number;
  repairs: number;
  repairExhausted: boolean;
  limitHit: "REPAIRS" | "TOOLS" | "TIME" | null;
  model: string | null;
  modelCalls: number;
  modelErrors: number;
  modelTimeouts: number;
  promptTokens: number;
  completionTokens: number;
  costUsd: number;
  validation: "passed" | "failed" | null;
  errors: string[];
};

export type ObservabilityRecord =
  | ({
      event: "planner.tool";
      service: string;
      runId: string;
      timestampMs: number;
      mode: "agent" | "manual";
      stage: Stage;
    } & ToolTelemetry)
  | ({
      event: "planner.model";
      service: string;
      runId: string;
      timestampMs: number;
      mode: "agent" | "manual";
      stage: Stage;
    } & ModelTelemetry)
  | {
      event: "planner.repair";
      service: string;
      runId: string;
      timestampMs: number;
      mode: "agent" | "manual";
      stage: Stage;
      round: number;
      atMs: number;
      durationMs: number;
      outcome: RepairOutcome;
    }
  | RunObservabilityEvent;

export type ObservabilitySink = (records: ObservabilityRecord[]) => void | Promise<void>;

// Never serialize a message or an arbitrary object returned by a tool.
const knownCodes = new Set([
  "CAP",
  "CHANGED",
  "CONFIRM",
  "EMPTY",
  "FEW",
  "FORECAST",
  "HOURS",
  "ITEM",
  "MODEL",
  "MANUAL_ORDER",
  "UNAVAILABLE",
  "ORDER",
  "PIN",
  "PLACE",
  "RAIN",
  "REMOVED",
  "REPAIRS",
  "SCHEMA",
  "SELECTION",
  "TIME",
  "TOOLS",
  "TOTAL",
  "TRAVEL",
]);
function code(value: string) {
  return knownCodes.has(value) ? value : "UNKNOWN";
}

// Keep telemetry separate from the CLI tool log, whose arguments include member IDs.
export class WebRun extends Run {
  constructor(readonly mode: "agent" | "manual" = "agent") {
    super();
  }
  readonly runId = randomUUID();
  readonly steps: Step[] = [];
  readonly toolTelemetry: ToolTelemetry[] = [];
  readonly modelTelemetry: ModelTelemetry[] = [];
  readonly repairTelemetry: RepairTelemetry[] = [];
  private previous?: Stop[];
  edits = 0;
  readonly blocked: Record<string, number> = {};

  // Copy only public trace fields after successful final validation.
  snapshot(): SavedRun {
    return {
      runId: this.runId,
      mode: this.mode,
      openedAtMs: this.started,
      validatedAtMs: Date.now(),
      edits: this.edits,
      repairs: this.repairs,
      validation: "passed",
      blocked: { ...this.blocked },
      steps: this.steps.map((step) =>
        "tool" in step
          ? {
              seq: step.seq,
              tool: step.tool,
              atMs: step.atMs,
              durationMs: step.durationMs,
              errors: step.errors?.map(code) ?? [],
            }
          : { round: step.round, atMs: step.atMs },
      ),
    };
  }

  // Count observable field changes between submissions. Reordering is one edit,
  // excluding automatic time shifts. Never log the snapshots themselves.
  observe(stops: Stop[], source: "edit" | "reorder" | "selection" = "edit") {
    const before = this.previous;
    this.previous = stops;
    if (!before) return;
    if (before.length !== stops.length || stops.some((s, i) => before[i]?.id !== s.id))
      this.edits++;
    // Confirming places regenerates both times and default items.
    if (source === "selection") return;
    for (const stop of stops) {
      const old = before.find((s) => s.id === stop.id);
      if (!old) continue;
      if (source === "edit") {
        if (stop.start !== old.start) this.edits++;
        if (stop.end !== old.end) this.edits++;
      }
      this.edits += stop.items.filter((item, i) => item !== old.items[i]).length;
    }
  }

  recordModelCall(entry: ModelTelemetry) {
    this.modelTelemetry.push({ ...entry });
  }

  finalizeRepairs(succeeded: boolean, warning: string) {
    const now = Date.now();
    const last = this.repairTelemetry.at(-1);
    if (!last || last.finalized) return;
    last.durationMs = Math.max(0, now - last.startedAtMs);
    last.outcome =
      warning === "REPAIRS" ? "exhausted" : warning ? "stopped" : succeeded ? "recovered" : "retry";
    last.finalized = true;
  }

  override beginRepair(required = 0) {
    const now = Date.now();
    const prev = this.repairTelemetry.at(-1);
    if (!super.beginRepair(required)) {
      if (prev && !prev.finalized && this.warning) {
        prev.durationMs = Math.max(0, now - prev.startedAtMs);
        prev.outcome = this.warning === "REPAIRS" ? "exhausted" : "stopped";
        prev.finalized = true;
      }
      return false;
    }
    if (prev && !prev.finalized) {
      prev.durationMs = Math.max(0, now - prev.startedAtMs);
      prev.outcome = "retry";
      prev.finalized = true;
    }
    this.steps.push({ round: this.repairs, atMs: now - this.started });
    this.repairTelemetry.push({
      round: this.repairs,
      atMs: now - this.started,
      startedAtMs: now,
      durationMs: 0,
      outcome: "retry",
      finalized: false,
    });
    return true;
  }

  override tool<T>(tool: Tool, args: unknown, read: () => T) {
    const start = Date.now();
    const before = this.log.length;
    let value: T | undefined;
    try {
      value = super.tool(tool, args, read);
      return value;
    } finally {
      if (this.log.length > before) {
        const durationMs = Date.now() - start;
        const atMs = start - this.started;
        const step: Step = {
          seq: this.log.length,
          tool,
          atMs,
          durationMs,
        };
        // The scheduler can append PIN after validation. Keep just the error codes.
        if (
          tool === "validate_plan" &&
          value &&
          typeof value === "object" &&
          "errors" in value &&
          Array.isArray(value.errors)
        )
          step.errors = value.errors;
        this.steps.push(step);
        this.toolTelemetry.push({
          seq: step.seq,
          tool,
          atMs,
          durationMs,
          schemaValid: this.lastToolValid,
          errors: step.errors?.map(code) ?? [],
        });
      }
    }
  }
}

export function traceStage(
  req: FastifyRequest,
  reply: FastifyReply,
  run: WebRun,
  stage: Stage,
  sink?: ObservabilitySink,
) {
  const started = Date.now();
  const offset = run.steps.length;
  const toolOffset = run.toolTelemetry.length;
  const modelOffset = run.modelTelemetry.length;
  const repairOffset = run.repairTelemetry.length;
  const trace: { errors: string[]; report?: string[]; replayed: boolean } = {
    errors: [],
    replayed: false,
  };
  // Only an authenticated owner with a matching private draft can continue a run.
  reply.header("x-planner-run-id", run.runId);
  reply.raw.once("finish", () => {
    const now = Date.now();
    const status = reply.statusCode;
    const steps = run.steps
      .slice(offset)
      .map((step) =>
        "errors" in step && step.errors ? { ...step, errors: step.errors.map(code) } : step,
      );
    const validated =
      trace.report &&
      (run.mode === "manual" || stage !== "confirm" || steps.some((step) => "errors" in step));
    const validation = !validated ? null : trace.report?.length ? "failed" : "passed";
    if (validation === "failed") {
      for (const violation of new Set(trace.report?.map(code)))
        run.blocked[violation] = (run.blocked[violation] ?? 0) + 1;
    }
    const blocked = status >= 400 || !!run.warning || validation === "failed";
    const outcome = blocked
      ? "blocked"
      : trace.replayed
        ? "replayed"
        : stage === "save"
          ? "saved"
          : "ok";
    const errors = (trace.errors.length ? trace.errors : (trace.report ?? [])).map(code);
    // Preserve the exact planner.trace shape for KAN-73 log parsing.
    req.log.info(
      {
        event: "planner.trace",
        mode: run.mode,
        openedAtMs: run.started,
        edits: run.edits,
        runId: run.runId,
        stage,
        status,
        outcome,
        durationMs: now - started,
        elapsedMs: now - run.started,
        steps,
        toolCalls: run.log.length,
        repairs: run.repairs,
        warning: run.warning ? code(run.warning) : null,
        validation,
        errors,
      },
      "Planner trace",
    );

    run.finalizeRepairs(!blocked, run.warning);
    const records: ObservabilityRecord[] = [];
    for (const tool of run.toolTelemetry.slice(toolOffset)) {
      const record: ObservabilityRecord = {
        event: "planner.tool",
        service: OBSERVABILITY_SERVICE,
        runId: run.runId,
        timestampMs: now,
        mode: run.mode,
        stage,
        seq: tool.seq,
        tool: tool.tool,
        atMs: tool.atMs,
        durationMs: tool.durationMs,
        schemaValid: tool.schemaValid,
        errors: tool.errors,
      };
      records.push(record);
      req.log.info(record, "Planner tool");
    }
    for (const model of run.modelTelemetry.slice(modelOffset)) {
      const record: ObservabilityRecord = {
        event: "planner.model",
        service: OBSERVABILITY_SERVICE,
        runId: run.runId,
        timestampMs: now,
        mode: run.mode,
        stage,
        ...model,
      };
      records.push(record);
      req.log.info(record, "Planner model");
    }
    for (const repair of run.repairTelemetry.slice(repairOffset)) {
      const record: ObservabilityRecord = {
        event: "planner.repair",
        service: OBSERVABILITY_SERVICE,
        runId: run.runId,
        timestampMs: now,
        mode: run.mode,
        stage,
        round: repair.round,
        atMs: repair.atMs,
        durationMs: repair.durationMs,
        outcome: repair.outcome,
      };
      records.push(record);
      req.log.info(record, "Planner repair");
    }
    const toolValidCount = run.toolTelemetry.filter((t) => t.schemaValid).length;
    const toolInvalidCount = run.toolTelemetry.length - toolValidCount;
    const repairExhausted =
      run.warning === "REPAIRS" || run.repairTelemetry.some((r) => r.outcome === "exhausted");
    const limitHit =
      run.warning === "REPAIRS" || run.warning === "TOOLS" || run.warning === "TIME"
        ? run.warning
        : null;
    const runEvent: RunObservabilityEvent = {
      event: "planner.run_event",
      service: OBSERVABILITY_SERVICE,
      runId: run.runId,
      timestampMs: now,
      mode: run.mode,
      stage,
      status,
      outcome,
      openedAtMs: run.started,
      elapsedMs: now - run.started,
      durationMs: now - started,
      edits: run.edits,
      toolCalls: run.log.length,
      toolValidCount,
      toolInvalidCount,
      repairs: run.repairs,
      repairExhausted,
      limitHit,
      model: run.modelTelemetry.at(-1)?.model ?? null,
      modelCalls: run.modelTelemetry.length,
      modelErrors: run.modelTelemetry.filter((m) => m.failure !== null && m.failure !== "timeout")
        .length,
      modelTimeouts: run.modelTelemetry.filter((m) => m.failure === "timeout").length,
      promptTokens: run.modelTelemetry.reduce((sum, m) => sum + m.promptTokens, 0),
      completionTokens: run.modelTelemetry.reduce((sum, m) => sum + m.completionTokens, 0),
      costUsd: run.modelTelemetry.reduce((sum, m) => sum + m.costUsd, 0),
      validation,
      errors,
    };
    records.push(runEvent);
    req.log.info(runEvent, "Planner run event");
    if (sink) {
      try {
        const result = sink(records);
        if (result && typeof (result as Promise<void>).catch === "function") {
          (result as Promise<void>).catch(() => {
            req.log.error(
              { service: OBSERVABILITY_SERVICE, runId: run.runId },
              "Observability sink failed",
            );
          });
        }
      } catch {
        req.log.error(
          { service: OBSERVABILITY_SERVICE, runId: run.runId },
          "Observability sink failed",
        );
      }
    }
  });
  return trace;
}
