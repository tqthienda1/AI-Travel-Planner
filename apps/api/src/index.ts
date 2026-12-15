import { buildApp } from "./app.js";
import { parseServerConfig } from "./config.js";
import { databaseUrl } from "./planner/database.js";
import { accountMailer } from "./planner/mail.js";

const { port, host } = parseServerConfig(
  process.env.NODE_ENV === "production" ? process.env : { HOST: "127.0.0.1", ...process.env },
);

const app = buildApp({
  logger: true,
  databaseUrl: databaseUrl(),
  sendMail: accountMailer(),
  trustedProxyIp:
    process.env.TRUSTED_PROXY_IP?.trim() ||
    (process.env.NODE_ENV !== "production" && host === "127.0.0.1" ? host : undefined),
});

app
  .listen({ port, host })
  .then(() => {
    app.log.info(`API server listening on http://${host}:${port}`);
  })
  .catch(() => {
    app.log.error("Failed to start API server. Check PostgreSQL and the configured port.");
    process.exit(1);
  });
