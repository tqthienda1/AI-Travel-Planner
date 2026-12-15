import type { NextApiRequest, NextApiResponse } from "next";
import { request as http } from "node:http";
import { request as https } from "node:https";
import { clientAddress } from "../../../lib/client-address";

export const config = { api: { bodyParser: false } };

export default async function planner(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "private, no-store");
  const { action } = req.query;
  if (req.method !== "POST" || typeof action !== "string" || !/^[a-z-]+$/.test(action)) {
    return res.status(404).json({ errors: ["ROUTE"] });
  }
  const ip = clientAddress(
    req.socket.remoteAddress,
    req.headers["x-forwarded-for"],
    process.env.TRUSTED_EDGE_IP,
  );
  if (!ip) return res.status(400).json({ errors: ["ORIGIN"] });
  const target = new URL(
    `/planner/${action}`,
    process.env.PLANNER_API_ORIGIN || "http://127.0.0.1:3001",
  );
  const request = target.protocol === "https:" ? https : http;
  // Stream the original body so Fastify still enforces route-specific limits.
  await new Promise<void>((resolve) => {
    function fail() {
      if (!res.headersSent && !res.destroyed) res.status(502).json({ errors: ["OFFLINE"] });
      else if (!res.writableEnded) res.destroy();
      resolve();
    }
    const upstream = request(
      target,
      {
        method: "POST",
        timeout: 95000,
        headers: {
          "x-forwarded-for": ip,
          "content-type": req.headers["content-type"] ?? "",
          "sec-fetch-site": req.headers["sec-fetch-site"] ?? "",
          cookie: req.headers.cookie ?? "",
        },
      },
      (response) => {
        res.statusCode = response.statusCode ?? 502;
        const runId = response.headers["x-planner-run-id"];
        if (
          typeof runId === "string" &&
          /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(runId)
        )
          res.setHeader("x-planner-run-id", runId);
        for (const name of ["content-type", "set-cookie", "retry-after"]) {
          const value = response.headers[name];
          if (value !== undefined) res.setHeader(name, value);
        }
        response.on("error", fail);
        response.pipe(res);
      },
    );
    upstream.on("error", fail);
    upstream.on("timeout", () => upstream.destroy(new Error("Upstream timeout")));
    res.on("finish", resolve);
    res.on("close", () => {
      if (!res.writableFinished) upstream.destroy();
      resolve();
    });
    req.pipe(upstream);
  });
}
