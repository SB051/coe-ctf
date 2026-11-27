import { active, isUniqueViolation, prisma, type Prisma } from "@coe-ctf/db";
import { Elysia, t } from "elysia";
import { ApiError, conflict, notFound } from "../../lib/errors";
import { authPlugin } from "../../plugins/auth";
import { storage } from "../../plugins/storage";
import { sanitizeHtml } from "../../lib/sanitize-html";
import {
  assertChallengeLinkable, deleteContent, linkableChallenge, lockCourse, mediaUrl, normalizePositions, readImage,
  reorderContents, storeImage, thresholdsFromTable, validateThresholds,
} from "./service";

const text = (max: number) => t.String({ minLength: 1, maxLength: max, pattern: "\\S" });
const uuid = t.String({ format: "uuid" });
const status = t.Union([t.Literal("active"), t.Literal("deleted")]);

const courseFields = {
  name: text(255),
  description: text(5000),
  level: text(100),
  ownerId: uuid,
  typeId: uuid,
  cover: t.Optional(t.File()),
};
const contentFields = {
  header: text(255),
  headerDescription: t.Optional(t.String({ maxLength: 1000 })),
  exp: t.Numeric({ minimum: 1, maximum: 100000, multipleOf: 1 }),
  content: t.Optional(t.String({ maxLength: 500_000 })),
  challengeId: t.Optional(uuid),
  image: t.Optional(t.File()),
};

const ipOf = (request: Request, server: { requestIP(r: Request): { address: string } | null } | null) =>
  request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || server?.requestIP(request)?.address || "0.0.0.0";

async function assertCourseRefs(ownerId: string, typeId: string, currentTypeId?: string) {
  const owner = await prisma.user.findFirst({ where: { id: ownerId, roles: { has: "admin" } }, select: { id: true } });
  if (!owner) throw new ApiError(422, "OWNER_INVALID", "เจ้าของคอร์สต้องเป็นผู้ดูแลระบบ");
  // A deactivated type may stay on a course that already has it, but cannot be newly chosen.
  const type = await prisma.courseType.findFirst({ where: { id: typeId, ...(typeId === currentTypeId ? {} : active) } });
  if (!type) throw new ApiError(422, "TYPE_INVALID", "เลือกประเภทคอร์สที่ยังใช้งานอยู่");
}

async function assertTypeNameFree(name: string, exceptId?: string) {
  const dup = await prisma.courseType.findFirst({
    where: { name: { equals: name.trim(), mode: "insensitive" }, ...(exceptId ? { id: { not: exceptId } } : {}) },
  });
  if (dup) throw conflict("TYPE_NAME_TAKEN", `มีประเภทคอร์สชื่อ "${dup.name}" อยู่แล้ว ใช้ชื่ออื่น`);
}

// course_types_name_lower_uq closes the race between assertTypeNameFree and the write.
const typeNameRace = (e: unknown): never => {
  if (isUniqueViolation(e, "course_types_name_lower_uq")) throw conflict("TYPE_NAME_TAKEN", "มีประเภทคอร์สชื่อนี้อยู่แล้ว ใช้ชื่ออื่น");
  throw e;
};

const contentSelect = {
  id: true, type: true, position: true, exp: true, header: true, headerDescription: true, content: true,
  headerMediaId: true, questionChallenge: { select: { id: true, name: true } },
} satisfies Prisma.CourseContentSelect;

