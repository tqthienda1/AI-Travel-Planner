import { beforeAll, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { hashPassword, verifyPassword } from "../src/planner/auth.js";
const input = randomUUID();
let first: string;
beforeAll(async () => {
  first = await hashPassword(input);
});

it("salts each password independently", async () => {
  expect(first).not.toContain(input);
  expect(first).not.toBe(await hashPassword(input));
});

it("accepts the original password", async () => {
  expect(await verifyPassword(input, first)).toBe(true);
});

it("rejects a different password", async () => {
  expect(await verifyPassword(randomUUID(), first)).toBe(false);
});

it("rejects missing credentials", async () => {
  expect(await verifyPassword(input)).toBe(false);
});

it("rejects an unrecognized password format", async () => {
  expect(await verifyPassword(input, first.replace("scrypt-v1", "unknown"))).toBe(false);
});
