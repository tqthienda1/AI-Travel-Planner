import { expect, it, vi } from "vitest";
import { AuthLimits, ExpiringMap, PasswordQueue } from "../src/planner/limits.js";
import { buildApp } from "../src/app.js";

it("uses the direct client address unless one specific proxy forwards it", async () => {
  const proxy = "192.0.2.10";
  const client = "192.0.2.20";
  const app = buildApp({ trustedProxyIp: proxy });
  app.get("/test-ip", async (request) => request.ip);
  const getIp = (remoteAddress: string) =>
    app.inject({
      method: "GET",
      url: "/test-ip",
      remoteAddress,
      headers: { "x-forwarded-for": `192.0.2.99, ${client}` },
    });
  try {
    expect((await getIp(proxy)).body).toBe(client);
    expect((await getIp("192.0.2.42")).body).toBe("192.0.2.42");
  } finally {
    await app.close();
  }
});

it("limits a client and email together while keeping other clients available", () => {
  const limits = new AuthLimits();
  for (let i = 0; i < 8; i++) expect(limits.credentials("client", "user", false)).toBe(true);
  expect(limits.credentials("client", "user", false)).toBe(false);
  expect(limits.credentials("other", "user", false)).toBe(true);
  expect(limits.credentials("client", "second", false)).toBe(true);
  limits.signedIn("client", "user");
  expect(limits.credentials("client", "user", false)).toBe(true);
  for (let i = 0; i < 40; i++) expect(limits.credentials("one", String(i), false)).toBe(true);
  expect(limits.credentials("one", "next", false)).toBe(false);
  for (let i = 0; i < 11000; i++) limits.allowed(String(i), 1);
  expect(limits.credentials("new", "user", false)).toBe(true);
});

it("expires entries without reads, evicts oldest entries and renews replacements", () => {
  vi.useFakeTimers();
  try {
    const cache = new ExpiringMap<number>(2, 100);
    cache.set("a", 1);
    cache.set("b", 2);
    vi.advanceTimersByTime(50);
    cache.set("a", 3);
    cache.set("c", 4);
    expect(cache.get("b")).toBeUndefined();
    expect(cache.get("a")).toBe(3);
    vi.advanceTimersByTime(100);
    cache.prune();
    vi.setSystemTime(0);
    expect(cache.get("a")).toBeUndefined();
  } finally {
    vi.useRealTimers();
  }
});

it("queues a burst in order, rejects overflow and frees slots after failures", async () => {
  const queue = new PasswordQueue();
  const started: number[] = [];
  let release = () => {};
  const barrier = new Promise<void>((resolve) => {
    release = resolve;
  });
  const requests = Array.from({ length: 12 }, (_, i) =>
    queue.run(async () => {
      started.push(i);
      await barrier;
      if (i === 0) throw new Error("failed");
      return i;
    }),
  );
  expect(started).toEqual([0, 1, 2]);
  expect(await queue.run(async () => 99)).toBeUndefined();
  release();
  const results = await Promise.allSettled(requests);
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(11);
  expect(started).toEqual(Array.from({ length: 12 }, (_, i) => i));
  expect(await queue.run(async () => 100)).toBe(100);
});
