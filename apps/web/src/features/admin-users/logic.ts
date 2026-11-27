import type { BadgeTone } from "@/components/ui";

export type Role = "admin" | "staff" | "user";
export type Status = "active" | "suspended" | "unregistered";

export const roleLabel: Record<Role, string> = { admin: "ผู้ดูแลระบบ", staff: "เจ้าหน้าที่", user: "ผู้ใช้" };
export const statusLabel: Record<Status, string> = { active: "ใช้งาน", suspended: "ถูกระงับ", unregistered: "ยังไม่ตั้งรหัสผ่าน" };
export const statusTone: Record<Status, BadgeTone> = { active: "accent", suspended: "danger", unregistered: "outline" };
export const roles = Object.keys(roleLabel) as Role[];
export const statuses = Object.keys(statusLabel) as Status[];

export type ListParams = { search?: string; status?: string; role?: string; organizationId?: string; page?: string };

/** Query for the API from the page's search params; unknown values are dropped instead of erroring. */
export function toQuery(p: ListParams) {
  const uuid = /^[0-9a-f-]{36}$/i;
  return {
    ...(p.search?.trim() && { search: p.search.trim().slice(0, 128) }),
    ...(statuses.includes(p.status as Status) && { status: p.status as Status }),
    ...(roles.includes(p.role as Role) && { role: p.role as Role }),
    ...(p.organizationId && uuid.test(p.organizationId) && { organizationId: p.organizationId }),
    page: Math.max(1, Math.floor(Number(p.page)) || 1),
  };
}

/** Page link that keeps every filter (legacy pagination dropped `status`, PAG-R3). */
export function listHref(p: ListParams, page: number) {
  const q: Record<string, string> = { ...toQuery(p), page: String(page) };
  if (page <= 1) delete q.page;
  const s = new URLSearchParams(q).toString();
  return s ? `/admin/accounts?${s}` : "/admin/accounts";
}

export type UserValues = {
  username: string;
  name: string;
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: string;
  organizationId: string;
  roles: Role[];
  password?: string;
  confirmPassword?: string;
};

/** Mirrors the API's TypeBox rules so the admin sees Thai field errors before submitting. */
export function validateUser(v: UserValues, create: boolean) {
  const e: Partial<Record<keyof UserValues, string>> = {};
  if (!/^[a-zA-Z0-9_.]{3,30}$/.test(v.username)) e.username = "ใช้ a-z, 0-9, _ หรือ . ยาว 3 ถึง 30 ตัว";
  if (!v.name.trim()) e.name = "กรอกชื่อที่แสดง";
  if (!v.firstName.trim()) e.firstName = "กรอกชื่อ";
  if (!v.lastName.trim()) e.lastName = "กรอกนามสกุล";
  if (v.firstName.length > 128 || v.lastName.length > 128) e[v.firstName.length > 128 ? "firstName" : "lastName"] = "ความยาวสูงสุดไม่เกิน 128 ตัวอักษร";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim())) e.email = "รูปแบบอีเมลไม่ถูกต้อง";
  if (v.phoneNumber && v.phoneNumber.length !== 10) e.phoneNumber = "หมายเลขโทรศัพท์ต้องมี 10 หลัก";
  else if (v.phoneNumber && !/^\d{10}$/.test(v.phoneNumber)) e.phoneNumber = "กรุณากรอกเฉพาะตัวเลข 10 หลักเท่านั้น";
  if (!v.roles.length) e.roles = "เลือกบทบาทอย่างน้อย 1 บทบาท";
  if (create) {
    if ((v.password ?? "").length < 8) e.password = "รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร";
    else if (v.password !== v.confirmPassword) e.confirmPassword = "รหัสผ่านไม่ตรงกัน";
  }
  return e;
}

/** API error code -> form field that should show the message. */
export const fieldForCode: Record<string, keyof UserValues> = {
  USERNAME_TAKEN: "username",
  EMAIL_TAKEN: "email",
  CANNOT_DEMOTE_SELF: "roles",
  LAST_ADMIN: "roles",
  INVALID_ORGANIZATION: "organizationId",
};

/** Eden puts the response body in `error.value`; pull our `{ error: { code, message } }` out of it. */
export function apiError(err: { value?: unknown } | null | undefined) {
  const body = (err?.value ?? {}) as { error?: { code?: string; message?: string } };
  return { code: body.error?.code ?? "", message: body.error?.message ?? "บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง" };
}
