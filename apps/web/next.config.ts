import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const workspace = fileURLToPath(new URL("../..", import.meta.url));
const config: NextConfig = {
  async redirects() {
    return [
      { source: "/trips/new", destination: "/chuyen-di", permanent: false },
      { source: "/places/:id", destination: "/dia-diem/:id", permanent: false },
      { source: "/photo-credits", destination: "/nguon-anh", permanent: false },
    ];
  },
  async rewrites() {
    return [
      {
        source: "/version",
        destination: "/api/version",
      },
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
