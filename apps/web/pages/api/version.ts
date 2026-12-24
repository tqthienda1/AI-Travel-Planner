import { request as http } from "node:http";
import { request as https } from "node:https";
import type { NextApiRequest, NextApiResponse } from "next";
import { resolveWebVersion } from "../../lib/version";

export default async function versionHandler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "METHOD_NOT_ALLOWED" });
  }
  const target = new URL("/version", process.env.PLANNER_API_ORIGIN || "http://127.0.0.1:3001");
  const transport = target.protocol === "https:" ? https : http;
  const fallback = () => {
    if (!res.headersSent && !res.writableEnded) {
      res.status(200).json(resolveWebVersion());
    }
  };
  await new Promise<void>((resolve) => {
    const upstream = transport(target, { method: "GET", timeout: 3000 }, (response) => {
      if ((response.statusCode ?? 500) >= 400) {
        response.resume();
        fallback();
        resolve();
        return;
      }
      res.statusCode = response.statusCode ?? 200;
      const contentType = response.headers["content-type"];
      res.setHeader("content-type", contentType || "application/json; charset=utf-8");
      response.on("error", () => {
        fallback();
        resolve();
      });
      response.pipe(res);
    });
    upstream.on("error", () => {
      fallback();
      resolve();
    });
    upstream.on("timeout", () => {
      upstream.destroy();
      fallback();
      resolve();
    });
    res.on("finish", resolve);
    upstream.end();
  });
}
