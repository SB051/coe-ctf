import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { prisma } from "../src/index";
import { isLocalDatabase, partition, seedRange, usernameOf } from "./seed-parallel";

test("partition covers 1..N once, evenly, without empty ranges", () => {
  for (const [players, workers] of [[1, 4], [7, 3], [200, 4], [5000, 8]] as const) {
    const ranges = partition(players, workers);
    const sizes = ranges.map((r) => r.to - r.from + 1);
    expect(ranges.flatMap((r) => Array.from({ length: r.to - r.from + 1 }, (_, i) => r.from + i))).toEqual(Array.from({ length: players }, (_, i) => i + 1));
    expect(ranges).toHaveLength(Math.min(players, workers));
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
  }
});

test("only a real localhost counts as local", () => {
  expect(isLocalDatabase("postgresql://u:p@localhost:5442/db")).toBe(true);
  expect(isLocalDatabase("postgresql://u:p@10.0.0.3:5432/db")).toBe(false);
  expect(isLocalDatabase("postgresql://u:p@localhost/db?host=/cloudsql/p:r:i")).toBe(false);
});

// Integration test: needs the docker-compose Postgres with migrations + seed applied.
describe("seedRange", () => {
  const range = { from: 900001, to: 900003 }; // above the --players limit, so never a real demo player
  const where = { username: { in: [900001, 900002, 900003].map(usernameOf) } };
  const cleanup = async () => {
    await prisma.eventRole.deleteMany({ where: { user: where } });
    await prisma.user.deleteMany({ where }); // accounts cascade
  };
  beforeAll(cleanup);
  afterAll(async () => {
    await cleanup();
    await prisma.$disconnect();
  });

  test("creates playable accounts once and never overwrites them", async () => {
    const event = await prisma.event.findUniqueOrThrow({ where: { code: "PRACTICE2026" } });
    const load = () => prisma.user.findMany({ where, include: { accounts: true, eventRoles: true }, orderBy: { username: "asc" } });

    expect(await seedRange({ ...range, to: 900002, password: "first-pass", eventId: event.id })).toBe(2);
    const before = await load();
    expect(await seedRange({ ...range, password: "second-pass", eventId: event.id })).toBe(1);
    const after = await load();

    expect(after).toHaveLength(3);
    expect(after.slice(0, 2)).toEqual(before);
    expect(after.every((u) => u.accounts.length === 1 && u.eventRoles[0]?.eventId === event.id)).toBe(true);
    expect(await Bun.password.verify("first-pass", after[0]!.accounts[0]!.password!)).toBe(true);
  });
});
