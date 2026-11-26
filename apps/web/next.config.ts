import type { NextConfig } from "next";

// One .env at the repo root for every package. Next only auto-loads apps/web/.env*, so load the root file here
// (next.config runs inside the dev/start server process, so this reaches server components too).
try {
  process.loadEnvFile(new URL("../../.env", import.meta.url).pathname);
} catch {
  // no root .env: rely on the real environment (CI / prod)
}

const API_INTERNAL_URL = process.env.API_INTERNAL_URL;
if (!API_INTERNAL_URL) throw new Error("Missing env API_INTERNAL_URL (see .env.example)");

const nextConfig: NextConfig = {
  typedRoutes: false,
  agentRules: false,
  // Same-origin API: the browser calls /api/* on the Next origin, Next proxies to Elysia.
  // Better Auth cookies are therefore first-party; no CORS, no cross-site cookies.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_INTERNAL_URL}/api/:path*` }];
  },
};

export default nextConfig;
