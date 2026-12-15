import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { buildApp } from "./app.js";

const address = /^demo-[0-9a-f-]{36}@example\.test$/;
const accounts = z
  .array(
    z.object({
      email: z.string().regex(address),
      password: z.string().regex(/^[A-Za-z0-9_-]{32}$/),
    }),
  )
  .length(4);

function privateAccounts(name: string) {
  const dir = join(homedir(), ".config", "ai-travel-planner");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = join(dir, name);
  if (!existsSync(file)) {
    const data = Array.from({ length: 4 }, () => ({
      email: `demo-${randomUUID()}@example.test`,
      password: randomBytes(24).toString("base64url"),
    }));
    writeFileSync(file, JSON.stringify(data, null, 2), { flag: "wx", mode: 0o600 });
  }
  const data = accounts.parse(JSON.parse(readFileSync(file, "utf8")));
  if (new Set(data.map((a) => a.email)).size !== 4) throw new Error();
  return data;
}

async function provision() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error();
  const target = new URL(databaseUrl);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(target.hostname);
  const test = local && target.pathname.endsWith("_test");
  if (
    !test &&
    !(
      process.argv[2] === "--neon" &&
      target.hostname.endsWith(".neon.tech") &&
      target.searchParams.get("sslmode") === "verify-full"
    )
  )
    throw new Error();
  const name = test ? "demo-test.json" : "demo-neon.json";
  const profiles = privateAccounts(name);
  // A private mailbox for the four synthetic addresses. This app never listens on a port.
  const inbox = new Map<string, string>();
  const app = buildApp({
    databaseUrl,
    sendMail: async ({ email, purpose, token }) => {
      if (purpose !== "verify" || !profiles.some((p) => p.email === email)) throw new Error();
      inbox.set(email, token);
    },
  });
  let invite: string | undefined;
  try {
    for (const profile of profiles) {
      let cookie = "";
      async function post(action: string, payload: object = {}) {
        const response = await app.inject({
          method: "POST",
          url: `/planner/${action}`,
          headers: { cookie },
          payload,
        });
        const header = response.headers["set-cookie"];
        if (header) cookie = String(header).split(";")[0] ?? "";
        if (action === "login" && response.statusCode === 401) return;
        if (response.statusCode >= 300) throw new Error();
        return response.json();
      }
      const account = (await post("login", profile)) ?? (await post("register", profile));
      if (!account.verified) {
        if (!inbox.has(profile.email)) await post("resend-verification");
        await post("verify-email", { token: inbox.get(profile.email) });
      }
      const group = await post("session", invite ? { invite } : {});
      invite = group.invite;
      await post("logout");
    }
    console.log(`Four verified demo accounts ready. Use the private ${name} file. Owner first.`);
  } finally {
    await app.close();
  }
}

provision().catch(() => {
  console.error("Demo setup failed. Check the target, private demo file and database access.");
  process.exitCode = 1;
});
