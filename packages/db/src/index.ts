import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client";

export * from "./generated/prisma/client";
export * from "./soft-delete";

export function createPrisma(url = process.env.DATABASE_URL) {
  if (!url) throw new Error("DATABASE_URL is not set");
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
}

// One client per process; survives Bun --watch reloads.
const g = globalThis as unknown as { __coePrisma?: PrismaClient };
export const prisma: PrismaClient = (g.__coePrisma ??= createPrisma());

/** Postgres unique-violation on a specific constraint/index name (P2002 from the pg adapter). */
export function isUniqueViolation(err: unknown, indexName?: string): boolean {
  const e = err as { code?: string; meta?: Record<string, unknown>; message?: string };
  if (e?.code !== "P2002") return false;
  if (!indexName) return true;
  return JSON.stringify(e.meta ?? {}).includes(indexName) || (e.message ?? "").includes(indexName);
}
