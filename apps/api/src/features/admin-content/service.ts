import { createHash, timingSafeEqual } from "node:crypto";
import { isUniqueViolation, prisma, type AnswerType, type HardLevel, type Prisma, type RecordStatus, type UserRole } from "@coe-ctf/db";
import { ApiError, conflict, forbidden, notFound } from "../../lib/errors";
import { storage, storageKey } from "../../plugins/storage";
import { checkChallengeFile, readImage } from "./upload";

type Actor = { id: string; roles: UserRole[] };
type StatusFilter = RecordStatus | "" | undefined;

// ---------- shared helpers ----------

/** `?page=abc` / `?page=0` fall back to 1; pageSize 1..100, default 20. */
export function paging(q: { page?: string; pageSize?: string }) {
  const page = Math.max(1, Math.floor(Number(q.page)) || 1);
  const pageSize = Math.min(100, Math.max(1, Math.floor(Number(q.pageSize)) || 20));
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
}

const statusWhere = (s: StatusFilter) => (s ? { status: s } : {});
const contains = (v?: string) => (v?.trim() ? { contains: v.trim(), mode: "insensitive" as const } : undefined);
// Active rows first (legacy CAT-R1 order), then by name.
const activeFirst = [{ status: "asc" as const }, { name: "asc" as const }];

type StatusModel = {
  update(args: { where: { id: string }; data: { status: RecordStatus; updatedById: string } }): Promise<unknown>;
};
/** Soft delete / recover. Unknown id -> 404 (Prisma P2025). */
async function setStatus(model: StatusModel, id: string, status: RecordStatus, actorId: string, what: string) {
  try {
    await model.update({ where: { id }, data: { status, updatedById: actorId } });
  } catch (e) {
    if ((e as { code?: string }).code === "P2025") throw notFound(what);
    throw e;
  }
  return { id, status };
}

// ---------- categories ----------

export async function listCategories(q: { name?: string; status?: StatusFilter; page?: string; pageSize?: string }) {
  const { page, pageSize, skip, take } = paging(q);
  const where: Prisma.CategoryWhereInput = { ...statusWhere(q.status), name: contains(q.name) };
  const [items, total] = await Promise.all([
    prisma.category.findMany({
      where, orderBy: activeFirst, skip, take,
      select: { id: true, name: true, status: true, updatedAt: true, _count: { select: { challenges: true } } },
    }),
    prisma.category.count({ where }),
  ]);
  return { items, total, page, pageSize };
}

/** Active categories by name. The array index is the `categoryChannel(index)` color index. */
export const categoryOptions = () =>
  prisma.category.findMany({ where: { status: "active" }, orderBy: { name: "asc" }, select: { id: true, name: true } });

async function assertCategoryNameFree(name: string, exceptId?: string) {
  const dup = await prisma.category.findFirst({
    where: { name: { equals: name, mode: "insensitive" }, ...(exceptId ? { id: { not: exceptId } } : {}) },
  });
  if (dup) throw conflict("CATEGORY_EXISTS", `มีหมวดหมู่ชื่อ "${dup.name}" อยู่แล้ว ใช้ชื่ออื่น`);
}

function cleanCategoryName(raw: string) {
  const name = raw.trim();
  if (!name || name.length > 50) throw new ApiError(422, "VALIDATION", "ชื่อหมวดหมู่ต้องมี 1-50 ตัวอักษร");
  return name;
}

const categoryDup = (e: unknown) => {
  if (isUniqueViolation(e)) throw conflict("CATEGORY_EXISTS", "มีหมวดหมู่ชื่อนี้อยู่แล้ว ใช้ชื่ออื่น");
  throw e;
};

export async function createCategory(rawName: string, actor: Actor) {
  const name = cleanCategoryName(rawName);
  await assertCategoryNameFree(name);
  return prisma.category
    .create({ data: { name, createdById: actor.id, updatedById: actor.id }, select: { id: true, name: true, status: true } })
    .catch(categoryDup);
}

export async function updateCategory(id: string, rawName: string, actor: Actor) {
  const name = cleanCategoryName(rawName);
  if (!(await prisma.category.findUnique({ where: { id } }))) throw notFound("หมวดหมู่");
  await assertCategoryNameFree(name, id);
  return prisma.category
    .update({ where: { id }, data: { name, updatedById: actor.id }, select: { id: true, name: true, status: true } })
    .catch(categoryDup);
}

export const setCategoryStatus = (id: string, status: RecordStatus, actor: Actor) =>
  setStatus(prisma.category, id, status, actor.id, "หมวดหมู่");

