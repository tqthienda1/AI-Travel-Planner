import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const workspace = fileURLToPath(new URL("../..", import.meta.url));
const config: NextConfig = {
  async rewrites() {
    return [
      {
        source: "/planner/:action",
        destination: "/api/planner/:action",
      },
    ];
  },
  devIndicators: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
  turbopack: { root: workspace },
  outputFileTracingRoot: workspace,
};

export default config;
