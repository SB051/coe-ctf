import { afterAll, describe, expect, test } from "bun:test";
import { isUniqueViolation, prisma } from "./index";

// Integration test: needs the docker-compose Postgres with migrations applied.
describe("first-blood constraint", () => {
  const tag = `t${Date.now()}`;
  afterAll(() => prisma.$disconnect());

  test("only one first_blood per event challenge, even concurrently", async () => {
    const [u1, u2] = await Promise.all(
      [1, 2].map((i) =>
        prisma.user.create({ data: { email: `${tag}-${i}@test.local`, username: `${tag}-${i}` } }),
      ),
    );
    const now = new Date();
    const event = await prisma.event.create({
      data: {
        code: tag, name: tag, flagPrefix: "T",
        startedAt: now, endedAt: now, registerStartedAt: now, registerEndedAt: now,
        publishStartedAt: now, publishEndedAt: now,
      },
    });
    const challenge = await prisma.challenge.create({ data: { name: tag, answer: "x" } });
    const ec = await prisma.eventChallenge.create({
      data: { eventId: event.id, challengeId: challenge.id, firstBloodScore: 10, successScore: 5 },
    });

    const results = await Promise.allSettled(
      [u1!, u2!].map((u) =>
        prisma.scoreTransaction.create({
          data: { type: "answer", status: "first_blood", score: 10, eventId: event.id, eventChallengeId: ec.id, userId: u.id },
        }),
      ),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect(isUniqueViolation(rejected.reason, "score_tx_first_blood_uq")).toBe(true);
  });

  test("CHECK rejects positive hint_score", async () => {
    const run = async () =>
      prisma.$executeRawUnsafe(
        `UPDATE event_challenges SET hint_score = 5 WHERE id = (SELECT id FROM event_challenges LIMIT 1)`,
      );
    await expect(run()).rejects.toThrow(/hint_score_check/);
  });
});
