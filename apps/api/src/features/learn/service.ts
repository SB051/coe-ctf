import { active, isUniqueViolation, prisma, type Prisma } from "@coe-ctf/db";
import { ApiError, forbidden, notFound } from "../../lib/errors";
import { storage } from "../../plugins/storage";
import { sanitizeHtml } from "../../lib/sanitize-html";
import { bangkokDay, isCorrectAnswer, levelFor, streakFrom } from "./rules";

/**
 * Learner side of courses. A "page" is the 1-based position of a content in the course's ACTIVE
 * contents ordered by `position` (so gaps left by admin edits never break the player).
 *
 * Rules (see docs/specs/learn-and-courses.md):
 * - EXP is the course_contents.exp of each successful course_transaction. The partial unique index
 *   course_tx_success_uq (content_id, user_id WHERE result='success') makes every award happen once.
 * - Total EXP is a ledger: content or courses deleted later still count.
 * - Sections can be skipped; a question must be solved before any page after it opens.
 * - Every read here is side-effect free; progress moves only through POST routes.
 */

// Same stable URL admin-courses embeds (served by GET /api/course-media/:id).
const mediaUrl = (m: { id: string } | null) => (m ? `/api/course-media/${m.id}` : null);

async function activeCourse(courseId: string) {
  const course = await prisma.course.findFirst({
    where: { id: courseId, ...active },
    include: { type: { select: { id: true, name: true } }, coverMedia: { select: { id: true } } },
  });
  if (!course) throw notFound("คอร์ส");
  return course;
}

const contentsOf = (courseId: string) =>
  prisma.courseContent.findMany({
    where: { courseId, ...active },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: { id: true, type: true, header: true, headerDescription: true, exp: true },
  });

async function completedIds(userId: string, contentIds: string[]) {
  const rows = await prisma.courseTransaction.findMany({
    where: { userId, contentId: { in: contentIds }, result: "success", ...active },
    select: { contentId: true },
  });
  return new Set(rows.map((r) => r.contentId));
}

type Outline = Awaited<ReturnType<typeof contentsOf>>;

/** Outline with completion + lock state. `openUntil` = last page the learner may open. */
function buildOutline(contents: Outline, done: Set<string>) {
  const firstOpenQuestion = contents.findIndex((c) => c.type === "question" && !done.has(c.id));
  const openUntil = firstOpenQuestion === -1 ? contents.length : firstOpenQuestion + 1;
  const items = contents.map((c, i) => ({
    page: i + 1,
    id: c.id,
    type: c.type,
    header: c.header,
    headerDescription: c.headerDescription,
    exp: c.exp,
    completed: done.has(c.id),
    locked: i + 1 > openUntil,
  }));
  const total = contents.reduce((s, c) => s + c.exp, 0);
  const earned = contents.reduce((s, c) => s + (done.has(c.id) ? c.exp : 0), 0);
  return { items, openUntil, progress: { earned, total, completed: done.size, count: contents.length } };
}

const enrollmentOf = (userId: string, courseId: string) =>
  prisma.enrollment.findFirst({ where: { userId, courseId, ...active } });

async function requireEnrollment(userId: string, courseId: string) {
  const e = await enrollmentOf(userId, courseId);
  if (!e) throw forbidden("ลงทะเบียนคอร์สนี้ก่อนจึงจะเรียนได้");
  return e;
}

/** Resume page: the saved page, clamped into [1, openUntil] (B10: never point past the end or a lock). */
const resumePage = (saved: number, openUntil: number) => Math.max(1, Math.min(saved, openUntil));

// ---- Catalog ----

export type CatalogQuery = { name?: string; enrollment?: "all" | "enrolled" | "not_enrolled"; type?: string };

export async function listCourses(userId: string, q: CatalogQuery) {
  const enrolledRows = await prisma.enrollment.findMany({ where: { userId, ...active }, select: { courseId: true, position: true } });
  const enrolledIds = enrolledRows.map((e) => e.courseId);
  const where: Prisma.CourseWhereInput = { ...active };
  if (q.name?.trim()) {
    const s = q.name.trim();
    where.OR = [{ name: { contains: s, mode: "insensitive" } }, { description: { contains: s, mode: "insensitive" } }];
  }
  if (q.type) where.typeId = q.type;
  if (q.enrollment === "enrolled") where.id = { in: enrolledIds };
  if (q.enrollment === "not_enrolled") where.id = { notIn: enrolledIds };

  const courses = await prisma.course.findMany({
    where,
    orderBy: { name: "asc" },
    include: { type: { select: { id: true, name: true } }, coverMedia: { select: { id: true } } },
  });
  const ids = courses.map((c) => c.id);
  const contents = await prisma.courseContent.findMany({ where: { courseId: { in: ids }, ...active }, select: { id: true, courseId: true, exp: true } });
  const done = await completedIds(userId, contents.map((c) => c.id));

  return Promise.all(
    courses.map(async (c) => {
      const mine = contents.filter((x) => x.courseId === c.id);
      return {
        id: c.id,
        name: c.name,
        description: c.description,
        level: c.level,
        type: c.type,
        coverUrl: mediaUrl(c.coverMedia),
        enrolled: enrolledIds.includes(c.id),
        pages: mine.length,
        totalExp: mine.reduce((s, x) => s + x.exp, 0),
        earnedExp: mine.reduce((s, x) => s + (done.has(x.id) ? x.exp : 0), 0),
      };
    }),
  );
}

