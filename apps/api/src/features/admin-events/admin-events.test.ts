import { beforeAll, describe, expect, test } from "bun:test";
import { prisma } from "@coe-ctf/db";
import { app } from "../../app";
import { bangkokDayStart, eventDateErrors } from "./service";

// Integration: needs the slice DB migrated + seeded. Unique names per run, no truncation.
const url = (p: string) => `http://localhost/api${p}`;
const cookieOf = (res: Response) => res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
const call = (method: string, path: string, cookie = "", body?: unknown) =>
  app.handle(
    new Request(url(path), {
      method,
      headers: { "content-type": "application/json", origin: process.env.APP_URL!, cookie },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );
const tag = `ae${Date.now()}`;
const H = 3600_000;
const base = Date.UTC(2027, 0, 10, 2, 0); // 09:00 Bangkok

async function signUp(name: string) {
  const res = await call("POST", "/auth/sign-up/email", "", {
    email: `${name}@test.local`, password: "password123", name, username: name, firstName: "ทดสอบ", lastName: "ระบบ",
  });
  expect(res.status).toBe(200);
  const { user } = await res.json();
  return { cookie: cookieOf(res), id: user.id as string };
}

const eventBody = (over: Record<string, unknown> = {}) => ({
  code: `${tag}-${Math.random().toString(36).slice(2, 8)}`,
  name: "ทดสอบการแข่งขัน",
  description: "",
  type: "solo",
  flagPrefix: "CoE",
  publishStartedAt: new Date(base - 24 * H).toISOString(),
  publishEndedAt: new Date(base + 7 * 24 * H).toISOString(),
  registerStartedAt: new Date(base - 2 * H).toISOString(),
  registerEndedAt: new Date(base + 1 * H).toISOString(),
  startedAt: new Date(base).toISOString(),
  endedAt: new Date(base + 6 * H).toISOString(),
  ...over,
});
const scores = { firstBloodScore: 50, successScore: 100, hintScore: -20, failScore: -5 };

let admin = "";
let p1: { cookie: string; id: string };
let p2: { cookie: string; id: string };
let challengeA = "";
let challengeB = "";

beforeAll(async () => {
  const res = await call("POST", "/auth/sign-in/username", "", { username: "admin", password: process.env.SEED_ADMIN_PASSWORD });
  admin = cookieOf(res);
  p1 = await signUp(`${tag}p1`);
  p2 = await signUp(`${tag}p2`);
  const mk = (name: string) => prisma.challenge.create({ data: { name, answer: "h3llo" } });
  challengeA = (await mk(`${tag} A`)).id;
  challengeB = (await mk(`${tag} B`)).id;
});

async function newEvent(over: Record<string, unknown> = {}) {
  const res = await call("POST", "/admin/events", admin, eventBody(over));
  expect(res.status).toBe(200);
  return (await res.json()) as { id: string; code: string };
}

describe("date rules (pure)", () => {
  const d = (h: number) => new Date(base + h * H);
  const ok = { publishStartedAt: d(-24), publishEndedAt: d(48), registerStartedAt: d(-2), registerEndedAt: d(1), startedAt: d(0), endedAt: d(6) };
  test("valid windows have no errors; register may overlap the competition", () => expect(eventDateErrors(ok)).toEqual({}));
  test("register end before register start", () => expect(eventDateErrors({ ...ok, registerEndedAt: d(-3) })).toHaveProperty("registerEndedAt"));
  test("register start == register end is allowed (inclusive)", () => expect(eventDateErrors({ ...ok, registerEndedAt: d(-2) })).toEqual({}));
  test("T-44 start == end is rejected", () => expect(eventDateErrors({ ...ok, endedAt: d(0) })).toHaveProperty("endedAt"));
  test("publish must cover the competition", () => {
    expect(eventDateErrors({ ...ok, publishStartedAt: d(1) })).toHaveProperty("publishStartedAt");
    expect(eventDateErrors({ ...ok, publishEndedAt: d(5) })).toHaveProperty("publishEndedAt");
    expect(eventDateErrors({ ...ok, publishEndedAt: d(-30) }).publishEndedAt).toContain("หลังเวลาเริ่มเผยแพร่");
  });
});

describe("events", () => {
  test("signed out is 401, non-admin create is 403 and sees no events", async () => {
    expect((await call("GET", "/admin/events")).status).toBe(401);
    expect((await call("POST", "/admin/events", p1.cookie, eventBody())).status).toBe(403);
    const list = await (await call("GET", "/admin/events", p1.cookie)).json();
    expect(list.total).toBe(0);
  });

  test("T-42 create keeps the dates the admin entered", async () => {
    const body = eventBody();
    const e = await newEvent(body);
    const saved = await prisma.event.findUniqueOrThrow({ where: { id: e.id } });
    for (const k of ["publishStartedAt", "publishEndedAt", "registerStartedAt", "registerEndedAt", "startedAt", "endedAt"] as const)
      expect(saved[k].toISOString()).toBe(body[k] as string);
  });

  test("T-44 bad date order is a Thai field error, not a 500", async () => {
    const res = await call("POST", "/admin/events", admin, eventBody({ endedAt: new Date(base).toISOString() }));
    expect(res.status).toBe(422);
    const { error } = await res.json();
    expect(error.details.fields.endedAt).toBe("เวลาจบการแข่งขันต้องหลังเวลาเริ่มแข่งขัน");
  });

  test("duplicate code is a field error", async () => {
    const e = await newEvent();
    const res = await call("POST", "/admin/events", admin, eventBody({ code: e.code }));
    expect(res.status).toBe(422);
    expect((await res.json()).error.details.fields.code).toContain("รหัสเข้าร่วม");
  });

  test("update validates too and can deactivate", async () => {
    const e = await newEvent();
    expect((await call("PUT", `/admin/events/${e.id}`, admin, eventBody({ code: e.code, registerEndedAt: new Date(base - 5 * H).toISOString() }))).status).toBe(422);
    expect((await call("PUT", `/admin/events/${e.id}`, p1.cookie, eventBody({ code: e.code }))).status).toBe(403);
    const res = await call("PUT", `/admin/events/${e.id}`, admin, eventBody({ code: e.code, name: "แก้แล้ว", status: "deleted" }));
    expect(res.status).toBe(200);
    expect((await res.json()).status).toBe("deleted");
  });
});

describe("event challenges", () => {
  let eventId = "";
  let ecId = "";
  beforeAll(async () => {
    eventId = (await newEvent()).id;
  });

  test("T-41 non-admin cannot attach or change scores", async () => {
    expect((await call("POST", `/admin/events/${eventId}/challenges`, p1.cookie, { items: [{ challengeId: challengeA, ...scores }] })).status).toBe(403);
    expect((await call("POST", `/admin/events/${eventId}/challenges`, "", { items: [{ challengeId: challengeA, ...scores }] })).status).toBe(401);
  });

  test("T-45 sign violations come back as field errors from the DB CHECKs", async () => {
    let res = await call("POST", `/admin/events/${eventId}/challenges`, admin, { items: [{ challengeId: challengeA, ...scores, hintScore: 5 }] });
    expect(res.status).toBe(422);
    expect((await res.json()).error.details.fields.hintScore).toContain("ติดลบ");
    res = await call("POST", `/admin/events/${eventId}/challenges`, admin, { items: [{ challengeId: challengeA, ...scores, firstBloodScore: -1 }] });
    expect((await res.json()).error.details.fields.firstBloodScore).toBeDefined();
    expect(await prisma.eventChallenge.count({ where: { eventId } })).toBe(0);
  });

  test("attach several at once, then T-46 no duplicates", async () => {
    const res = await call("POST", `/admin/events/${eventId}/challenges`, admin, { items: [{ challengeId: challengeA, ...scores }, { challengeId: challengeB, ...scores }] });
    expect(res.status).toBe(200);
    const rows = await res.json();
    ecId = rows[0].id;
    const avail: Array<{ id: string }> = await (await call("GET", `/admin/events/${eventId}/available-challenges`, admin)).json();
    expect(avail.map((c) => c.id)).not.toContain(challengeA);
    const dup = await call("POST", `/admin/events/${eventId}/challenges`, admin, { items: [{ challengeId: challengeA, ...scores }] });
    expect(dup.status).toBe(409);
    expect((await dup.json()).error.code).toBe("ALREADY_ATTACHED");
  });

  test("T-28 changing scores does not rewrite past ledger rows", async () => {
    const tx = await prisma.scoreTransaction.create({ data: { type: "answer", status: "success", score: 100, eventId, eventChallengeId: ecId, userId: p1.id, answer: "CoE{h3llo}" } });
    const bad = await call("PUT", `/admin/events/${eventId}/challenges/${ecId}`, admin, { ...scores, failScore: 3 });
    expect((await bad.json()).error.details.fields.failScore).toBeDefined();
    expect((await call("PUT", `/admin/events/${eventId}/challenges/${ecId}`, p1.cookie, { ...scores, successScore: 9999 })).status).toBe(403);
    const res = await call("PUT", `/admin/events/${eventId}/challenges/${ecId}`, admin, { ...scores, successScore: 200 });
    expect((await res.json()).successScore).toBe(200);
    expect((await prisma.scoreTransaction.findUniqueOrThrow({ where: { id: tx.id } })).score).toBe(100);
    const list = await (await call("GET", `/admin/events/${eventId}/challenges`, admin)).json();
    expect(list.find((r: { id: string }) => r.id === ecId)).toMatchObject({ transactionCount: 1, solveCount: 1 });
  });

  test("remove then re-attach reactivates the same row", async () => {
    const ecB = await prisma.eventChallenge.findFirstOrThrow({ where: { eventId, challengeId: challengeB } });
    expect((await call("DELETE", `/admin/events/${eventId}/challenges/${ecB.id}`, admin)).status).toBe(200);
    const list = await (await call("GET", `/admin/events/${eventId}/challenges`, admin)).json();
    expect(list.map((r: { id: string }) => r.id)).not.toContain(ecB.id);
    const res = await call("POST", `/admin/events/${eventId}/challenges`, admin, { items: [{ challengeId: challengeB, ...scores, successScore: 7 }] });
    expect((await res.json())[0]).toMatchObject({ id: ecB.id, successScore: 7, status: "active" });
  });

  test("T-48 ledger delete needs a reason, is admin-only, hard-deletes the row", async () => {
    const tx = await prisma.scoreTransaction.create({ data: { type: "answer", status: "first_blood", score: 150, eventId, eventChallengeId: ecId, userId: p2.id, answer: "CoE{h3llo}" } });
    expect((await call("DELETE", `/admin/events/${eventId}/transactions/${tx.id}`, admin, { reason: "" })).status).toBe(422);
    expect((await call("DELETE", `/admin/events/${eventId}/transactions/${tx.id}`, p1.cookie, { reason: "ลบทิ้ง" })).status).toBe(403);
    const res = await call("DELETE", `/admin/events/${eventId}/transactions/${tx.id}`, admin, { reason: "ตอบผ่านบั๊กของระบบ" });
    expect(res.status).toBe(200);
    expect(await prisma.scoreTransaction.findUnique({ where: { id: tx.id } })).toBeNull();
    const audit = await prisma.scoreTransactionCorrection.findFirstOrThrow({ where: { transactionId: tx.id } });
    expect(audit).toMatchObject({ eventId, reason: "ตอบผ่านบั๊กของระบบ", snapshot: { id: tx.id, score: 150, status: "first_blood" } });
    const list = await (await call("GET", `/admin/events/${eventId}/corrections`, admin)).json();
    expect(list[0]).toMatchObject({ transactionId: tx.id, reason: "ตอบผ่านบั๊กของระบบ" });
    expect((await call("GET", `/admin/events/${eventId}/corrections`, p1.cookie)).status).toBe(403);
  });

  test("T-50 ledger filters by challenge and status, newest first, answers visible to admin", async () => {
    await prisma.scoreTransaction.create({ data: { type: "answer", status: "fail", score: -5, eventId, eventChallengeId: ecId, userId: p2.id, answer: "nope" } });
    const res = await (await call("GET", `/admin/events/${eventId}/transactions?eventChallengeId=${ecId}&status=fail`, admin)).json();
    expect(res.total).toBe(1);
    expect(res.items[0]).toMatchObject({ status: "fail", answer: "nope" });
  });

  describe("event roles", () => {
    test("assign, duplicate, change, contributor read-only, revoke", async () => {
      expect((await call("POST", `/admin/events/${eventId}/roles`, p1.cookie, { userId: p1.id, role: "contributor" })).status).toBe(403);
      const res = await call("POST", `/admin/events/${eventId}/roles`, admin, { userId: p1.id, role: "competitor" });
      expect(res.status).toBe(200);
      const roleId = (await res.json()).id;
      expect((await call("POST", `/admin/events/${eventId}/roles`, admin, { userId: p1.id, role: "contributor" })).status).toBe(409);

      // competitor: no admin-page access
      expect((await call("GET", `/admin/events/${eventId}/challenges`, p1.cookie)).status).toBe(403);

      expect((await call("PUT", `/admin/events/${eventId}/roles/${roleId}`, admin, { role: "contributor" })).status).toBe(200);
      // contributor: reads this event, cannot write, answers hidden, other events stay closed
      expect((await call("GET", `/admin/events/${eventId}/challenges`, p1.cookie)).status).toBe(200);
      expect((await call("GET", `/admin/events/${eventId}/competitors`, p1.cookie)).status).toBe(200);
      const ledger = await (await call("GET", `/admin/events/${eventId}/transactions`, p1.cookie)).json();
      expect(ledger.items.every((i: { answer: string }) => i.answer === "")).toBe(true);
      expect((await call("PUT", `/admin/events/${eventId}/challenges/${ecId}`, p1.cookie, scores)).status).toBe(403);
      const mine = await (await call("GET", "/admin/events", p1.cookie)).json();
      expect(mine.items.map((e: { id: string }) => e.id)).toEqual([eventId]);
      const other = await newEvent();
      expect((await call("GET", `/admin/events/${other.id}`, p1.cookie)).status).toBe(403);

      expect((await call("DELETE", `/admin/events/${eventId}/roles/${roleId}`, admin)).status).toBe(200);
      expect((await call("GET", `/admin/events/${eventId}/challenges`, p1.cookie)).status).toBe(403);
      // revoked row comes back on re-assign (UNIQUE(event,user))
      expect((await call("POST", `/admin/events/${eventId}/roles`, admin, { userId: p1.id, role: "competitor" })).status).toBe(200);
    });

    test("staff gets nothing extra", async () => {
      const staff = await signUp(`${tag}st`);
      await prisma.user.update({ where: { id: staff.id }, data: { roles: ["staff", "user"] } });
      const again = await call("POST", "/auth/sign-in/username", "", { username: `${tag}st`, password: "password123" });
      expect((await call("GET", `/admin/events/${eventId}`, cookieOf(again))).status).toBe(403);
    });
  });
});

describe("teams", () => {
  test("team must belong to a team event; members are one team per event; header stays; delete/recover admin-only", async () => {
    const solo = await newEvent();
    expect((await call("POST", "/admin/teams", admin, { eventId: solo.id, name: "x" })).status).toBe(422);
    const ev = await newEvent({ type: "team" });
    const alpha = await (await call("POST", "/admin/teams", admin, { eventId: ev.id, name: "Alpha" })).json();
    const beta = await (await call("POST", "/admin/teams", admin, { eventId: ev.id, name: "Beta" })).json();
    // a player-created team: creator is the "header"
    await prisma.team.update({ where: { id: alpha.id }, data: { createdById: p1.id } });

    expect((await call("POST", `/admin/teams/${alpha.id}/members`, p1.cookie, { userId: p1.id })).status).toBe(403);
    const added = await (await call("POST", `/admin/teams/${alpha.id}/members`, admin, { userId: p1.id })).json();
    expect(added.members.map((m: { userId: string }) => m.userId)).toEqual([p1.id]);
    expect(await prisma.eventRole.count({ where: { eventId: ev.id, userId: p1.id, status: "active" } })).toBe(1);
    await call("POST", `/admin/teams/${alpha.id}/members`, admin, { userId: p2.id });
    const dup = await call("POST", `/admin/teams/${beta.id}/members`, admin, { userId: p2.id });
    expect(dup.status).toBe(409);
    expect((await dup.json()).error.code).toBe("ALREADY_IN_TEAM");

    expect((await call("DELETE", `/admin/teams/${alpha.id}/members/${p1.id}`, admin)).status).toBe(409);
    expect((await call("DELETE", `/admin/teams/${alpha.id}/members/${p2.id}`, admin)).status).toBe(200);

    expect((await call("PUT", `/admin/teams/${alpha.id}`, admin, { name: "Alpha 2" })).status).toBe(200);
    // T-52 / B-37: recover is admin-only
    expect((await call("DELETE", `/admin/teams/${alpha.id}`, p1.cookie)).status).toBe(403);
    expect((await (await call("DELETE", `/admin/teams/${alpha.id}`, admin)).json()).status).toBe("deleted");
    expect((await call("POST", `/admin/teams/${alpha.id}/recover`, p1.cookie)).status).toBe(403);
    expect((await (await call("POST", `/admin/teams/${alpha.id}/recover`, admin)).json()).status).toBe("active");

    const list = await (await call("GET", `/admin/events/${ev.id}/teams`, admin)).json();
    expect(list.total).toBe(2);
    const comps = await (await call("GET", `/admin/events/${ev.id}/competitors`, admin)).json();
    expect(comps.find((c: { userId: string }) => c.userId === p1.id).team.name).toBe("Alpha 2");
  });
});

describe("event detail counts", () => {
  test("GET /admin/events/:id carries tab counts (active rows only); competitors cannot read it", async () => {
    const ev = await newEvent({ type: "team" });
    await call("POST", `/admin/events/${ev.id}/challenges`, admin, { items: [{ challengeId: challengeA, ...scores }] });
    const team = await (await call("POST", "/admin/teams", admin, { eventId: ev.id, name: "Counted" })).json();
    await call("POST", "/admin/teams", admin, { eventId: ev.id, name: "Gone" }).then(async (r) => call("DELETE", `/admin/teams/${(await r.json()).id}`, admin));
    await call("POST", `/admin/teams/${team.id}/members`, admin, { userId: p1.id });
    await call("POST", `/admin/events/${ev.id}/roles`, admin, { userId: p2.id, role: "contributor" });
    const res = await call("GET", `/admin/events/${ev.id}`, admin);
    expect(res.status).toBe(200);
    expect((await res.json())._count).toEqual({ eventChallenges: 1, teams: 1, roles: 2, competitors: 1 });
    expect((await call("GET", `/admin/events/${ev.id}`, p1.cookie)).status).toBe(403);
    expect((await call("GET", `/admin/events/${ev.id}`)).status).toBe(401);
  });
});

describe("dashboard", () => {
  test("Bangkok day starts at 17:00 UTC the day before", () => {
    expect(bangkokDayStart(new Date("2027-01-10T16:59:00Z")).toISOString()).toBe("2027-01-09T17:00:00.000Z");
    expect(bangkokDayStart(new Date("2027-01-10T17:00:00Z")).toISOString()).toBe("2027-01-10T17:00:00.000Z");
  });

  test("admin-only; counts today's submissions, hourly buckets and recent solves without answers or emails", async () => {
    expect((await call("GET", "/admin/dashboard")).status).toBe(401);
    expect((await call("GET", "/admin/dashboard", p1.cookie)).status).toBe(403);

    const before = await (await call("GET", "/admin/dashboard", admin)).json();
    const ev = await newEvent();
    const [ec] = await (await call("POST", `/admin/events/${ev.id}/challenges`, admin, { items: [{ challengeId: challengeA, ...scores }] })).json();
    const row = { type: "answer" as const, eventId: ev.id, eventChallengeId: ec.id, userId: p2.id };
    await prisma.scoreTransaction.create({ data: { ...row, status: "fail", score: -5, answer: "nope" } });
    await prisma.scoreTransaction.create({ data: { ...row, status: "first_blood", score: 150, answer: "CoE{h3llo}" } });
    await prisma.scoreTransaction.create({ data: { ...row, type: "hint", status: "hint", score: -20 } });

    const res = await call("GET", "/admin/dashboard", admin);
    expect(res.status).toBe(200);
    const d = await res.json();
    expect(d.submissionsToday - before.submissionsToday).toBeGreaterThanOrEqual(2);
    expect(d.correctToday - before.correctToday).toBeGreaterThanOrEqual(1);
    expect(d.newUsersThisWeek).toBeGreaterThanOrEqual(2);
    expect(typeof d.activeLearnersThisWeek).toBe("number");
    expect(d.submissionsPerHour).toHaveLength(24);
    const last = d.submissionsPerHour[23];
    expect(last.total).toBeGreaterThanOrEqual(2);
    expect(last.correct).toBeGreaterThanOrEqual(1);
    const fb = d.recentActivity.find((a: { kind: string; subject: string }) => a.kind === "first_blood" && a.subject === `${tag} A`);
    expect(fb).toMatchObject({ actorName: `${tag}p2` });
    expect(d.recentActivity.length).toBeLessThanOrEqual(10);
    const text = JSON.stringify(d);
    expect(text).not.toContain("CoE{h3llo}");
    expect(text).not.toContain("@test.local");
  });
});
