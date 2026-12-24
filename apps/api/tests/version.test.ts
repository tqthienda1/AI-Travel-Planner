import { spawnSync } from "node:child_process";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app.js";
import { webEnvironment } from "../src/web-environment.js";

const apps: ReturnType<typeof buildApp>[] = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()));
  vi.unstubAllEnvs();
});

describe("PA5 version endpoint and release hygiene (KAN-70)", () => {
  it("exposes APP_COMMIT_SHA with no-store caching and preserves GET /health", async () => {
    const sha = "0123456789abcdef0123456789abcdef01234567";
    vi.stubEnv("APP_COMMIT_SHA", sha);
    vi.stubEnv("RENDER_GIT_COMMIT", "fedcba9876543210fedcba9876543210fedcba98");

    const app = buildApp({ logger: false });
    apps.push(app);

    const versionRes = await app.inject({ method: "GET", url: "/version" });
    expect(versionRes.statusCode).toBe(200);
    expect(versionRes.headers["cache-control"]).toContain("no-store");
    expect(versionRes.json()).toEqual({
      service: "ai-travel-planner-api",
      commit: sha,
      shortCommit: sha.slice(0, 7),
    });

    const healthRes = await app.inject({ method: "GET", url: "/health" });
    expect(healthRes.statusCode).toBe(200);
    expect(healthRes.json()).toEqual({
      status: "ok",
      service: "ai-travel-planner-api",
    });
  });

  it("falls back to RENDER_GIT_COMMIT when APP_COMMIT_SHA is unset", async () => {
    const sha = "fedcba9876543210fedcba9876543210fedcba98";
    vi.stubEnv("APP_COMMIT_SHA", "");
    vi.stubEnv("RENDER_GIT_COMMIT", sha);

    const app = buildApp({ logger: false });
    apps.push(app);

    const versionRes = await app.inject({ method: "GET", url: "/version" });
    expect(versionRes.statusCode).toBe(200);
    expect(versionRes.json()).toEqual({
      service: "ai-travel-planner-api",
      commit: sha,
      shortCommit: sha.slice(0, 7),
    });
  });

  it("forwards commit metadata to Next.js while stripping server secrets", () => {
    const env = webEnvironment(
      {
        PATH: "bin",
        APP_COMMIT_SHA: "0123456789abcdef0123456789abcdef01234567",
        RENDER_GIT_COMMIT: "fedcba9876543210fedcba9876543210fedcba98",
        DATABASE_URL: "fixture",
        GROQ_API_KEY: "fixture",
        OBSERVABILITY_TOKEN: "fixture",
        SMTP_PASSWORD: "fixture",
      },
      "http://127.0.0.1:4567",
    );
    expect(env).toEqual({
      PATH: "bin",
      NODE_ENV: "production",
      PLANNER_API_ORIGIN: "http://127.0.0.1:4567",
      APP_COMMIT_SHA: "0123456789abcdef0123456789abcdef01234567",
      RENDER_GIT_COMMIT: "fedcba9876543210fedcba9876543210fedcba98",
    });
  });

  it("keeps ACCESS.md ignored by Git", () => {
    const check = spawnSync("git", ["check-ignore", "ACCESS.md"], {
      encoding: "utf8",
      windowsHide: true,
    });
    expect(check.status).toBe(0);
    expect(check.stdout.trim()).toBe("ACCESS.md");
  });
});
