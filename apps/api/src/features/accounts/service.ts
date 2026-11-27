import { active, isUniqueViolation, prisma } from "@coe-ctf/db";
import { APIError } from "better-auth/api";
import { auth } from "../../lib/auth";
import { ApiError, notFound } from "../../lib/errors";
import { storage, storageKey } from "../../plugins/storage";

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
export type ImageType = "image/png" | "image/jpeg" | "image/webp";

/** Identify an image by its magic bytes; the client-sent MIME type and file name are never trusted. */
export function sniffImage(b: Uint8Array): ImageType | null {
  const at = (i: number, ...xs: number[]) => xs.every((x, j) => b[i + j] === x);
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp"; // RIFF....WEBP
  return null;
}

const ext: Record<ImageType, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

/** Public avatar URL. Contains only the user id (already public on scoreboards) and a cache-buster. */
export const avatarUrl = (userId: string, key: string | null) =>
  key ? `/api/avatars/${userId}?v=${key.slice(-12)}` : null;

export type ProfileInput = {
  name: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  organizationId: string | null;
};

/** Field-level rules (ACC-R20, ACC-R23 fix). Returns Thai messages keyed by field; empty = valid. */
export function profileErrors(v: ProfileInput): Partial<Record<keyof ProfileInput, string>> {
  const e: Partial<Record<keyof ProfileInput, string>> = {};
  if (!v.name) e.name = "กรอกชื่อที่แสดง";
  else if (v.name.length > 255) e.name = "ชื่อที่แสดงยาวได้ไม่เกิน 255 ตัวอักษร";
  if (!v.firstName) e.firstName = "กรอกชื่อ";
  else if (v.firstName.length > 128) e.firstName = "ความยาวสูงสุดไม่เกิน 128 ตัวอักษร";
  if (!v.lastName) e.lastName = "กรอกนามสกุล";
  else if (v.lastName.length > 128) e.lastName = "ความยาวสูงสุดไม่เกิน 128 ตัวอักษร";
  if (v.phoneNumber) {
    if (v.phoneNumber.length !== 10) e.phoneNumber = "หมายเลขโทรศัพท์ต้องมี 10 หลัก";
    else if (!/^\d{10}$/.test(v.phoneNumber)) e.phoneNumber = "กรุณากรอกเฉพาะตัวเลข 10 หลักเท่านั้น";
  }
  return e;
}

const invalid = (fields: Record<string, string>) =>
  new ApiError(422, "VALIDATION", Object.values(fields)[0] ?? "ข้อมูลไม่ถูกต้อง", { fields });

/** Display names are unique, case-insensitive (legacy checked exact match at setup only). */
export async function displayNameTaken(name: string, exceptUserId?: string) {
  const hit = await prisma.user.findFirst({
    where: { name: { equals: name, mode: "insensitive" }, ...(exceptUserId ? { NOT: { id: exceptUserId } } : {}) },
    select: { id: true },
  });
  return hit !== null;
}

/** The DB index users_display_name_lower_uq closes the race between displayNameTaken() and the write. */
const nameRace = (e: unknown): never => {
  if (isUniqueViolation(e, "display_name")) throw invalid({ name: "ชื่อที่แสดงนี้มีคนใช้แล้ว เลือกชื่ออื่น" });
  throw e;
};

async function assertActiveOrganization(id: string | null) {
  if (id === null) return;
  const org = await prisma.organization.findFirst({ where: { id, ...active }, select: { id: true } });
  if (!org) throw invalid({ organizationId: "เลือกสังกัดจากรายการ" });
}

export async function getProfile(userId: string) {
  const u = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      organization: { select: { id: true, name: true, description: true, imageKey: true, status: true } },
      accounts: { select: { providerId: true, password: true } },
    },
  });
  if (!u) throw notFound("ผู้ใช้");
  const { organization: org } = u;
  return {
    id: u.id,
    username: u.username,
    email: u.email,
    name: u.name,
    firstName: u.firstName,
    lastName: u.lastName,
    phoneNumber: u.phoneNumber,
    roles: u.roles,
    avatarUrl: avatarUrl(u.id, u.avatarKey),
    organization: org
      ? {
          id: org.id,
          name: org.name,
          description: org.description,
          active: org.status === "active",
          logoUrl: org.imageKey ? `/api/organizations/${org.id}/logo` : null,
        }
      : null,
    mustChangePassword: u.mustChangePassword,
    hasPassword: u.accounts.some((a) => a.providerId === "credential" && !!a.password),
    providers: u.accounts.map((a) => a.providerId).filter((p) => p !== "credential"),
    lastLoginAt: u.lastLoginAt,
    createdAt: u.createdAt,
  };
}

export async function updateProfile(userId: string, raw: ProfileInput) {
  const v: ProfileInput = {
    name: raw.name.trim(),
    firstName: raw.firstName.trim(),
    lastName: raw.lastName.trim(),
    phoneNumber: raw.phoneNumber.trim(),
    organizationId: raw.organizationId || null,
  };
  const errors = profileErrors(v);
  if (!errors.name && (await displayNameTaken(v.name, userId))) errors.name = "ชื่อที่แสดงนี้มีคนใช้แล้ว เลือกชื่ออื่น";
  if (Object.keys(errors).length) throw invalid(errors);
  // A user may keep an organization that was later deactivated, but cannot newly pick one.
  const current = await prisma.user.findUnique({ where: { id: userId }, select: { organizationId: true } });
  if (v.organizationId !== current?.organizationId) await assertActiveOrganization(v.organizationId);
  await prisma.user.update({ where: { id: userId }, data: v }).catch(nameRace);
  return getProfile(userId);
}

