// Server-only env for apps/web. next.config.ts already fails the boot if these are missing.
export const env = {
  API_INTERNAL_URL: process.env.API_INTERNAL_URL ?? "http://localhost:3001",
  GOOGLE_ENABLED: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
};
