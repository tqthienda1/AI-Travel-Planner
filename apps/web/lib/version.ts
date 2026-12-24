import { spawnSync } from "node:child_process";

const SAFE_REF = /^[A-Za-z0-9._-]{4,64}$/;

let cachedCommit: string | undefined;

function readGitCommit(): string {
  if (cachedCommit !== undefined) return cachedCommit;
  try {
    const result = spawnSync("git", ["rev-parse", "HEAD"], {
      encoding: "utf8",
      windowsHide: true,
      timeout: 2000,
    });
    const sha = result.status === 0 ? result.stdout.trim() : "";
    cachedCommit = SAFE_REF.test(sha) ? sha : "dev";
  } catch {
    cachedCommit = "dev";
  }
  return cachedCommit;
}

export function resolveWebVersion(env: NodeJS.ProcessEnv = process.env) {
  const raw = env.APP_COMMIT_SHA?.trim() || env.RENDER_GIT_COMMIT?.trim() || "";
  const commit = SAFE_REF.test(raw) ? raw : readGitCommit();
  return {
    service: "ai-travel-planner-web",
    commit,
    shortCommit: commit === "dev" ? "dev" : commit.slice(0, 7),
  };
}
