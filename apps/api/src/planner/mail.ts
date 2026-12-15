import { createHmac } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { parseEnv } from "node:util";
import nodemailer from "nodemailer";
import { z } from "zod";
import { minutes, type Purpose } from "./database.js";

export type SendMail = (message: {
  email: string;
  purpose: Purpose;
  token: string;
}) => Promise<void>;

const transportCodes = new Set([
  "EAUTH",
  "ETIMEDOUT",
  "ECONNECTION",
  "ECONNREFUSED",
  "ECONNRESET",
  "EENVELOPE",
  "EDNS",
  "ESOCKET",
  "ETLS",
  "EMESSAGE",
  "EPIPE",
  "EPROTOCOL",
  "ENOTFOUND",
]);
export function mailFailure(error: unknown) {
  const { code, responseCode } = (error as { code?: unknown; responseCode?: unknown }) ?? {};
  return {
    code: typeof code === "string" && transportCodes.has(code) ? code : "UNKNOWN",
    ...(typeof responseCode === "number" &&
    Number.isInteger(responseCode) &&
    responseCode >= 400 &&
    responseCode <= 599
      ? { responseCode }
      : {}),
  };
}

function appOrigin(env: Record<string, string | undefined>) {
  const production = env.NODE_ENV === "production";
  let origin: URL;
  try {
    origin = new URL(env.APP_ORIGIN?.trim() || (production ? "" : "http://localhost:3000"));
  } catch {
    throw new Error("Check server mail settings.");
  }
  if (
    origin.username ||
    origin.password ||
    origin.pathname !== "/" ||
    origin.search ||
    origin.hash ||
    (origin.protocol !== "https:" &&
      (production ||
        origin.protocol !== "http:" ||
        !["127.0.0.1", "localhost"].includes(origin.hostname)))
  ) {
    throw new Error("Check server mail settings.");
  }
  return origin.origin;
}

export function mailSettings(env: Record<string, string | undefined>) {
  const production = env.NODE_ENV === "production";
  const origin = appOrigin(env);
  const host = env.SMTP_HOST?.trim() || (production ? "" : "127.0.0.1");
  const port = Number(env.SMTP_PORT?.trim() || (production ? 587 : 1025));
  const from = env.SMTP_FROM?.trim() || (production ? "" : "planner@example.test");
  const user = env.SMTP_USER?.trim();
  const pass = env.SMTP_PASSWORD?.trim() ? env.SMTP_PASSWORD : undefined;
  const loopback = !production && ["127.0.0.1", "localhost"].includes(host);
  if (
    !host ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    !z.string().email().safeParse(from).success ||
    Boolean(user) !== Boolean(pass)
  )
    throw new Error("Check server mail settings.");
  return { origin, host, port, from, user, pass, loopback };
}

function appsScriptMailer(url: string, secret: string, origin: string): SendMail {
  if (
    !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url) ||
    secret.length < 32 ||
    !origin.startsWith("https://")
  ) {
    throw new Error("Check Apps Script mail settings.");
  }
  return async ({ email, purpose, token }) => {
    const payload = JSON.stringify({ email, purpose, token, origin, timestamp: Date.now() });
    const signature = createHmac("sha256", secret).update(payload).digest("base64");
    const signal = AbortSignal.timeout(20000);
    try {
      let response = await fetch(url, {
        method: "POST",
        redirect: "manual",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payload, signature }),
        signal,
      });
      // ContentService redirects to a single-use URL. Never forward the signed POST.
      if (response.status === 302 || response.status === 303) {
        const target = new URL(response.headers.get("location") ?? "");
        if (
          target.origin !== "https://script.googleusercontent.com" ||
          target.username ||
          target.password
        )
          throw new Error();
        response = await fetch(target, { redirect: "error", signal });
      }
      if (!response.ok || (await response.text()).trim() !== "sent") throw new Error();
    } catch {
      throw new Error("Account email delivery failed.");
    }
  };
}

export function accountMailer(env: NodeJS.ProcessEnv = process.env): SendMail {
  const production = env.NODE_ENV === "production";
  const file = join(homedir(), ".config", "ai-travel-planner", "mail.env");
  const local = !production && existsSync(file) ? parseEnv(readFileSync(file, "utf8")) : {};
  const settings = { ...local, ...env };
  const url = settings.APPS_SCRIPT_URL?.trim() ?? "";
  const secret = settings.APPS_SCRIPT_SECRET?.trim() ?? "";
  if (url || secret) return appsScriptMailer(url, secret, appOrigin(settings));
  const { origin, host, port, from, user, pass, loopback } = mailSettings(settings);
  const transport = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: !loopback && port !== 465,
    ...(user && pass ? { auth: { user, pass } } : {}),
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 12000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  return async ({ email, purpose, token }) => {
    const verify = purpose === "verify";
    const link = `${origin}/#${purpose}=${token}`;
    const action = verify ? "Xác thực email" : "Đặt lại mật khẩu";
    const intro = verify
      ? "Đăng nhập đúng tài khoản và xác nhận địa chỉ email của bạn."
      : "Mở liên kết để chọn mật khẩu mới cho tài khoản của bạn.";
    const expires = `Liên kết chỉ dùng được một lần trong ${verify ? "24 giờ" : `${minutes.reset} phút`}. Nếu bạn không yêu cầu, hãy bỏ qua thư này.`;
    await transport.sendMail({
      from: { name: "AI Travel Planner", address: from },
      to: { name: "", address: email },
      subject: `${action} · AI Travel Planner`,
      text: `${intro}\n\n${link}\n\n${expires}`,
      html: `<div lang="vi" style="max-width:480px;margin:auto;padding:28px;font:16px/1.6 Arial,sans-serif;color:#172a28"><strong>AI Travel Planner</strong><h2>${action}</h2><p>${intro}</p><p style="margin:26px 0"><a style="display:inline-block;background:#1d3c38;color:#fff;text-decoration:none;padding:12px 22px;border-radius:25px" href="${link}">${action}</a></p><p style="font-size:14px;color:#4b6360">${expires}</p></div>`,
    });
  };
}
