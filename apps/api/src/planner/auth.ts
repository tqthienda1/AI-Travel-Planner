import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import { z } from "zod";
import { type Database, lifetime, type Purpose } from "./database.js";
import { mailFailure, type SendMail } from "./mail.js";
import { AuthLimits, PasswordQueue } from "./limits.js";

const credentials = z
  .object({
    email: z.string().trim().toLowerCase().max(254).email(),
    password: z.string().min(8).max(128),
  })
  .strict();

function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(
      password,
      salt,
      64,
      { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (error, result) => {
        if (error) reject(error);
        else resolve(result);
      },
    );
  });
}
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const key = await derive(password, salt);
  return `scrypt-v1$${salt}$${key.toString("hex")}`;
}
export async function verifyPassword(password: string, record?: string) {
  const [version, salt, key] = record?.split("$") ?? [];
  const attempt = await derive(password, salt ?? randomBytes(16).toString("hex"));
  const expected = Buffer.from(key ?? "", "hex");
  return (
    version === "scrypt-v1" &&
    expected.length === attempt.length &&
    timingSafeEqual(expected, attempt)
  );
}
const digest = (token: string) => createHash("sha256").update(token).digest("hex");
export function sessionKey(req: FastifyRequest) {
  const token = req.headers.cookie?.match(/(?:^|;\s*)atp_account=([a-f0-9]{64})(?:;|$)/)?.[1];
  return token ? digest(token) : "";
}
function cookie(reply: FastifyReply, token: string) {
  reply.header(
    "Set-Cookie",
    `atp_account=${token}; Path=/planner; HttpOnly; SameSite=Lax; Max-Age=${token ? lifetime : 0}${process.env.NODE_ENV === "production" ? "; Secure" : ""}`,
  );
}

const link = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/) }).strict();
const reset = link.extend({ password: credentials.shape.password });
const forgot = credentials.pick({ email: true });

export function authRoutes(
  app: FastifyInstance,
  db: Database,
  forget: (key: string) => void,
  sendMail: SendMail | undefined,
) {
  const limits = new AuthLimits();
  const passwords = new PasswordQueue();
  function overloaded(reply: FastifyReply) {
    return reply
      .header("Retry-After", "5")
      .code(503)
      .send({ errors: ["OVERLOADED"] });
  }
  async function deliver(email: string, purpose: Purpose) {
    try {
      if (!sendMail) return false;
      const token = randomBytes(32).toString("hex");
      const delivery = await db.prepareDelivery(email, purpose);
      if (!delivery) return true;
      await sendMail({ email, purpose, token });
      await db.activateDelivery(delivery, purpose, digest(token));
      return true;
    } catch (error) {
      app.log.error({ ...mailFailure(error), purpose }, "Account email delivery failed");
      return false;
    }
  }
  const small = { bodyLimit: 4096 };
  app.post("/forgot-password", small, async (req, reply) => {
    const input = forgot.safeParse(req.body);
    if (!input.success) return reply.code(400).send({ errors: ["EMAIL"] });
    const { email } = input.data;
    if (!limits.allowed(`forgot-ip:${req.ip}`, 30))
      return reply.code(429).send({ errors: ["LIMIT"] });
    // The client receives the same reply before any account lookup or SMTP work finishes.
    if (limits.allowed(`reset:${email}`, 3)) void deliver(email, "reset");
    return reply.code(202).send({ ok: true });
  });
  app.post("/resend-verification", small, async (req, reply) => {
    const account = await db.me(sessionKey(req));
    if (!account) return reply.code(401).send({ errors: ["SESSION"] });
    if (!limits.allowed(`verify:${account.id}`, 3))
      return reply.code(429).send({ errors: ["LIMIT"] });
    if (!account.verified && !(await deliver(account.email, "verify")))
      return reply.code(503).send({ errors: ["MAIL"] });
    return { ok: true };
  });
  app.post("/verify-email", small, async (req, reply) => {
    if (
      !limits.allowed(`verify-ip:${req.ip}`, 30) ||
      !limits.allowed(`confirm:${req.ip}:${sessionKey(req)}`, 10)
    )
      return reply.code(429).send({ errors: ["LIMIT"] });
    const input = link.safeParse(req.body);
    if (!input.success || !(await db.verifyEmail(digest(input.data.token), sessionKey(req))))
      return reply.code(400).send({ errors: ["LINK"] });
    return { ok: true };
  });
  app.post("/reset-password", small, async (req, reply) => {
    const input = reset.safeParse(req.body);
    if (!input.success) {
      const badPassword = input.error.issues.every((issue) => issue.path[0] === "password");
      return reply.code(400).send({ errors: [badPassword ? "PASSWORD" : "LINK"] });
    }
    if (!limits.allowed(`change:${req.ip}`, 20)) return reply.code(429).send({ errors: ["LIMIT"] });
    const key = digest(input.data.token);
    if (!(await db.canReset(key))) return reply.code(400).send({ errors: ["LINK"] });
    const hash = await passwords.run(() => hashPassword(input.data.password));
    if (hash === undefined) return overloaded(reply);
    if (!(await db.resetPassword(key, hash))) return reply.code(400).send({ errors: ["LINK"] });
    return { ok: true };
  });
  for (const register of [true, false]) {
    app.post(register ? "/register" : "/login", { bodyLimit: 4096 }, async (req, reply) => {
      const input = credentials.safeParse(req.body);
      if (!input.success) return reply.code(400).send({ errors: ["CREDENTIALS"] });
      const { email, password } = input.data;
      if (!limits.credentials(req.ip, email, register))
        return reply.code(429).send({ errors: ["LIMIT"] });
      const checkedHash = register ? undefined : await db.credentials(email);
      const proof = register
        ? await passwords.run(() => hashPassword(password))
        : await passwords.run(() => verifyPassword(password, checkedHash));
      if (proof === undefined) return overloaded(reply);
      if (!proof) return reply.code(401).send({ errors: ["INVALID"] });
      const hash = typeof proof === "string" ? proof : undefined;
      const token = randomBytes(32).toString("hex");
      const previous = sessionKey(req);
      const account = await db.signIn(email, hash, digest(token), previous, checkedHash);
      if (!account)
        return reply
          .code(register ? 409 : 401)
          .send({ errors: [register ? "DUPLICATE" : "INVALID"] });
      limits.signedIn(req.ip, email);
      forget(previous);
      cookie(reply, token);
      if (register) {
        const sent = await deliver(email, "verify");
        return reply.code(201).send({ ...account, sent });
      }
      return account;
    });
  }
  app.post("/me", async (req, reply) => {
    const key = sessionKey(req);
    const account = key && (await db.me(key));
    return account || reply.code(401).send({ errors: ["SESSION"] });
  });
  app.post("/logout", async (req, reply) => {
    const key = sessionKey(req);
    if (key) await db.logout(key);
    forget(key);
    cookie(reply, "");
    return { ok: true };
  });
}
