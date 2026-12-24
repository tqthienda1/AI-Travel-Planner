import { spawnSync } from "node:child_process";

const SAFE_REF = /^[A-Za-z0-9._-]{4,64}$/;

let cachedGitCommit: string | undefined;

function readGitCommit(): string {
  if (cachedGitCommit !== undefined) return cachedGitCommit;
  try {
    const result = spawnSync("git", ["rev-parse", "HEAD"], {
      encoding: "utf8",
      windowsHide: true,
      timeout: 2000,
    });
    const sha = result.status === 0 ? result.stdout.trim() : "";
    cachedGitCommit = SAFE_REF.test(sha) ? sha : "unknown";
  } catch {
    cachedGitCommit = "unknown";
  }
  return cachedGitCommit;
}

export function resolveVersion(env: NodeJS.ProcessEnv = process.env) {
  const raw = env.APP_COMMIT_SHA?.trim() || env.RENDER_GIT_COMMIT?.trim() || "";
  const commit = SAFE_REF.test(raw) ? raw : readGitCommit();
  return {
    service: "ai-travel-planner-api",
    commit,
    shortCommit: commit === "unknown" ? "unknown" : commit.slice(0, 7),
  };
}
