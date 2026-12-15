// Build a new environment rather than forwarding database, mail or provider secrets.
export function webEnvironment(parent: NodeJS.ProcessEnv, apiOrigin: string) {
  const env: NodeJS.ProcessEnv = { NODE_ENV: "production", PLANNER_API_ORIGIN: apiOrigin };
  for (const key of ["PATH", "SystemRoot", "HOME", "TEMP", "TMP", "TRUSTED_EDGE_IP"]) {
    const value = parent[key];
    if (value) env[key] = value;
  }
  return env;
}
