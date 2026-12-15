import { randomUUID } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import { Run } from "./agent.js";

type Tool = Run["log"][number]["tool"];
type Step =
  | { seq: number; tool: Tool; atMs: number; durationMs: number; errors?: string[] }
  | { round: number; atMs: number };
type Stage = "propose" | "confirm" | "review" | "save";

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
  readonly runId = randomUUID();
  readonly steps: Step[] = [];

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
      trace.report && (stage !== "confirm" || steps.some((step) => "errors" in step));
    const validation = !validated ? null : trace.report?.length ? "failed" : "passed";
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
