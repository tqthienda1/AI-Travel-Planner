import { randomUUID } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import { Run } from "./agent.js";
import type { SavedRun } from "@ai-travel-planner/shared";
import type { Stop } from "./catalog.js";

type Tool = Run["log"][number]["tool"];
type Step =
  | { seq: number; tool: Tool; atMs: number; durationMs: number; errors?: string[] }
  | { round: number; atMs: number };
type Stage = "manual" | "manual-options" | "propose" | "confirm" | "review" | "save";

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

  override beginRepair(required = 0) {
    if (!super.beginRepair(required)) return false;
    this.steps.push({ round: this.repairs, atMs: Date.now() - this.started });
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
        const step: Step = {
          seq: this.log.length,
          tool,
          atMs: start - this.started,
          durationMs: Date.now() - start,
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
      }
    }
  }
}

export function traceStage(req: FastifyRequest, reply: FastifyReply, run: WebRun, stage: Stage) {
  const started = Date.now();
  const offset = run.steps.length;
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
        errors: (trace.errors.length ? trace.errors : (trace.report ?? [])).map(code),
      },
      "Planner trace",
    );
  });
  return trace;
}