// ---------- challenges ----------

export type ChallengeInput = {
  name: string;
  description?: string;
  categoryId: string;
  hardLevel?: HardLevel | "";
  hint?: string;
  answer: string;
  answerType: AnswerType;
  challengeUrl?: string;
};

const resourceSelect = { id: true, fileName: true, size: true, createdAt: true } as const;

export async function listChallenges(q: { search?: string; category?: string; status?: StatusFilter; page?: string; pageSize?: string }) {
  const { page, pageSize, skip, take } = paging(q);
  const where: Prisma.ChallengeWhereInput = {
    ...statusWhere(q.status),
    name: contains(q.search),
    ...(q.category ? { categoryId: q.category } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.challenge.findMany({
      where, orderBy: activeFirst, skip, take,
      // never `answer` in lists
      select: {
        id: true, name: true, hardLevel: true, answerType: true, status: true, updatedAt: true,
        category: { select: { id: true, name: true, status: true } },
        _count: { select: { resources: { where: { status: "active" } } } },
      },
    }),
    prisma.challenge.count({ where }),
  ]);
  return { items, total, page, pageSize };
}

/** Categories referenced by at least one challenge, any status (legacy CH-R1 filter dropdown). */
export const usedCategories = () =>
  prisma.category.findMany({ where: { challenges: { some: {} } }, orderBy: { name: "asc" }, select: { id: true, name: true, status: true } });

/** Full challenge INCLUDING the answer. Admin routes only. */
export async function getChallenge(id: string) {
  const c = await prisma.challenge.findUnique({
    where: { id },
    include: {
      category: { select: { id: true, name: true, status: true } },
      resources: { where: { status: "active" }, orderBy: { createdAt: "asc" }, select: resourceSelect },
    },
  });
  if (!c) throw notFound("โจทย์");
  return c;
}

async function challengeData(input: ChallengeInput, currentCategoryId?: string | null) {
  // New choices must be active categories; an edit may keep the category it already has.
  if (input.categoryId !== currentCategoryId) {
    const cat = await prisma.category.findFirst({ where: { id: input.categoryId, status: "active" } });
    if (!cat) throw new ApiError(422, "VALIDATION", "เลือกหมวดหมู่ที่ยังใช้งานอยู่");
  }
  const name = input.name.trim();
  if (!name) throw new ApiError(422, "VALIDATION", "กรอกชื่อโจทย์");
  return {
    name,
    description: input.description ?? "",
    categoryId: input.categoryId,
    hardLevel: input.hardLevel || null,
    hint: input.hint ?? "",
    answer: input.answer, // stored as given: play compares exactly (CH-R3)
    answerType: input.answerType,
    challengeUrl: input.challengeUrl?.trim() ?? "",
  };
}

export async function createChallenge(input: ChallengeInput, files: File[], actor: Actor) {
  files.forEach(checkChallengeFile);
  const c = await prisma.challenge.create({
    data: { ...(await challengeData(input)), createdById: actor.id, updatedById: actor.id },
  });
  await addChallengeFiles(c.id, files, actor);
  return getChallenge(c.id);
}

/** Overwrites fields; new files are added, existing files kept (CH-R5, CH-T8). */
export async function updateChallenge(id: string, input: ChallengeInput, files: File[], actor: Actor) {
  files.forEach(checkChallengeFile);
  const current = await prisma.challenge.findUnique({ where: { id } });
  if (!current) throw notFound("โจทย์");
  await prisma.challenge.update({
    where: { id },
    data: { ...(await challengeData(input, current.categoryId)), updatedById: actor.id },
  });
  await addChallengeFiles(id, files, actor);
  return getChallenge(id);
}

export const setChallengeStatus = (id: string, status: RecordStatus, actor: Actor) =>
  setStatus(prisma.challenge, id, status, actor.id, "โจทย์");

export async function addChallengeFiles(challengeId: string, files: File[], actor: Actor) {
  files.forEach(checkChallengeFile);
  if (!(await prisma.challenge.findUnique({ where: { id: challengeId }, select: { id: true } }))) throw notFound("โจทย์");
  const created = [];
  for (const file of files) {
    // Always opaque bytes: whatever was uploaded can never render from storage.
    const key = await storage.put(storageKey("challenges", challengeId, file.name), file, "application/octet-stream");
    created.push(
      await prisma.challengeResource.create({
        data: {
          challengeId, fileKey: key, fileName: file.name || "file", size: file.size,
          contentType: "application/octet-stream", createdById: actor.id, updatedById: actor.id,
        },
        select: resourceSelect,
      }),
    );
  }
  return created;
}

