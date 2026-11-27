import { isUniqueViolation, prisma, type Prisma, type UserRole, type UserStatus } from "@coe-ctf/db";
import { auth } from "../../lib/auth";
import { ApiError, conflict, notFound } from "../../lib/errors";

export type ListQuery = {
  search?: string;
  status?: UserStatus;
  role?: UserRole;
  organizationId?: string;
  page?: number;
  pageSize?: number;
};

export type UserInput = {
  username: string;
  name: string;
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber?: string;
  organizationId?: string | null;
  roles: UserRole[];
};

const select = {
  id: true,
  username: true,
  name: true,
  firstName: true,
  lastName: true,
  email: true,
  phoneNumber: true,
  roles: true,
  status: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
  organization: { select: { id: true, name: true } },
} satisfies Prisma.UserSelect;

const userNotFound = () => notFound("บัญชีผู้ใช้");

export async function listUsers(q: ListQuery) {
  const page = Math.max(1, q.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, q.pageSize ?? 20));
  const s = q.search?.trim();
  const where: Prisma.UserWhereInput = {
    ...(q.status && { status: q.status }),
    ...(q.role && { roles: { has: q.role } }),
    ...(q.organizationId && { organizationId: q.organizationId }),
    ...(s && {
      // Legacy searched display_name, email, phone; username added because admins look people up by it.
      OR: (["name", "email", "phoneNumber", "username"] as const).map((f) => ({ [f]: { contains: s, mode: "insensitive" } })),
    }),
  };
  const [items, total] = await prisma.$transaction([
    prisma.user.findMany({ where, select, orderBy: [{ createdAt: "asc" }, { id: "asc" }], skip: (page - 1) * pageSize, take: pageSize }),
    prisma.user.count({ where }),
  ]);
  return { items, total, page, pageSize };
}

export async function getUser(id: string) {
  const u = await prisma.user.findUnique({ where: { id }, select });
  if (!u) throw userNotFound();
  return u;
}

export const listOrganizations = () =>
  prisma.organization.findMany({ where: { status: "active" }, select: { id: true, name: true }, orderBy: { name: "asc" } });

/** Same normalization as the Better Auth username plugin, so the user can sign in with what the admin typed. */
const normalize = (u: UserInput) => ({
  username: u.username.toLowerCase(),
  displayUsername: u.username,
  name: u.name.trim(),
  firstName: u.firstName.trim(),
  lastName: u.lastName.trim(),
  email: u.email.trim().toLowerCase(),
  phoneNumber: u.phoneNumber ?? "",
  organizationId: u.organizationId || null,
  roles: [...new Set(u.roles)],
});

const nameTaken = () => conflict("DISPLAY_NAME_TAKEN", "ชื่อที่แสดงนี้มีคนใช้แล้ว เลือกชื่ออื่น");

async function assertUnique(data: { username: string; email: string; name: string }, exceptId?: string) {
  const not = exceptId ? { NOT: { id: exceptId } } : {};
  if (data.name && (await prisma.user.findFirst({ where: { name: { equals: data.name, mode: "insensitive" }, ...not }, select: { id: true } })))
    throw nameTaken();
  if (await prisma.user.findFirst({ where: { username: data.username, ...not }, select: { id: true } }))
    throw conflict("USERNAME_TAKEN", "ชื่อผู้ใช้นี้มีคนใช้แล้ว เลือกชื่ออื่น");
  if (await prisma.user.findFirst({ where: { email: data.email, ...not }, select: { id: true } }))
    throw conflict("EMAIL_TAKEN", "อีเมลนี้มีบัญชีอยู่แล้ว ใช้อีเมลอื่น");
}

async function assertOrganization(id: string | null) {
  if (id && !(await prisma.organization.findFirst({ where: { id, status: "active" }, select: { id: true } })))
    throw new ApiError(422, "INVALID_ORGANIZATION", "ไม่พบหน่วยงานที่เลือก เลือกหน่วยงานอื่น");
}

/** P2002 from a race between assertUnique and the write. */
function rethrowUnique(e: unknown): never {
  if (isUniqueViolation(e, "display_name")) throw nameTaken();
  if (isUniqueViolation(e, "username")) throw conflict("USERNAME_TAKEN", "ชื่อผู้ใช้นี้มีคนใช้แล้ว เลือกชื่ออื่น");
  if (isUniqueViolation(e, "email")) throw conflict("EMAIL_TAKEN", "อีเมลนี้มีบัญชีอยู่แล้ว ใช้อีเมลอื่น");
  throw e;
}

const hashPassword = async (password: string) => (await auth.$context).password.hash(password);

