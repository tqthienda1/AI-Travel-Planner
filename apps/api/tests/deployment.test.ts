import { describe, expect, it } from "vitest";
import { webEnvironment } from "../src/web-environment.js";

describe("single-service deployment", () => {
  it("gives Next only its own settings and the loopback API address", () => {
    const env = webEnvironment(
      {
        PATH: "bin",
        TRUSTED_EDGE_IP: "192.0.2.5",
        DATABASE_URL: "fixture",
        SMTP_PASSWORD: "fixture",
        GROQ_API_KEY: "fixture",
        NEXT_PUBLIC_UNEXPECTED: "fixture",
        PLANNER_API_ORIGIN: "https://example.invalid",
      },
      "http://127.0.0.1:4567",
    );
    expect(env).toEqual({
      PATH: "bin",
      TRUSTED_EDGE_IP: "192.0.2.5",
      NODE_ENV: "production",
      PLANNER_API_ORIGIN: "http://127.0.0.1:4567",
    });
  });
});