export async function deleteChallengeFile(challengeId: string, fileId: string, actor: Actor) {
  const r = await prisma.challengeResource.findFirst({ where: { id: fileId, challengeId, status: "active" } });
  if (!r) throw notFound("ไฟล์โจทย์");
  return setStatus(prisma.challengeResource, fileId, "deleted", actor.id, "ไฟล์โจทย์");
}

const digest = (s: string) => createHash("sha256").update(s, "utf8").digest();

/**
 * Exact, case-sensitive, untrimmed match (CH-R3). flag -> `${prefix}{${answer}}`, plaintext -> answer.
 * Constant time over the sha256 digests so length does not leak either.
 */
export function isCorrectAnswer(c: { answer: string; answerType: AnswerType }, submitted: string, flagPrefix = "flag") {
  const expected = c.answerType === "flag" ? `${flagPrefix}{${c.answer}}` : c.answer;
  return timingSafeEqual(digest(expected), digest(submitted));
}

export async function checkChallengeAnswer(id: string, submitted: string, flagPrefix?: string) {
  const c = await prisma.challenge.findUnique({ where: { id }, select: { answer: true, answerType: true } });
  if (!c) throw notFound("โจทย์");
  return { correct: isCorrectAnswer(c, submitted, flagPrefix || "flag") };
}

// ---------- challenge file access (shared with the play slice) ----------

/**
 * May `user` see challenge `challengeId`? Admins: yes if it exists. Others: the challenge is active
 * and sits (as an active EventChallenge) in an active, already-started event where the user is a
 * member of an active team (team events) or has an active EventRole (solo events). Pass `eventId`
 * to restrict the check to one event. The event end date is NOT checked (legacy CF-R4: files stay
 * downloadable after the event ends).
 */
export async function canAccessChallenge(user: Actor, challengeId: string, opts: { eventId?: string; now?: Date } = {}) {
  if (user.roles.includes("admin")) return !!(await prisma.challenge.findUnique({ where: { id: challengeId }, select: { id: true } }));
  const ec = await prisma.eventChallenge.findFirst({
    select: { id: true },
    where: {
      challengeId,
      status: "active",
      challenge: { status: "active" },
      ...(opts.eventId ? { eventId: opts.eventId } : {}),
      event: {
        status: "active",
        startedAt: { lte: opts.now ?? new Date() },
        OR: [
          { type: "team", teamMembers: { some: { userId: user.id, team: { status: "active" } } } },
          { type: "solo", roles: { some: { userId: user.id, status: "active" } } },
        ],
      },
    },
  });
  return !!ec;
}

/**
 * Signed download URL for a challenge file, or throws 404 (unknown / deleted file) / 403 (no access).
 * The object is stored as application/octet-stream and the URL forces `Content-Disposition: attachment`.
 */
export async function challengeFileDownloadUrl(user: Actor, resourceId: string, eventId?: string) {
  const r = await prisma.challengeResource.findFirst({ where: { id: resourceId, status: "active" } });
  if (!r) throw notFound("ไฟล์โจทย์");
  if (!(await canAccessChallenge(user, r.challengeId, { eventId }))) throw forbidden("คุณยังไม่มีสิทธิ์ดาวน์โหลดไฟล์ของโจทย์นี้");
  return storage.signedUrl(r.fileKey, { downloadName: r.fileName });
}

// ---------- media library ----------

export const mediaUrl = (m: { id: string; name: string }) => `/api/media/${m.id}/${encodeURIComponent(m.name)}`;

export async function listMedia(q: { search?: string; status?: StatusFilter; page?: string; pageSize?: string }) {
  const { page, pageSize, skip, take } = paging(q);
  const where: Prisma.MediaWhereInput = { ...statusWhere(q.status), name: contains(q.search) };
  const [rows, total] = await Promise.all([
    prisma.media.findMany({
      where, orderBy: [{ status: "asc" }, { createdAt: "desc" }], skip, take,
      select: {
        id: true, name: true, contentType: true, size: true, status: true, createdAt: true,
        owner: { select: { name: true, username: true } },
      },
    }),
    prisma.media.count({ where }),
  ]);
  return { items: rows.map((m) => ({ ...m, url: mediaUrl(m) })), total, page, pageSize };
}