/**
 * Public teaser (landing page, no login): same visibility as the catalogue (active courses), the 6
 * most enrolled then newest. Public-safe fields only; coverUrl is null because /api/course-media
 * requires a signed-in user.
 */
export async function publicCourses() {
  const courses = await prisma.course.findMany({
    where: { ...active },
    orderBy: [{ enrollments: { _count: "desc" } }, { createdAt: "desc" }],
    take: 6,
    select: { id: true, name: true, description: true, level: true, type: { select: { name: true } } },
  });
  const sums = await prisma.courseContent.groupBy({
    by: ["courseId"],
    where: { courseId: { in: courses.map((c) => c.id) }, ...active },
    _count: { _all: true },
    _sum: { exp: true },
  });
  const byId = new Map(sums.map((s) => [s.courseId, s]));
  return courses.map((c) => ({
    id: c.id,
    name: c.name,
    description: c.description.length > 200 ? `${c.description.slice(0, 199)}…` : c.description,
    level: c.level,
    typeName: c.type.name,
    pages: byId.get(c.id)?._count._all ?? 0,
    totalExp: byId.get(c.id)?._sum.exp ?? 0,
    coverUrl: null,
  }));
}

export const listCourseTypes = () =>
  prisma.courseType.findMany({ where: { ...active, courses: { some: active } }, orderBy: { name: "asc" }, select: { id: true, name: true } });

// ---- Detail ----

export async function courseDetail(userId: string, courseId: string) {
  const course = await activeCourse(courseId);
  const contents = await contentsOf(courseId);
  const enrollment = await enrollmentOf(userId, courseId);
  const outline = buildOutline(contents, enrollment ? await completedIds(userId, contents.map((c) => c.id)) : new Set());
  return {
    id: course.id,
    name: course.name,
    description: course.description,
    level: course.level,
    type: course.type,
    coverUrl: mediaUrl(course.coverMedia),
    outline: outline.items,
    progress: outline.progress,
    enrolled: Boolean(enrollment),
    resumePage: enrollment && contents.length ? resumePage(enrollment.position, outline.openUntil) : null,
  };
}

// ---- Enroll ----

export async function enroll(userId: string, courseId: string) {
  await activeCourse(courseId);
  try {
    await prisma.enrollment.create({ data: { userId, courseId } });
  } catch (e) {
    if (!isUniqueViolation(e)) throw e;
    // Already enrolled (or a soft-deleted enrolment): reactivate, keep the saved page.
    await prisma.enrollment.update({ where: { userId_courseId: { userId, courseId } }, data: { status: "active" } });
  }
  return { enrolled: true };
}

// ---- Player ----

async function loadPage(userId: string, courseId: string, page: number) {
  const course = await activeCourse(courseId);
  const enrollment = await requireEnrollment(userId, courseId);
  const contents = await contentsOf(courseId);
  const done = await completedIds(userId, contents.map((c) => c.id));
  const outline = buildOutline(contents, done);
  const item = outline.items[page - 1];
  if (!item) throw notFound("หน้านี้ในคอร์ส");
  if (item.locked) throw new ApiError(403, "QUESTION_REQUIRED", "ตอบคำถามก่อนหน้าให้ถูกก่อนจึงจะเปิดหน้านี้ได้");
  return { course, enrollment, outline, item };
}

export async function viewPage(userId: string, courseId: string, page: number) {
  const { course, outline, item } = await loadPage(userId, courseId, page);
  const content = await prisma.courseContent.findUniqueOrThrow({
    where: { id: item.id },
    include: {
      headerMedia: { select: { id: true } },
      questionChallenge: {
        select: {
          description: true, challengeUrl: true, hint: true,
          resources: { where: active, select: { id: true, fileKey: true, fileName: true, size: true }, orderBy: { fileName: "asc" } },
        },
      },
    },
  });
  const q = content.type === "question" ? content.questionChallenge : null;
  const count = outline.items.length;
  return {
    course: { id: course.id, name: course.name },
    page,
    count,
    content: {
      type: item.type,
      header: item.header,
      headerDescription: item.headerDescription,
      exp: item.exp,
      completed: item.completed,
      headerImageUrl: mediaUrl(content.headerMedia),
      html: content.type !== "question" ? sanitizeHtml(content.content) : "",
      question: q && {
        description: q.description,
        challengeUrl: /^https?:\/\//i.test(q.challengeUrl) ? q.challengeUrl : "",
        hasHint: q.hint.trim() !== "",
        files: await Promise.all(
          q.resources.map(async (r) => ({ id: r.id, name: r.fileName, size: r.size, url: await storage.signedUrl(r.fileKey, { downloadName: r.fileName }) })),
        ),
      },
    },
    outline: outline.items.map(({ id: _id, ...rest }) => rest),
    progress: outline.progress,
    prev: page > 1 ? page - 1 : null,
    next: page < count ? page + 1 : null,
  };
}

