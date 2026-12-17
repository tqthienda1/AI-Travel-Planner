import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { parseEnv } from "node:util";

if (process.env.NODE_ENV === "test") throw new Error("Live ranking is disabled during tests.");
const path = join(homedir(), ".config", "ai-travel-planner", "groq.env");
let config;
try {
  config = parseEnv(readFileSync(path, "utf8"));
} catch {
  throw new Error("Cannot read the private Groq profile. See docs/PA3/PA3.md.");
}
if (!config.GROQ_API_KEY?.trim() || !config.GROQ_MODEL?.trim()) {
  throw new Error("Missing server-side Groq configuration. See docs/PA3/PA3.md.");
}
process.env.GROQ_API_KEY = config.GROQ_API_KEY;
process.env.GROQ_MODEL = config.GROQ_MODEL;
process.env.ATP_LIVE_MODEL = "1";
process.env.HOST = "127.0.0.1";
