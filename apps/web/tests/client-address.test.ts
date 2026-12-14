import { expect, it } from "vitest";
import { clientAddress } from "../lib/client-address";

it("replaces browser-supplied forwarding information and normalizes mapped addresses", () => {
  expect(clientAddress("::ffff:192.0.2.8", "192.0.2.9")).toBe("192.0.2.8");
  expect(clientAddress("192.0.2.7", "192.0.2.9", "192.0.2.8")).toBe("192.0.2.7");
  expect(clientAddress(undefined, "192.0.2.9")).toBeUndefined();
});
it("only accepts a valid last client address from a trusted edge", () => {
  const edge = "192.0.2.8";
  expect(clientAddress(edge, "192.0.2.9, 2001:db8::1", edge)).toBe("2001:db8::1");
  expect(clientAddress(edge, "192.0.2.9, unknown", edge)).toBe(edge);
});