/** Save the resume point. Only valid, unlocked pages are stored (B10). */
export async function savePosition(userId: string, courseId: string, page: number) {
  const { enrollment } = await loadPage(userId, courseId, page);
  await prisma.enrollment.update({ where: { id: enrollment.id }, data: { position: page, lastAccessedAt: new Date() } });
  return { page };
}

async function award(data: Prisma.CourseTransactionUncheckedCreateInput) {
  try {
    await prisma.courseTransaction.create({ data });
    return true;
  } catch (e) {
    if (isUniqueViolation(e, "course_tx_success_uq")) return false; // already completed: never double EXP
    throw e;
  }
}

/** "Next"/"finish" on a section page. Idempotent. Question pages complete only by answering. */
export async function completeSection(userId: string, courseId: string, page: number) {
  const { item, outline } = await loadPage(userId, courseId, page);
  if (item.type === "question") throw new ApiError(409, "ANSWER_REQUIRED", "หน้านี้เป็นคำถาม ส่งคำตอบที่ถูกต้องเพื่อทำให้เสร็จ");
  const awarded = !item.completed && (await award({ type: "section", courseId, contentId: item.id, userId, result: "success" }));
  return { completed: true, awardedExp: awarded ? item.exp : 0, next: page < outline.items.length ? page + 1 : null };
}

export async function submitAnswer(userId: string, courseId: string, page: number, answer: string) {
  const { item, outline } = await loadPage(userId, courseId, page);
  if (item.type !== "question") throw new ApiError(409, "NOT_A_QUESTION", "หน้านี้ไม่มีคำถามให้ตอบ");
  const next = page < outline.items.length ? page + 1 : null;
  if (item.completed) return { correct: true, alreadySolved: true, awardedExp: 0, next };
  const content = await prisma.courseContent.findUniqueOrThrow({ where: { id: item.id }, select: { questionChallengeId: true, questionChallenge: { select: { answer: true } } } });
  if (!content.questionChallenge) throw new ApiError(409, "QUESTION_MISSING", "คำถามนี้ยังไม่ได้ผูกโจทย์ แจ้งผู้ดูแลคอร์ส");
  const correct = isCorrectAnswer(answer, content.questionChallenge.answer);
  const base = { type: "question" as const, courseId, contentId: item.id, questionChallengeId: content.questionChallengeId, userId, answer: answer.slice(0, 512) };
  if (!correct) {
    await prisma.courseTransaction.create({ data: { ...base, result: "failed" } });
    return { correct: false, alreadySolved: false, awardedExp: 0, next };
  }
  const awarded = await award({ ...base, result: "success" });
  return { correct: true, alreadySolved: !awarded, awardedExp: awarded ? item.exp : 0, next };
}

/** Hint for a question page of a course the learner is enrolled in (B5: never any challenge by id). */
export async function questionHint(userId: string, courseId: string, page: number) {
  const { item } = await loadPage(userId, courseId, page);
  if (item.type !== "question") throw notFound("คำใบ้");
  const content = await prisma.courseContent.findUniqueOrThrow({ where: { id: item.id }, select: { questionChallenge: { select: { hint: true } } } });
  const hint = content.questionChallenge?.hint.trim();
  if (!hint) throw notFound("คำใบ้");
  return { hint };
}

// ---- EXP / level / streak ----

export async function totalExp(userId: string): Promise<number> {
  // Ledger: deleted content and courses still count (decision recorded in the slice report).
  const [row] = await prisma.$queryRaw<{ exp: bigint | null }[]>`
    SELECT SUM(c.exp) AS exp FROM course_transactions t JOIN course_contents c ON c.id = t.content_id
    WHERE t.user_id = ${userId}::uuid AND t.result = 'success' AND t.status = 'active'`;
  return Number(row?.exp ?? 0);
}

export async function streak(userId: string, now = new Date()): Promise<number> {
  const rows = await prisma.$queryRaw<{ day: string }[]>`
    SELECT DISTINCT to_char(t.created_at AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD') AS day
    FROM course_transactions t
    WHERE t.user_id = ${userId}::uuid AND t.result = 'success' AND t.status = 'active'
      AND t.created_at > ${new Date(now.getTime() - 400 * 86_400_000)}
    ORDER BY day DESC`;
  return streakFrom(rows.map((r) => r.day), bangkokDay(now));
}

export async function myStats(userId: string) {
  const [exp, config, days] = await Promise.all([
    totalExp(userId),
    prisma.levelConfig.findUnique({ where: { key: "level_config" } }),
    streak(userId),
  ]);
  return { ...levelFor(exp, config?.levelExpTable ?? null), streak: days };
}
