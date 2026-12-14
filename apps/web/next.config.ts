import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const workspace = fileURLToPath(new URL("../..", import.meta.url));
const config: NextConfig = {
  async rewrites() {
    return [
      {
        source: "/planner/:action",
        destination: `${process.env.PLANNER_API_ORIGIN || "http://127.0.0.1:3001"}/planner/:action`,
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
