// Demo players for load tests: user + credential account + PRACTICE2026 registration, hashed on Bun Workers.
//
//   bun run --cwd packages/db seed:parallel [--players 200] [--workers 4]
//
// Creates demo0001..demoNNNN. Needs the base seed (the event). Not part of seed.ts or any deploy on purpose:
// the players share one password, so a non-local DATABASE_URL also needs DEMO_PLAYER_PASSWORD.
// Idempotent: existing usernames are skipped untouched; each worker writes its range in one transaction.
import { parseArgs } from "node:util";
import { prisma } from "../src/index";

type Job = { from: number; to: number; password: string; eventId: string };

export const usernameOf = (n: number) => `demo${String(n).padStart(4, "0")}`;

/** Split 1..players into at most `workers` contiguous inclusive ranges whose sizes differ by at most one. */
export function partition(players: number, workers: number) {
  const w = Math.min(players, workers);
  return Array.from({ length: w }, (_, i) => ({ from: Math.floor((i * players) / w) + 1, to: Math.floor(((i + 1) * players) / w) }));
}

export function isLocalDatabase(url: string) {
  const u = new URL(url);
  // ?host= (unix socket, how Cloud SQL is mounted) overrides the hostname.
  return ["localhost", "127.0.0.1", "[::1]"].includes(u.searchParams.get("host") ?? u.hostname);
}

/** Creates the missing players of one range; returns how many. Queries run one at a time, so one DB connection per worker. */
export async function seedRange({ from, to, password, eventId }: Job) {
  const usernames = Array.from({ length: to - from + 1 }, (_, i) => usernameOf(from + i));
  const existing = await prisma.user.findMany({ where: { username: { in: usernames } }, select: { username: true } });
  const taken = new Set(existing.map((u) => u.username));
  const players = usernames
    .filter((username) => !taken.has(username))
    // hashSync, not hash: the async version runs on Bun's own thread pool, so the workers would add nothing.
    .map((username) => ({ id: crypto.randomUUID(), username, hash: Bun.password.hashSync(password) }));

  await prisma.$transaction([
    prisma.user.createMany({
      data: players.map(({ id, username }) => ({
        id, username, displayUsername: username, name: username, firstName: username, lastName: "demo",
        email: `${username}@coe-ctf.local`, emailVerified: true,
      })),
    }),
    prisma.account.createMany({ data: players.map(({ id, hash }) => ({ providerId: "credential", accountId: id, userId: id, password: hash })) }),
    prisma.eventRole.createMany({ data: players.map(({ id }) => ({ eventId, userId: id, createdById: id, updatedById: id })) }),
  ]);
  return players.length;
}

function runWorker(job: Job) {
  return new Promise<number>((resolve, reject) => {
    const worker = new Worker(import.meta.url);
    worker.onmessage = (e: MessageEvent<number>) => resolve(e.data);
    worker.onerror = (e) => reject(new Error(`worker ${job.from}-${job.to}: ${e.message}`));
    // After a result this is a no-op; without one the worker died silently.
    worker.addEventListener("close", () => reject(new Error(`worker ${job.from}-${job.to} exited without a result`)));
    worker.postMessage(job);
  });
}

function intArg(name: string, value: string, max: number) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > max) throw new Error(`--${name} must be an integer from 1 to ${max}, got "${value}"`);
  return n;
}

async function main() {
  const { values } = parseArgs({ options: { players: { type: "string", default: "200" }, workers: { type: "string", default: "4" } } });
  const count = intArg("players", values.players, 5000);
  const workers = intArg("workers", values.workers, 8); // one DB connection each; db-f1-micro allows about 25 in total
  const password = process.env.DEMO_PLAYER_PASSWORD || (isLocalDatabase(process.env.DATABASE_URL!) ? "player12345" : "");
  if (!password) throw new Error("DATABASE_URL is not localhost: set DEMO_PLAYER_PASSWORD to create demo players there");

  const event = await prisma.event.findUnique({ where: { code: "PRACTICE2026" }, select: { id: true } });
  await prisma.$disconnect();
  if (!event) throw new Error("event PRACTICE2026 not found: run the base seed first");

  const started = performance.now();
  const jobs = partition(count, workers).map((range) => ({ ...range, password, eventId: event.id }));
  const created = (await Promise.all(jobs.map(runWorker))).reduce((a, b) => a + b, 0);
  const seconds = ((performance.now() - started) / 1000).toFixed(2);
  console.log(`created ${created}, already present ${count - created}, workers ${jobs.length}, ${seconds}s (${usernameOf(1)}..${usernameOf(count)})`);
}

if (!Bun.isMainThread) {
  self.onmessage = async (e: MessageEvent<Job>) => {
    const created = await seedRange(e.data);
    await prisma.$disconnect();
    postMessage(created);
    process.exit(0);
  };
} else if (import.meta.main) {
  // exit() on failure also stops the other workers; their open transactions roll back.
  await main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