export async function uploadMedia(file: File, actor: Actor, ip: string) {
  const { bytes, type } = await readImage(file);
  const name = file.name || "image";
  const key = await storage.put(storageKey("media", actor.id, name), bytes, type);
  const m = await prisma.media.create({
    data: { fileKey: key, name, type: "image", contentType: type, size: bytes.length, ownerId: actor.id, ipAddress: ip },
    select: { id: true, name: true, contentType: true, size: true },
  });
  return { ...m, url: mediaUrl(m) };
}

/** Media has no updated_by column, so no setStatus(). */
export async function setMediaStatus(id: string, status: RecordStatus) {
  const { count } = await prisma.media.updateMany({ where: { id }, data: { status } });
  if (!count) throw notFound("ไฟล์สื่อ");
  return { id, status };
}

/** Public: images embedded in course content. Name must match; deleted media 404. */
export async function mediaSignedUrl(id: string, name: string) {
  const m = await prisma.media.findFirst({ where: { id, name, status: "active" } });
  if (!m) throw notFound("ไฟล์สื่อ");
  return storage.signedUrl(m.fileKey);
}

// ---------- organizations ----------

export type OrganizationInput = { name: string; description?: string; province?: string };

export const organizationLogoUrl = (o: { id: string; imageKey: string | null; updatedAt: Date }) =>
  o.imageKey ? `/api/organizations/${o.id}/logo?v=${o.updatedAt.getTime()}` : null;

const orgSelect = { id: true, name: true, description: true, province: true, imageKey: true, status: true, updatedAt: true } as const;
const withLogo = <T extends { id: string; imageKey: string | null; updatedAt: Date }>({ imageKey, ...o }: T) => ({
  ...o,
  logoUrl: organizationLogoUrl({ ...o, imageKey }),
});

export async function listOrganizations(q: { name?: string; status?: StatusFilter; page?: string; pageSize?: string }) {
  const { page, pageSize, skip, take } = paging(q);
  const where: Prisma.OrganizationWhereInput = { ...statusWhere(q.status), name: contains(q.name) };
  const [rows, total] = await Promise.all([
    prisma.organization.findMany({ where, orderBy: activeFirst, skip, take, select: orgSelect }),
    prisma.organization.count({ where }),
  ]);
  return { items: rows.map(withLogo), total, page, pageSize };
}

export async function getOrganization(id: string) {
  const o = await prisma.organization.findUnique({ where: { id }, select: orgSelect });
  if (!o) throw notFound("หน่วยงาน");
  return withLogo(o);
}

function orgData(input: OrganizationInput) {
  const name = input.name.trim();
  if (name.length < 4 || name.length > 255) throw new ApiError(422, "VALIDATION", "ชื่อหน่วยงานต้องมี 4-255 ตัวอักษร");
  return { name, description: input.description?.trim() ?? "", province: input.province?.trim() ?? "" };
}

async function putOrgImage(orgId: string, image: File) {
  const { bytes, type } = await readImage(image);
  return storage.put(storageKey("organizations", orgId, image.name || "logo"), bytes, type);
}

export async function createOrganization(input: OrganizationInput, image: File | undefined, actor: Actor) {
  const data = orgData(input);
  if (image) await readImage(image); // reject a bad image before creating the row
  const o = await prisma.organization.create({ data: { ...data, createdById: actor.id, updatedById: actor.id } });
  if (image) await prisma.organization.update({ where: { id: o.id }, data: { imageKey: await putOrgImage(o.id, image) } });
  return getOrganization(o.id);
}

export async function updateOrganization(id: string, input: OrganizationInput, image: File | undefined, actor: Actor) {
  const data = orgData(input);
  const current = await prisma.organization.findUnique({ where: { id } });
  if (!current) throw notFound("หน่วยงาน");
  const imageKey = image ? await putOrgImage(id, image) : undefined;
  await prisma.organization.update({ where: { id }, data: { ...data, ...(imageKey ? { imageKey } : {}), updatedById: actor.id } });
  // Old logo is unreachable now; failing to remove it only leaves an orphan object.
  if (imageKey && current.imageKey) await storage.delete(current.imageKey).catch(() => {});
  return getOrganization(id);
}

export const setOrganizationStatus = (id: string, status: RecordStatus, actor: Actor) =>
  setStatus(prisma.organization, id, status, actor.id, "หน่วยงาน");

/** Public logo (any status: users of a deleted organization still show its logo). */
export async function organizationLogoSignedUrl(id: string) {
  const o = await prisma.organization.findUnique({ where: { id }, select: { imageKey: true } });
  if (!o?.imageKey) throw notFound("โลโก้หน่วยงาน");
  return storage.signedUrl(o.imageKey);
}