/** First-login setup (ACC-R15..17): display name required + unique; organization null = unchanged. */
export async function setupProfile(userId: string, raw: { name: string; organizationId: string | null }) {
  const name = raw.name.trim();
  if (!name) throw invalid({ name: "กรอกชื่อที่แสดง" });
  if (name.length > 255) throw invalid({ name: "ชื่อที่แสดงยาวได้ไม่เกิน 255 ตัวอักษร" });
  if (await displayNameTaken(name, userId)) throw invalid({ name: "ชื่อที่แสดงนี้มีคนใช้แล้ว เลือกชื่ออื่น" });
  const organizationId = raw.organizationId || null;
  await assertActiveOrganization(organizationId);
  await prisma.user.update({ where: { id: userId }, data: { name, ...(organizationId ? { organizationId } : {}) } }).catch(nameRace);
  return getProfile(userId);
}

export async function changeOrganization(userId: string, organizationId: string) {
  await assertActiveOrganization(organizationId);
  await prisma.user.update({ where: { id: userId }, data: { organizationId } });
  return getProfile(userId);
}

/**
 * Change password for users who have one; "set password" for Google-only users (ACC-R3 / BUG-2 fix).
 * Afterwards every other session of this user is signed out; the current one stays.
 */
export async function changePassword(
  headers: Headers,
  userId: string,
  b: { currentPassword?: string; newPassword: string; confirmPassword: string },
) {
  if (b.newPassword !== b.confirmPassword)
    throw invalid({ confirmPassword: "รหัสผ่านใหม่และการยืนยันรหัสผ่านไม่ตรงกัน" });
  const hasPassword = await prisma.account.findFirst({
    where: { userId, providerId: "credential", password: { not: null } },
    select: { id: true },
  });
  try {
    if (hasPassword) {
      if (!b.currentPassword) throw invalid({ currentPassword: "กรอกรหัสผ่านปัจจุบัน" });
      await auth.api.changePassword({ headers, body: { currentPassword: b.currentPassword, newPassword: b.newPassword } });
    } else {
      await auth.api.setPassword({ headers, body: { newPassword: b.newPassword } });
    }
  } catch (e) {
    if (!(e instanceof APIError)) throw e;
    const code = (e.body as { code?: string } | undefined)?.code;
    if (code === "INVALID_PASSWORD") throw invalid({ currentPassword: "รหัสผ่านปัจจุบันไม่ถูกต้อง" });
    if (code === "SESSION_EXPIRED" || e.status === "UNAUTHORIZED")
      throw new ApiError(403, "SESSION_NOT_FRESH", "ออกจากระบบแล้วเข้าสู่ระบบใหม่ก่อนตั้งรหัสผ่าน");
    throw e;
  }
  const session = await auth.api.getSession({ headers });
  await prisma.session.deleteMany({ where: { userId, NOT: { token: session?.session.token ?? "" } } });
  await prisma.user.update({ where: { id: userId }, data: { mustChangePassword: false } });
  return { ok: true, hadPassword: !!hasPassword };
}

export const listOrganizations = () =>
  prisma.organization.findMany({ where: active, orderBy: { name: "asc" }, select: { id: true, name: true, description: true } });

export async function uploadAvatar(userId: string, file: File) {
  if (file.size > AVATAR_MAX_BYTES) throw new ApiError(413, "FILE_TOO_LARGE", "รูปต้องมีขนาดไม่เกิน 2 MB");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniffImage(bytes);
  if (!type) throw new ApiError(415, "UNSUPPORTED_IMAGE", "ใช้ได้เฉพาะรูป PNG, JPEG หรือ WebP");
  const key = await storage.put(storageKey("avatars", userId, `avatar.${ext[type]}`), bytes, type);
  const old = await prisma.user.findUnique({ where: { id: userId }, select: { avatarKey: true } });
  await prisma.user.update({ where: { id: userId }, data: { avatarKey: key } });
  if (old?.avatarKey) await storage.delete(old.avatarKey).catch(() => {}); // orphan object is harmless
  return { avatarUrl: avatarUrl(userId, key) };
}

/**
 * Stream a stored image back with a content type derived from its bytes (never stored metadata),
 * plus nosniff. Anything that is not png/jpeg/webp (e.g. a migrated legacy upload) is a 404.
 */
export async function serveImage(key: string | null | undefined): Promise<Response> {
  if (!key) throw notFound("รูป");
  const res = await fetch(await storage.signedUrl(key));
  if (!res.ok) throw notFound("รูป");
  const bytes = new Uint8Array(await res.arrayBuffer());
  const type = sniffImage(bytes);
  if (!type) throw notFound("รูป");
  return new Response(bytes, {
    headers: {
      "content-type": type,
      "x-content-type-options": "nosniff",
      "content-disposition": "inline",
      "cache-control": "public, max-age=300",
    },
  });
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function avatarResponse(userId: string) {
  if (!uuid.test(userId)) throw notFound("รูป");
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { avatarKey: true } });
  return serveImage(u?.avatarKey);
}

export async function organizationLogoResponse(id: string) {
  if (!uuid.test(id)) throw notFound("รูป");
  const o = await prisma.organization.findUnique({ where: { id }, select: { imageKey: true } });
  return serveImage(o?.imageKey);
}
