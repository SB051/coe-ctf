import { defineConfig, env } from "prisma/config";

// Prisma 7 no longer auto-loads .env; the monorepo keeps a single .env at the root.
try {
  process.loadEnvFile(new URL("../../.env", import.meta.url).pathname);
} catch {
  // no .env file: rely on the real environment (CI / prod)
}

export default defineConfig({
  schema: "prisma/schema",
  migrations: { path: "prisma/migrations", seed: "bun prisma/seed.ts" },
  datasource: { url: env("DATABASE_URL") },
});
