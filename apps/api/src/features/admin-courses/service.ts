import { active, prisma, type Prisma } from "@coe-ctf/db";
import { ApiError, notFound } from "../../lib/errors";
import { storage, storageKey } from "../../plugins/storage";

type Tx = Prisma.TransactionClient;

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Sniff the real image type from magic bytes; the browser-sent MIME type is not trusted. */
export function detectImageType(b: Uint8Array): "image/png" | "image/jpeg" | "image/webp" | null {
  if (b.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v)) return "image/png";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  const ascii = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  if (b.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  return null;
}

export async function readImage(file: File) {
  if (file.size > MAX_IMAGE_BYTES) throw new ApiError(422, "IMAGE_TOO_LARGE", "รูปภาพต้องมีขนาดไม่เกิน 5 MB");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = detectImageType(bytes);
  if (!type) throw new ApiError(422, "IMAGE_TYPE", "อนุญาตเฉพาะรูปภาพ PNG, JPEG หรือ WebP");
  return { bytes, type, name: file.name || "image" };
}

/** Uploads to MinIO under courses/<courseId>/ and records a Media row. Returns the media id. */
export async function storeImage(img: Awaited<ReturnType<typeof readImage>>, courseId: string, userId: string, ip: string) {
  const fileKey = storageKey("courses", courseId, img.name);
  await storage.put(fileKey, img.bytes, img.type);
  const media = await prisma.media.create({
    data: { fileKey, name: img.name, type: "image", contentType: img.type, size: img.bytes.length, ownerId: userId, ipAddress: ip },
  });
  return media.id;
}

export const mediaUrl = (id: string | null) => (id ? `/api/course-media/${id}` : null);

// ---------- challenges a question may link to ----------

/**
 * Safe default (open question Q4): a course question may only use a challenge that is in no CTF
 * event that is still running or upcoming, so a course page can never leak a live event's hint or answer.
 */
export const linkableChallenge = (now = new Date()): Prisma.ChallengeWhereInput => ({
  ...active,
  NOT: { eventChallenges: { some: { ...active, event: { ...active, endedAt: { gt: now } } } } },
});

export async function assertChallengeLinkable(challengeId: string) {
  const ok = await prisma.challenge.findFirst({ where: { id: challengeId, ...linkableChallenge() }, select: { id: true } });
  if (!ok)
    throw new ApiError(422, "CHALLENGE_NOT_LINKABLE", "โจทย์นี้ใช้อยู่ในการแข่งขันที่ยังไม่จบ เลือกโจทย์ที่ไม่อยู่ในการแข่งขันหรืออยู่เฉพาะในการแข่งขันที่จบแล้ว");
}

// ---------- content ordering ----------

/** Serialises every content mutation of one course (create/delete/reorder) behind a row lock. */
export async function lockCourse(tx: Tx, courseId: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM courses WHERE id = ${courseId}::uuid FOR UPDATE`;
  if (!rows.length) throw notFound("คอร์ส");
}

const activeContents = (tx: Tx, courseId: string) =>
  tx.courseContent.findMany({
    where: { courseId, ...active },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: { id: true, position: true },
  });

/** Rewrites positions to 1..n in the given id order (only rows that change). */
async function writeOrder(tx: Tx, ids: string[], current: Map<string, number>, userId: string) {
  for (const [i, id] of ids.entries()) {
    if (current.get(id) !== i + 1) await tx.courseContent.update({ where: { id }, data: { position: i + 1, updatedById: userId } });
  }
}

/** Repairs gaps/duplicates (legacy data) and returns the next free position. */
export async function normalizePositions(tx: Tx, courseId: string, userId: string) {
  const rows = await activeContents(tx, courseId);
  await writeOrder(tx, rows.map((r) => r.id), new Map(rows.map((r) => [r.id, r.position])), userId);
  return rows.length + 1;
}

/** `ids` must be exactly the course's active content ids, in the new order. */
export function checkOrder(currentIds: string[], ids: string[]) {
  const same = ids.length === currentIds.length && new Set(ids).size === ids.length && ids.every((id) => currentIds.includes(id));
  if (!same) throw new ApiError(409, "ORDER_STALE", "ลำดับเนื้อหาเปลี่ยนไปแล้ว โหลดหน้าใหม่แล้วจัดลำดับอีกครั้ง");
}

export function reorderContents(courseId: string, ids: string[], userId: string) {
  return prisma.$transaction(async (tx) => {
    await lockCourse(tx, courseId);
    const rows = await activeContents(tx, courseId);
    checkOrder(rows.map((r) => r.id), ids);
    await writeOrder(tx, ids, new Map(rows.map((r) => [r.id, r.position])), userId);
  });
}

export function deleteContent(courseId: string, contentId: string, userId: string) {
  return prisma.$transaction(async (tx) => {
    await lockCourse(tx, courseId);
    const row = await tx.courseContent.findFirst({ where: { id: contentId, courseId, ...active } });
    if (!row) throw notFound("เนื้อหา");
    await tx.courseContent.update({ where: { id: contentId }, data: { status: "deleted", updatedById: userId } });
    await normalizePositions(tx, courseId, userId);
  });
}

// ---------- level config ----------

/** Stored as {"1": 100, "2": 200, ...}: cumulative EXP to reach level N. Returned in level order. */
export function thresholdsFromTable(table: unknown): number[] {
  if (!table || typeof table !== "object") return [];
  return Object.entries(table as Record<string, unknown>)
    .map(([k, v]) => [Number(k), Number(v)] as const)
    .filter(([k, v]) => Number.isInteger(k) && Number.isFinite(v))
    .sort((a, b) => a[0] - b[0])
    .map(([, v]) => v);
}

export function validateThresholds(xs: number[]) {
  if (!xs.length) throw new ApiError(422, "LEVELS_EMPTY", "ต้องมีอย่างน้อย 1 ระดับ");
  xs.forEach((x, i) => {
    if (!Number.isInteger(x) || x <= 0) throw new ApiError(422, "LEVELS_INVALID", `ระดับ ${i + 1}: EXP ต้องเป็นจำนวนเต็มมากกว่า 0`);
    if (i > 0 && x <= xs[i - 1]!)
      throw new ApiError(422, "LEVELS_NOT_INCREASING", `ระดับ ${i + 1}: EXP ต้องมากกว่าระดับ ${i} (${xs[i - 1]})`);
  });
  return Object.fromEntries(xs.map((x, i) => [String(i + 1), x]));
}
