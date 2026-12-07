import { beforeAll, describe, expect, test } from "bun:test";
import { prisma } from "@coe-ctf/db";
import { app } from "../../app";
import { totalExp } from "./service";

// Integration: needs the migrated + seeded Postgres from .env. Every fixture uses a unique tag.
const tag = `learn${Date.now()}`;
const url = (p: string) => `http://localhost/api${p}`;
const cookieOf = (res: Response) => res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");

async function signUp(name: string) {
  const res = await app.handle(
    new Request(url("/auth/sign-up/email"), {
      method: "POST",
      headers: { "content-type": "application/json", origin: process.env.APP_URL! },
      body: JSON.stringify({ email: `${name}@test.local`, password: "password123", name, username: name, firstName: "ทดสอบ", lastName: "ผู้เรียน" }),
    }),
  );
  expect(res.status).toBe(200);
  const cookie = cookieOf(res);
  const me = await (await app.handle(new Request(url("/me"), { headers: { cookie } }))).json();
  return { cookie, id: me.id as string };
}

type Who = { cookie: string };
const get = (who: Who | null, p: string) => app.handle(new Request(url(p), { headers: { cookie: who?.cookie ?? "" } }));
const post = (who: Who | null, p: string, body?: unknown) =>
  app.handle(
    new Request(url(p), {
      method: "POST",
      headers: { cookie: who?.cookie ?? "", ...(body ? { "content-type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    }),
  );

let learner: Awaited<ReturnType<typeof signUp>>;
let other: Awaited<ReturnType<typeof signUp>>;
let courseId = "";
let lastQuestionCourseId = "";
let inactiveCourseId = "";
let eventChallengeId = "";

beforeAll(async () => {
  learner = await signUp(`${tag}a`);
  other = await signUp(`${tag}b`);
  const admin = await prisma.user.findUniqueOrThrow({ where: { username: "admin" } });
  const audit = { createdById: admin.id, updatedById: admin.id };
  const type = await prisma.courseType.create({ data: { name: `${tag} type`, ...audit } });
  const challenge = await prisma.challenge.create({ data: { name: `${tag} q`, answer: "abc", hint: "ลองดู robots.txt", description: "หาให้เจอ", ...audit } });
  eventChallengeId = (await prisma.challenge.create({ data: { name: `${tag} event`, answer: "x", hint: "ความลับของงานแข่ง", ...audit } })).id;
  const base = { ownerId: admin.id, typeId: type.id, ...audit };
  // pages: 1 section(10), 2 question(50), 3 section(20, last); a deleted content in between must be invisible
  courseId = (
    await prisma.course.create({
      data: {
        ...base, name: `${tag} B sql course`, description: "เรียน SQL injection",
        contents: {
          create: [
            { type: "section", position: 1, exp: 10, header: "บทนำ", content: '<p onclick="x()">สวัสดี</p><script>alert(1)</script>', ...audit },
            { type: "question", position: 2, exp: 50, header: "คำถามแรก", questionChallengeId: challenge.id, ...audit },
            { type: "section", position: 3, exp: 99, header: "ลบแล้ว", status: "deleted", ...audit },
            { type: "section", position: 4, exp: 20, header: "สรุป", ...audit },
          ],
        },
      },
    })
  ).id;
  lastQuestionCourseId = (
    await prisma.course.create({
      data: {
        ...base, name: `${tag} A course`,
        contents: {
          create: [
            { type: "section", position: 1, exp: 5, header: "เริ่ม", ...audit },
            { type: "question", position: 2, exp: 7, header: "ท้ายคอร์ส", questionChallengeId: challenge.id, ...audit },
          ],
        },
      },
    })
  ).id;
  inactiveCourseId = (await prisma.course.create({ data: { ...base, name: `${tag} C course`, status: "deleted" } })).id;
});

describe("permissions", () => {
  test("T7 anonymous gets 401 on every learn route", async () => {
    for (const p of ["/courses", "/courses/me", `/courses/${courseId}`, `/courses/${courseId}/pages/1`, `/courses/${courseId}/pages/2/hint`]) {
      expect((await get(null, p)).status).toBe(401);
    }
    for (const p of [`/courses/${courseId}/enroll`, `/courses/${courseId}/pages/1/complete`, `/courses/${courseId}/pages/1/position`]) {
      expect((await post(null, p)).status).toBe(401);
    }
    expect((await post(null, `/courses/${courseId}/pages/2/answer`, { answer: "abc" })).status).toBe(401);
  });

  test("complete and submit are POST only", async () => {
    expect((await get(learner, `/courses/${courseId}/pages/1/complete`)).status).toBe(404);
    expect((await get(learner, `/courses/${courseId}/pages/2/answer?answer=abc`)).status).toBe(404);
  });

  test("T10/T23 not enrolled: player, complete, submit and hint are 403 and write nothing", async () => {
    expect((await get(other, `/courses/${courseId}/pages/1`)).status).toBe(403);
    expect((await post(other, `/courses/${courseId}/pages/1/complete`)).status).toBe(403);
    expect((await post(other, `/courses/${courseId}/pages/2/answer`, { answer: "abc" })).status).toBe(403);
    expect((await get(other, `/courses/${courseId}/pages/2/hint`)).status).toBe(403);
    expect(await prisma.courseTransaction.count({ where: { userId: other.id } })).toBe(0);
  });
});

describe("catalog and enroll", () => {
  test("T1 active courses sorted by name, inactive hidden", async () => {
    const list = (await (await get(learner, `/courses?name=${tag}`)).json()) as { name: string }[];
    expect(list.map((c) => c.name)).toEqual([`${tag} A course`, `${tag} B sql course`]);
  });

  test("T2 search is case-insensitive and matches the description", async () => {
    const list = (await (await get(learner, `/courses?name=${encodeURIComponent("SQL INJ")}`)).json()) as { id: string }[];
    expect(list.map((c) => c.id)).toContain(courseId);
  });

  test("T6 enrolling in an inactive or missing course is 404 and creates nothing", async () => {
    expect((await post(learner, `/courses/${inactiveCourseId}/enroll`)).status).toBe(404);
    expect((await post(learner, `/courses/00000000-0000-4000-8000-000000000000/enroll`)).status).toBe(404);
    expect((await post(learner, `/courses/not-a-uuid/enroll`)).status).toBe(422);
    expect(await prisma.enrollment.count({ where: { userId: learner.id } })).toBe(0);
    expect((await get(learner, `/courses/${inactiveCourseId}`)).status).toBe(404);
  });

  test("T4/T5 enrol creates one enrolment at page 1; enrolling again is a no-op", async () => {
    expect((await post(learner, `/courses/${courseId}/enroll`)).status).toBe(200);
    expect((await post(learner, `/courses/${courseId}/enroll`)).status).toBe(200);
    const rows = await prisma.enrollment.findMany({ where: { userId: learner.id, courseId } });
    expect(rows.length).toBe(1);
    expect(rows[0]!.position).toBe(1);
    const detail = await (await get(learner, `/courses/${courseId}`)).json();
    expect(detail.enrolled).toBe(true);
    expect(detail.resumePage).toBe(1);
  });

  test("T3 enrollment filter", async () => {
    const enrolled = (await (await get(learner, `/courses?enrollment=enrolled&name=${tag}`)).json()) as { id: string }[];
    const notEnrolled = (await (await get(learner, `/courses?enrollment=not_enrolled&name=${tag}`)).json()) as { id: string }[];
    expect(enrolled.map((c) => c.id)).toEqual([courseId]);
    expect(notEnrolled.map((c) => c.id)).toEqual([lastQuestionCourseId]);
  });
});

describe("public courses", () => {
  test("anonymous sees active courses only, with public-safe fields and per-course totals", async () => {
    // make the B course the most enrolled so it lands in the top 6 regardless of seeded data
    const extra = await prisma.user.findMany({ where: { id: { notIn: [learner.id, other.id] } }, select: { id: true }, take: 50 });
    await prisma.enrollment.createMany({ data: extra.map((u) => ({ userId: u.id, courseId })) });
    const res = await get(null, "/public/courses");
    expect(res.status).toBe(200);
    const list = (await res.json()) as Record<string, unknown>[];
    expect(list.length).toBeLessThanOrEqual(6);
    expect(list.map((c) => c.id)).not.toContain(inactiveCourseId);
    const b = list.find((c) => c.id === courseId);
    expect(b).toEqual({
      id: courseId, name: `${tag} B sql course`, description: "เรียน SQL injection", level: "",
      typeName: `${tag} type`, pages: 3, totalExp: 80, coverUrl: null,
    });
    const text = JSON.stringify(list);
    for (const leak of ["enrolled", "earnedExp", "ownerId", "abc", "robots.txt", "@test.local"]) expect(text).not.toContain(leak);
  });
});

describe("player, progress and EXP", () => {
  test("deleted content is skipped; section HTML is sanitized", async () => {
    const p1 = await (await get(learner, `/courses/${courseId}/pages/1`)).json();
    expect(p1.count).toBe(3);
    expect(p1.content.html).toBe("<p>สวัสดี</p>");
    expect(p1.outline.map((o: { header: string }) => o.header)).toEqual(["บทนำ", "คำถามแรก", "สรุป"]);
  });

  test("T11/T12 completing a section awards EXP once", async () => {
    const before = await totalExp(learner.id);
    const r1 = await (await post(learner, `/courses/${courseId}/pages/1/complete`)).json();
    expect(r1).toEqual({ completed: true, awardedExp: 10, next: 2 });
    const r2 = await (await post(learner, `/courses/${courseId}/pages/1/complete`)).json();
    expect(r2.awardedExp).toBe(0);
    expect(await totalExp(learner.id)).toBe(before + 10);
    expect(await prisma.courseTransaction.count({ where: { userId: learner.id, result: "success" } })).toBe(1);
  });

  test("concurrent completes never double the EXP", async () => {
    await post(learner, `/courses/${lastQuestionCourseId}/enroll`);
    const before = await totalExp(learner.id);
    const results = await Promise.all(Array.from({ length: 8 }, () => post(learner, `/courses/${lastQuestionCourseId}/pages/1/complete`)));
    expect(results.every((r) => r.status === 200)).toBe(true);
    expect(await totalExp(learner.id)).toBe(before + 5);
  });

  test("T14 (gated) a page after an unanswered question is locked; question page can't be completed", async () => {
    const r = await get(learner, `/courses/${courseId}/pages/3`);
    expect(r.status).toBe(403);
    expect((await r.json()).error.code).toBe("QUESTION_REQUIRED");
    expect((await post(learner, `/courses/${courseId}/pages/3/complete`)).status).toBe(403);
    const q = await post(learner, `/courses/${courseId}/pages/2/complete`);
    expect(q.status).toBe(409);
    expect((await q.json()).error.code).toBe("ANSWER_REQUIRED");
  });

  test("T18 invalid or locked pages are never saved as the resume point", async () => {
    expect((await post(learner, `/courses/${courseId}/pages/9/position`)).status).toBe(404);
    expect((await post(learner, `/courses/${courseId}/pages/3/position`)).status).toBe(403);
    expect((await post(learner, `/courses/${courseId}/pages/0/position`)).status).toBe(422);
    expect((await get(learner, `/courses/${courseId}/pages/9`)).status).toBe(404);
    expect((await prisma.enrollment.findFirstOrThrow({ where: { userId: learner.id, courseId } })).position).toBe(1);
  });

  test("T8/T9 resume at the saved page", async () => {
    expect((await post(learner, `/courses/${courseId}/pages/2/position`)).status).toBe(200);
    expect((await (await get(learner, `/courses/${courseId}`)).json()).resumePage).toBe(2);
  });

  test("T24 hint only through an enrolled course question page", async () => {
    expect(await (await get(learner, `/courses/${courseId}/pages/2/hint`)).json()).toEqual({ hint: "ลองดู robots.txt" });
    expect((await get(learner, `/courses/${courseId}/pages/1/hint`)).status).toBe(404);
    // the legacy route shape /api/courses/<challengeId> must not leak event challenge hints
    const leak = await get(learner, `/courses/${eventChallengeId}`);
    expect(leak.status).toBe(404);
    expect(await leak.text()).not.toContain("ความลับของงานแข่ง");
  });

  test("T20/T21 wrong answers store failed rows, no EXP, no lockout", async () => {
    const before = await totalExp(learner.id);
    for (const answer of ["ABC", "flag{abc}", "ab c", "x", "y"]) {
      const r = await (await post(learner, `/courses/${courseId}/pages/2/answer`, { answer })).json();
      expect(r.correct).toBe(false);
    }
    expect(await totalExp(learner.id)).toBe(before);
    const failed = await prisma.courseTransaction.findMany({ where: { userId: learner.id, result: "failed" } });
    expect(failed.length).toBe(5);
  });

  test("T19/T22 correct answer (trimmed) awards once; resubmitting awards nothing", async () => {
    const before = await totalExp(learner.id);
    const r = await (await post(learner, `/courses/${courseId}/pages/2/answer`, { answer: "  abc " })).json();
    expect(r).toMatchObject({ correct: true, alreadySolved: false, awardedExp: 50, next: 3 });
    const again = await (await post(learner, `/courses/${courseId}/pages/2/answer`, { answer: "abc" })).json();
    expect(again).toMatchObject({ correct: true, alreadySolved: true, awardedExp: 0 });
    expect(await totalExp(learner.id)).toBe(before + 50);
    expect((await get(learner, `/courses/${courseId}/pages/3`)).status).toBe(200);
  });

  test("T15/T16 last section completes only via POST and reloading never farms EXP", async () => {
    for (let i = 0; i < 10; i++) expect((await get(learner, `/courses/${courseId}/pages/3`)).status).toBe(200);
    const before = await totalExp(learner.id);
    const r = await (await post(learner, `/courses/${courseId}/pages/3/complete`)).json();
    expect(r).toEqual({ completed: true, awardedExp: 20, next: null });
    for (let i = 0; i < 10; i++) await post(learner, `/courses/${courseId}/pages/3/complete`);
    expect(await totalExp(learner.id)).toBe(before + 20);
    const detail = await (await get(learner, `/courses/${courseId}`)).json();
    expect(detail.progress).toEqual({ earned: 80, total: 80, completed: 3, count: 3 });
  });

  test("T17 a last-page question is never auto-completed by viewing it", async () => {
    const before = await totalExp(learner.id);
    for (let i = 0; i < 3; i++) await get(learner, `/courses/${lastQuestionCourseId}/pages/2`);
    expect(await totalExp(learner.id)).toBe(before);
    const page = await (await get(learner, `/courses/${lastQuestionCourseId}/pages/2`)).json();
    expect(page.content.completed).toBe(false);
    expect(page.content.question.hasHint).toBe(true);
  });

  test("EXP ledger keeps EXP from content deleted later; /courses/me reports level and streak", async () => {
    const exp = await totalExp(learner.id);
    expect(exp).toBe(10 + 5 + 50 + 20);
    await prisma.courseContent.updateMany({ where: { courseId: lastQuestionCourseId, position: 1 }, data: { status: "deleted" } });
    expect(await totalExp(learner.id)).toBe(exp);
    const me = await (await get(learner, "/courses/me")).json();
    expect(me).toMatchObject({ exp: 85, level: 0, current: 85, span: 100, percentage: 85, streak: 1 });
    const fresh = await (await get(other, "/courses/me")).json();
    expect(fresh).toMatchObject({ exp: 0, level: 0, streak: 0 });
  });
});
