import { it, expect } from "vitest";
import { mailSettings, mailFailure } from "../src/planner/mail.js";
it("uses safe mail defaults for blank fields and validates production origins", () => {
  const blanks = {
    APP_ORIGIN: " ",
    SMTP_HOST: "",
    SMTP_FROM: "  ",
    SMTP_PORT: " ",
    SMTP_USER: "",
    SMTP_PASSWORD: "",
  };
  expect(mailSettings(blanks)).toMatchObject({
    origin: "http://localhost:3000",
    host: "127.0.0.1",
    port: 1025,
    from: "planner@example.test",
  });
  expect(
    mailSettings({
      ...blanks,
      NODE_ENV: "production",
      APP_ORIGIN: " https://example.test ",
      SMTP_HOST: " smtp.example.test ",
      SMTP_FROM: "planner@example.test",
    }),
  ).toMatchObject({ origin: "https://example.test", host: "smtp.example.test", port: 587 });
  for (const value of [
    "http://",
    "broken-origin",
    "https://example.test/page",
    "https://user@example.test",
    "http://example.test",
  ]) {
    expect(() => mailSettings({ APP_ORIGIN: value })).toThrow(/^Check server mail settings\.$/);
  }
  expect(() => mailSettings({ ...blanks, NODE_ENV: "production" })).toThrow(
    "Check server mail settings.",
  );
});
it("only exposes known transport codes and numeric SMTP status", () => {
  expect(
    mailFailure({ code: "EAUTH", responseCode: 535, response: "sensitive", message: "private" }),
  ).toEqual({ code: "EAUTH", responseCode: 535 });
  expect(mailFailure({ code: "ETIMEDOUT" })).toEqual({ code: "ETIMEDOUT" });
  expect(mailFailure({ code: "sensitive", responseCode: "private" })).toEqual({ code: "UNKNOWN" });
});
