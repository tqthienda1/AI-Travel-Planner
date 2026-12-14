import { createHmac, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { afterEach, expect, it, vi } from "vitest";
import { accountMailer } from "../src/planner/mail.js";

const endpoint = "https://script.google.com/macros/s/test-deployment/exec";
const origin = "https://planner.example.test";
const secret = randomBytes(32).toString("hex");
const config = {
  NODE_ENV: "production",
  APP_ORIGIN: origin,
  APPS_SCRIPT_URL: endpoint,
  APPS_SCRIPT_SECRET: secret,
};
const message = { email: "demo@example.test", purpose: "verify" as const, token: "a".repeat(64) };
afterEach(() => vi.unstubAllGlobals());

function fakeGoogle() {
  const sendEmail = vi.fn();
  const properties = new Map([["APPS_SCRIPT_SECRET", secret]]);
  const relay = runInNewContext(
    `${readFileSync(new URL("../../../scripts/account-mail.gs", import.meta.url), "utf8")}\ndoPost`,
    {
      PropertiesService: {
        getScriptProperties: () => ({
          getProperty: (key: string) => properties.get(key),
          getProperties: () => Object.fromEntries(properties),
          setProperty: (key: string, value: string) => properties.set(key, value),
          deleteProperty: (key: string) => properties.delete(key),
        }),
      },
      Utilities: {
        computeHmacSha256Signature: (body: string, key: string) =>
          createHmac("sha256", key).update(body).digest(),
        base64Encode: (bytes: Buffer) => bytes.toString("base64"),
      },
      MailApp: { sendEmail, getRemainingDailyQuota: () => 5 },
      ContentService: { createTextOutput: (text: string) => text },
      LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: vi.fn() }) },
    },
  );
  const post = (contents: string) => relay({ postData: { contents } });
  return { post, sendEmail };
}

it("delivers signed verification and reset links without sending the secret", async () => {
  const { post, sendEmail } = fakeGoogle();
  const request = vi.fn(async (url: string, init: RequestInit) => {
    expect(url).toBe(endpoint);
    expect(init.method).toBe("POST");
    const body = String(init.body);
    expect(body).not.toContain(secret);
    expect(post(body.replace("demo@", "other@"))).toBe("rejected");
    const answer = post(body);
    expect(post(body)).toBe("rejected");
    return new Response(answer);
  });
  vi.stubGlobal("fetch", request);
  const send = accountMailer(config);
  await send(message);
  await send({ ...message, purpose: "reset", token: "b".repeat(64) });
  expect(sendEmail).toHaveBeenCalledTimes(2);
  expect(sendEmail.mock.calls[0]?.[2]).toContain(`${origin}/#verify=${message.token}`);
  expect(sendEmail.mock.calls[1]?.[2]).toContain(`${origin}/#reset=${"b".repeat(64)}`);
});

it("rejects stale messages and multiple recipients even with a valid signature", () => {
  const { post, sendEmail } = fakeGoogle();
  for (const changes of [{ timestamp: 0 }, { email: "demo@example.test,other@example.test" }]) {
    const payload = JSON.stringify({ ...message, timestamp: Date.now(), origin, ...changes });
    const signature = createHmac("sha256", secret).update(payload).digest("base64");
    expect(post(JSON.stringify({ payload, signature }))).toBe("rejected");
  }
  expect(sendEmail).not.toHaveBeenCalled();
});

it("fetches Google's acknowledgement without reposting the signed message", async () => {
  const url = "https://script.googleusercontent.com/macros/echo?test=1";
  const request = vi
    .fn()
    .mockResolvedValueOnce(Response.redirect(url, 302))
    .mockResolvedValueOnce(new Response("sent"));
  vi.stubGlobal("fetch", request);
  await accountMailer(config)(message);
  expect(request.mock.calls[1]?.[0].href).toBe(url);
  expect(request.mock.calls[1]?.[1]).toEqual({
    redirect: "error",
    signal: expect.any(AbortSignal),
  });
  request.mockResolvedValueOnce(Response.redirect("https://example.test/", 302));
  await expect(accountMailer(config)(message)).rejects.toThrow("Account email delivery failed.");
  expect(request).toHaveBeenCalledTimes(3);
});

it("fails closed on partial settings, untrusted URLs and missing delivery acknowledgement", async () => {
  for (const url of ["", "https://example.test/exec", `${endpoint}?debug=true`]) {
    expect(() => accountMailer({ ...config, APPS_SCRIPT_URL: url })).toThrow();
  }
  expect(() => accountMailer({ ...config, APPS_SCRIPT_SECRET: "" })).toThrow();
  const send = accountMailer(config);
  for (const response of [
    new Response("rejected"),
    new Response("sent", { status: 500 }),
    new Response("<html>Sign in</html>"),
    Response.redirect("https://example.test", 307),
  ]) {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));
    await expect(send(message)).rejects.toThrow("Account email delivery failed.");
  }
});