/** ADM-R2, fixing BUG-1: roles are stored as the parsed list, not wrapped. */
export async function createUser(input: UserInput & { password: string }) {
  const data = normalize(input);
  await assertUnique(data);
  await assertOrganization(data.organizationId);
  const password = await hashPassword(input.password);
  try {
    return await prisma.$transaction(async (tx) => {
      const u = await tx.user.create({ data: { ...data, status: "active" }, select: { id: true } });
      // Better Auth's credential account: accountId = userId, providerId "credential".
      await tx.account.create({ data: { userId: u.id, accountId: u.id, providerId: "credential", password } });
      return tx.user.findUniqueOrThrow({ where: { id: u.id }, select });
    });
  } catch (e) {
    rethrowUnique(e);
  }
}

/** Other active admins besides `id`. Used to keep at least one admin in the system. */
const otherActiveAdmins = (tx: Prisma.TransactionClient, id: string) =>
  tx.user.count({ where: { id: { not: id }, status: "active", roles: { has: "admin" } } });

/** ADM-R3 + ADM-R4: profile and roles. Password is never edited here (use resetPassword). */
export async function updateUser(actorId: string, id: string, input: UserInput) {
  const data = normalize(input);
  const current = await prisma.user.findUnique({ where: { id }, select: { roles: true, status: true, organizationId: true } });
  if (!current) throw userNotFound();
  const demoting = current.roles.includes("admin") && !data.roles.includes("admin");
  if (demoting && id === actorId) throw conflict("CANNOT_DEMOTE_SELF", "ถอดสิทธิ์ผู้ดูแลของตัวเองไม่ได้ ให้ผู้ดูแลคนอื่นทำแทน");
  await assertUnique(data, id);
  // Keeping an org that was deactivated later is fine; switching to an inactive one is not.
  if (data.organizationId !== current.organizationId) await assertOrganization(data.organizationId);
  try {
    return await prisma.$transaction(
      async (tx) => {
        if (demoting && current.status === "active" && (await otherActiveAdmins(tx, id)) === 0)
          throw conflict("LAST_ADMIN", "ต้องมีผู้ดูแลระบบอย่างน้อย 1 คน เพิ่มผู้ดูแลคนอื่นก่อนถอดสิทธิ์");
        return tx.user.update({ where: { id }, data, select });
      },
      { isolationLevel: "Serializable" },
    );
  } catch (e) {
    rethrowUnique(e);
  }
}

/** ADM-R5: soft "delete" = suspended. Ends every session so the change applies immediately. */
export async function suspendUser(actorId: string, id: string) {
  if (id === actorId) throw conflict("CANNOT_SUSPEND_SELF", "ระงับบัญชีของตัวเองไม่ได้");
  return prisma.$transaction(
    async (tx) => {
      const u = await tx.user.findUnique({ where: { id }, select: { roles: true } });
      if (!u) throw userNotFound();
      if (u.roles.includes("admin") && (await otherActiveAdmins(tx, id)) === 0)
        throw conflict("LAST_ADMIN", "ต้องมีผู้ดูแลระบบอย่างน้อย 1 คน");
      await tx.session.deleteMany({ where: { userId: id } });
      return tx.user.update({ where: { id }, data: { status: "suspended" }, select });
    },
    { isolationLevel: "Serializable" },
  );
}

/** Recover = back to active. The password is not touched (legacy reset it to "admin", SEC-5). */
export async function recoverUser(id: string) {
  if (!(await prisma.user.findUnique({ where: { id }, select: { id: true } }))) throw userNotFound();
  return prisma.user.update({ where: { id }, data: { status: "active" }, select });
}

/** 16 chars from an alphabet without look-alikes (0/O, 1/l/I); ~93 bits. */
export function generatePassword(length = 16) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const out: string[] = [];
  // Rejection sampling keeps the distribution uniform (256 % 57 != 0).
  while (out.length < length) {
    for (const b of crypto.getRandomValues(new Uint8Array(length * 2))) {
      if (b < 256 - (256 % alphabet.length) && out.length < length) out.push(alphabet[b % alphabet.length]!);
    }
  }
  return out.join("");
}

/**
 * ADM-R6 fix: random one-time password, returned once and never stored in clear.
 * Ends the user's sessions and sets must_change_password, so the next sign-in goes straight to
 * the change-password page (accounts slice clears the flag).
 */
export async function resetPassword(actorId: string, id: string) {
  if (id === actorId) throw conflict("CANNOT_RESET_SELF", "รีเซ็ตรหัสผ่านของตัวเองไม่ได้ ใช้หน้าเปลี่ยนรหัสผ่านแทน");
  if (!(await prisma.user.findUnique({ where: { id }, select: { id: true } }))) throw userNotFound();
  const password = generatePassword();
  const hash = await hashPassword(password);
  await prisma.$transaction([
    // Google-only users get a credential account; they can then also sign in with username + password.
    prisma.account.upsert({
      where: { providerId_accountId: { providerId: "credential", accountId: id } },
      update: { password: hash },
      create: { providerId: "credential", accountId: id, userId: id, password: hash },
    }),
    prisma.session.deleteMany({ where: { userId: id } }),
    prisma.user.update({ where: { id }, data: { mustChangePassword: true } }),
  ]);
  return { password };
}
