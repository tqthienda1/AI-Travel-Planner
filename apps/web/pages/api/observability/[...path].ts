import { request as http } from "node:http";
import { request as https } from "node:https";
import type { NextApiRequest, NextApiResponse } from "next";

const ALLOWED_PATH = /^(summary|alerts|runs\/[a-f0-9-]{36})$/i;
const ALLOWED_WINDOWS = new Set(["1h", "24h", "7d", "all"]);

export default async function observabilityProxy(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "private, no-store");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "METHOD_NOT_ALLOWED" });
  }
  const segments = req.query.path;
  const subPath = Array.isArray(segments) ? segments.join("/") : String(segments ?? "");
  if (!ALLOWED_PATH.test(subPath)) {
    return res.status(404).json({ error: "NOT_FOUND" });
  }
  const target = new URL(
    `/observability/${subPath}`,
    process.env.PLANNER_API_ORIGIN || "http://127.0.0.1:3001",
  );
  if (typeof req.query.window === "string" && ALLOWED_WINDOWS.has(req.query.window)) {
    target.searchParams.set("window", req.query.window);
  }
  if (typeof req.query.limit === "string" && /^\d{1,3}$/.test(req.query.limit)) {
    target.searchParams.set("limit", req.query.limit);
  }
  if (typeof req.query.token === "string" && req.query.token.trim()) {
    target.searchParams.set("token", req.query.token.trim());
  }
  const transport = target.protocol === "https:" ? https : http;
  const headers: Record<string, string> = {};
  if (typeof req.headers.authorization === "string") {
    headers.authorization = req.headers.authorization;
  }

  await new Promise<void>((resolve) => {
    function fail() {
      if (!res.headersSent && !res.destroyed) res.status(502).json({ error: "OFFLINE" });
      else if (!res.writableEnded) res.destroy();
      resolve();
    }
    const upstream = transport(target, { method: "GET", timeout: 10000, headers }, (response) => {
      res.statusCode = response.statusCode ?? 502;
      const contentType = response.headers["content-type"];
      if (contentType) res.setHeader("content-type", contentType);
      response.on("error", fail);
      response.pipe(res);
    });
    upstream.on("error", fail);
    upstream.on("timeout", () => upstream.destroy(new Error("Upstream timeout")));
    res.on("finish", resolve);
    res.on("close", () => {
      if (!res.writableFinished) upstream.destroy();
      resolve();
    });
    upstream.end();
  });
}
