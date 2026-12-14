import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { buildApp } from "./app.js";
import { parseServerConfig } from "./config.js";
import { databaseUrl } from "./planner/database.js";
import { accountMailer } from "./planner/mail.js";
import { webEnvironment } from "./web-environment.js";

async function start() {
  process.env.NODE_ENV = "production";
  const { host, port } = parseServerConfig({ ...process.env, PORT: process.env.PORT || "3000" });
  const web = new URL("../../web/", import.meta.url);
  const next = createRequire(new URL("package.json", web)).resolve("next/dist/bin/next");
  const api = buildApp({
    logger: true,
    databaseUrl: databaseUrl(),
    sendMail: accountMailer(),
    trustedProxyIp: "127.0.0.1",
  });
  // Finish PostgreSQL startup before opening the public port.
  const origin = await api.listen({ host: "127.0.0.1", port: 0 });
  const child = spawn(process.execPath, [next, "start", "-H", host, "-p", String(port)], {
    cwd: web,
    env: webEnvironment(process.env, origin),
    stdio: "inherit",
    windowsHide: true,
  });
  let stopping = false;
  const stop = () => {
    stopping = true;
    child.kill("SIGTERM");
  };
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
  child.once("error", () => api.log.error("Could not launch Next.js."));
  child.once("close", async (code) => {
    process.exitCode = stopping ? 0 : code || 1;
    await api.close();
  });
}

start().catch(() => {
  console.error("Startup failed. Check the build, database, port, mail and model settings.");
  process.exit(1);
});