/** Admin courses: courses, course types, content editor, level table. Every route is admin-only. */
export const adminCoursesRoutes = new Elysia({ name: "feature:admin-courses" })
  .use(authPlugin)
  // Images for course covers, section headers and inline content. Learners need these too, so any
  // signed-in user may read them, but only files stored under the courses/ area.
  .get(
    "/course-media/:mediaId",
    async ({ params, redirect }) => {
      const m = await prisma.media.findFirst({ where: { id: params.mediaId, ...active, fileKey: { startsWith: "courses/" } } });
      if (!m) throw notFound("รูปภาพ");
      return redirect(await storage.signedUrl(m.fileKey), 302);
    },
    { auth: true, params: t.Object({ mediaId: uuid }) },
  )
  .group("/admin/courses", (g) =>
    g
      // ----- courses -----
      .get(
        "/",
        async ({ query }) => {
          const q = query.q?.trim();
          const rows = await prisma.course.findMany({
            where: {
              ...(query.status === "all" ? {} : { status: query.status ?? "active" }),
              ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { description: { contains: q, mode: "insensitive" } }] } : {}),
            },
            orderBy: { name: "asc" },
            include: {
              type: { select: { name: true } },
              owner: { select: { name: true } },
              _count: { select: { contents: { where: active } } },
            },
          });
          return rows.map((c) => ({
            id: c.id, name: c.name, description: c.description, level: c.level, status: c.status,
            typeName: c.type.name, ownerName: c.owner.name, contentCount: c._count.contents,
            coverUrl: mediaUrl(c.coverMediaId), updatedAt: c.updatedAt,
          }));
        },
        { role: ["admin"], query: t.Object({ q: t.Optional(t.String()), status: t.Optional(t.Union([status, t.Literal("all")])) }) },
      )
      .get(
        "/options",
        async () => {
          const [types, owners, challenges] = await Promise.all([
            prisma.courseType.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, status: true } }),
            prisma.user.findMany({ where: { roles: { has: "admin" }, status: "active" }, orderBy: { name: "asc" }, select: { id: true, name: true, username: true } }),
            prisma.challenge.findMany({
              where: linkableChallenge(),
              orderBy: { name: "asc" },
              select: { id: true, name: true, category: { select: { name: true } } },
            }),
          ]);
          return {
            types,
            owners,
            challenges: challenges.map((c) => ({ id: c.id, name: c.name, category: c.category?.name ?? null })),
          };
        },
        { role: ["admin"] },
      )
      .post(
        "/",
        async ({ body, user, request, server }) => {
          await assertCourseRefs(body.ownerId, body.typeId);
          const img = body.cover ? await readImage(body.cover) : null;
          const id = crypto.randomUUID();
          const coverMediaId = img ? await storeImage(img, id, user.id, ipOf(request, server)) : null;
          return prisma.course.create({
            data: {
              id, name: body.name.trim(), description: body.description.trim(), level: body.level.trim(),
              ownerId: body.ownerId, typeId: body.typeId, coverMediaId, createdById: user.id, updatedById: user.id,
            },
            select: { id: true },
          });
        },
        { role: ["admin"], body: t.Object(courseFields) },
      )
      // ----- course types -----
      .get("/types", () => prisma.courseType.findMany({
        orderBy: { name: "asc" },
        select: { id: true, name: true, status: true, _count: { select: { courses: true } } },
      }), { role: ["admin"] })
      .post(
        "/types",
        async ({ body, user }) => {
          await assertTypeNameFree(body.name);
          return prisma.courseType.create({ data: { name: body.name.trim(), createdById: user.id, updatedById: user.id } }).catch(typeNameRace);
        },
        { role: ["admin"], body: t.Object({ name: text(255) }) },
      )
      .put(
        "/types/:typeId",
        async ({ params, body, user }) => {
          if (!(await prisma.courseType.findUnique({ where: { id: params.typeId } }))) throw notFound("ประเภทคอร์ส");
          await assertTypeNameFree(body.name, params.typeId);
          return prisma.courseType
            .update({ where: { id: params.typeId }, data: { name: body.name.trim(), updatedById: user.id } })
            .catch(typeNameRace);
        },
        { role: ["admin"], params: t.Object({ typeId: uuid }), body: t.Object({ name: text(255) }) },
      )
      .post(
        "/types/:typeId/toggle",
        async ({ params, user }) => {
          const type = await prisma.courseType.findUnique({ where: { id: params.typeId } });
          if (!type) throw notFound("ประเภทคอร์ส");
          return prisma.courseType.update({
            where: { id: type.id },
            data: { status: type.status === "active" ? "deleted" : "active", updatedById: user.id },
          });
        },
        { role: ["admin"], params: t.Object({ typeId: uuid }) },
      )
      // ----- level table -----
      .get("/level-config", async () => {
        const cfg = await prisma.levelConfig.findUnique({ where: { key: "level_config" } });
        return { thresholds: thresholdsFromTable(cfg?.levelExpTable), updatedAt: cfg?.updatedAt ?? null };
      }, { role: ["admin"] })
      .put(
        "/level-config",
        async ({ body }) => {
          const levelExpTable = validateThresholds(body.thresholds);
          const cfg = await prisma.levelConfig.upsert({
            where: { key: "level_config" },
            update: { levelExpTable },
            create: { levelExpTable },
          });
          return { thresholds: thresholdsFromTable(cfg.levelExpTable), updatedAt: cfg.updatedAt };
        },
        { role: ["admin"], body: t.Object({ thresholds: t.Array(t.Number(), { maxItems: 200 }) }) },
      )
      // ----- one course -----
      .get(
        "/:id",
        async ({ params }) => {
          const c = await prisma.course.findUnique({
            where: { id: params.id },
            include: {
              type: { select: { name: true, status: true } },
              owner: { select: { name: true } },
              contents: { where: active, orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: contentSelect },
            },
          });
          if (!c) throw notFound("คอร์ส");
          return {
            id: c.id, name: c.name, description: c.description, level: c.level, status: c.status,
            ownerId: c.ownerId, ownerName: c.owner.name, typeId: c.typeId, typeName: c.type.name,
            coverUrl: mediaUrl(c.coverMediaId), createdAt: c.createdAt, updatedAt: c.updatedAt,
            contents: c.contents.map(({ headerMediaId, questionChallenge, ...x }) => ({
              ...x, headerImageUrl: mediaUrl(headerMediaId), challenge: questionChallenge,
            })),
          };
        },
        { role: ["admin"], params: t.Object({ id: uuid }) },
      )
      .put(
        "/:id",
        async ({ params, body, user, request, server }) => {
          const course = await prisma.course.findUnique({ where: { id: params.id } });
          if (!course) throw notFound("คอร์ส");
          await assertCourseRefs(body.ownerId, body.typeId, course.typeId);
          const img = body.cover ? await readImage(body.cover) : null;
          // No new file -> coverMediaId is left out of `data`, so the existing cover stays.
          const coverMediaId = img ? await storeImage(img, course.id, user.id, ipOf(request, server)) : undefined;
          return prisma.course.update({
            where: { id: course.id },
            data: {
              name: body.name.trim(), description: body.description.trim(), level: body.level.trim(),
              ownerId: body.ownerId, typeId: body.typeId, coverMediaId, status: body.status, updatedById: user.id,
            },
            select: { id: true, status: true },
          });
        },
        { role: ["admin"], params: t.Object({ id: uuid }), body: t.Object({ ...courseFields, status: t.Optional(status) }) },
      )
      // Inline image for the rich-text editor; returns the URL to embed.
      .post(
        "/:id/images",
        async ({ params, body, user, request, server }) => {
          if (!(await prisma.course.findUnique({ where: { id: params.id }, select: { id: true } }))) throw notFound("คอร์ส");
          const id = await storeImage(await readImage(body.file), params.id, user.id, ipOf(request, server));
          return { url: mediaUrl(id)! };
        },
        { role: ["admin"], params: t.Object({ id: uuid }), body: t.Object({ file: t.File() }) },
      )
      // ----- contents -----
      .post(
        "/:id/contents",
        async ({ params, body, user, request, server }) => {
          if (!(await prisma.course.findUnique({ where: { id: params.id }, select: { id: true } }))) throw notFound("คอร์ส");
          const isQuestion = body.type === "question";
          if (isQuestion) {
            if (!body.challengeId) throw new ApiError(422, "CHALLENGE_REQUIRED", "เลือกโจทย์ที่ใช้เป็นคำถาม");
            await assertChallengeLinkable(body.challengeId);
          }
          const img = !isQuestion && body.image ? await readImage(body.image) : null;
          const headerMediaId = img ? await storeImage(img, params.id, user.id, ipOf(request, server)) : null;
          return prisma.$transaction(async (tx) => {
            await lockCourse(tx, params.id);
            const position = await normalizePositions(tx, params.id, user.id);
            return tx.courseContent.create({
              data: {
                courseId: params.id, type: body.type, position, exp: body.exp, header: body.header.trim(),
                headerDescription: body.headerDescription?.trim() ?? "",
                content: isQuestion ? "" : sanitizeHtml(body.content ?? ""),
                headerMediaId, questionChallengeId: isQuestion ? body.challengeId : null,
                createdById: user.id, updatedById: user.id,
              },
              select: { id: true, position: true },
            });
          });
        },
        {
          role: ["admin"],
          params: t.Object({ id: uuid }),
          body: t.Object({ type: t.Union([t.Literal("section"), t.Literal("question")]), ...contentFields }),
        },
      )
      .put(
        "/:id/contents/order",
        async ({ params, body, user }) => {
          await reorderContents(params.id, body.ids, user.id);
          return { ok: true };
        },
        { role: ["admin"], params: t.Object({ id: uuid }), body: t.Object({ ids: t.Array(uuid, { maxItems: 1000 }) }) },
      )
      .put(
        "/:id/contents/:contentId",
        async ({ params, body, user, request, server }) => {
          const row = await prisma.courseContent.findFirst({ where: { id: params.contentId, courseId: params.id, ...active } });
          if (!row) throw notFound("เนื้อหา");
          const isQuestion = row.type === "question";
          if (isQuestion) {
            if (!body.challengeId) throw new ApiError(422, "CHALLENGE_REQUIRED", "เลือกโจทย์ที่ใช้เป็นคำถาม");
            // Re-check only when the link changes, so editing an old question's text never gets blocked.
            if (body.challengeId !== row.questionChallengeId) await assertChallengeLinkable(body.challengeId);
          }
          const img = !isQuestion && body.image ? await readImage(body.image) : null;
          return prisma.courseContent.update({
            where: { id: row.id },
            data: {
              exp: body.exp, header: body.header.trim(), headerDescription: body.headerDescription?.trim() ?? "",
              ...(isQuestion ? { questionChallengeId: body.challengeId } : { content: sanitizeHtml(body.content ?? "") }),
              // No new file -> headerMediaId untouched, existing header image stays.
              ...(img ? { headerMediaId: await storeImage(img, params.id, user.id, ipOf(request, server)) } : {}),
              updatedById: user.id,
            },
            select: { id: true, position: true },
          });
        },
        { role: ["admin"], params: t.Object({ id: uuid, contentId: uuid }), body: t.Object(contentFields) },
      )
      .delete(
        "/:id/contents/:contentId",
        async ({ params, user }) => {
          await deleteContent(params.id, params.contentId, user.id);
          return { ok: true };
        },
        { role: ["admin"], params: t.Object({ id: uuid, contentId: uuid }) },
      ),
  );
