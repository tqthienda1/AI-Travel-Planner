import { PROBLEM_CONTENT_TYPE, createProblemDetails } from "@ai-travel-planner/shared";
import Fastify, { type FastifyInstance } from "fastify";
import { isIP } from "node:net";
import { plannerRoutes } from "./planner/routes.js";
import { ObservabilityStore, observabilityRoutes } from "./planner/observability.js";
import type { SendMail } from "./planner/mail.js";
import { registerPlansSavePlugin } from "./plans-save/route.js";
import type { PlansSaveRuntimeOptions } from "./plans-save/types.js";
import { resolveVersion } from "./version.js";

export interface BuildAppOptions {
  trustedProxyIp?: string | undefined;
  sendMail?: SendMail;
  databaseUrl?: string;
  logger?: boolean;
  plansSave?: PlansSaveRuntimeOptions;
}

export function buildApp(options: BuildAppOptions = {}): FastifyInstance {
  const proxy = options.trustedProxyIp?.trim();
  if (proxy && !isIP(proxy)) throw new Error("Invalid trusted proxy IP.");
  const app = Fastify({
    trustProxy: proxy ? (address, hop) => hop === 0 && address === proxy : false,
    logger: options.logger ?? false,
  });

  app.get("/health", async () => {
    return {
      status: "ok",
      service: "ai-travel-planner-api",
    };
  });

  app.get("/version", async (_request, reply) => {
    reply.header("Cache-Control", "no-store");
    return resolveVersion();
  });

  const observabilityStore = new ObservabilityStore();

  app.register(registerPlansSavePlugin, options.plansSave ?? {});
  app.register(observabilityRoutes, {
    prefix: "/observability",
    store: observabilityStore,
  });
  app.register(plannerRoutes, {
    prefix: "/planner",
    databaseUrl: options.databaseUrl,
    sendMail: options.sendMail,
    observability: (records) => observabilityStore.ingest(records, app.log),
    onDatabaseReady: (db) => observabilityStore.attachDatabase(db),
  });

  app.setNotFoundHandler((request, reply) => {
    const problem = createProblemDetails({
      type: "https://ai-travel-planner.local/problems/not-found",
      title: "Not Found",
      status: 404,
      detail: `Route ${request.method} ${request.url} does not exist.`,
      instance: request.url,
    });
    return reply.code(404).type(PROBLEM_CONTENT_TYPE).send(problem);
  });

  app.setErrorHandler((error: unknown, request, reply) => {
    const maybeStatus =
      typeof error === "object" && error !== null && "statusCode" in error
        ? (error as { statusCode?: unknown }).statusCode
        : undefined;
    const statusCode =
      typeof maybeStatus === "number" && maybeStatus >= 400 && maybeStatus <= 599
        ? maybeStatus
        : 500;
    const message = error instanceof Error ? error.message : "Request failed.";

    const problem = createProblemDetails({
      type: "https://ai-travel-planner.local/problems/internal-error",
      title: statusCode >= 500 ? "Internal Server Error" : "Request Error",
      status: statusCode,
      detail:
        statusCode >= 500 ? "An unexpected error occurred while processing the request." : message,
      instance: request.url,
    });

    return reply.code(statusCode).type(PROBLEM_CONTENT_TYPE).send(problem);
  });

  return app;
}
