// Pure helpers shared by the accounts forms (tested in messages.test.ts).

/** Better Auth error codes (sign-in, sign-up, Google callback `?error=`) -> Thai copy. */
const authErrors: Record<string, string> = {
  INVALID_USERNAME_OR_PASSWORD: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง ลองใหม่อีกครั้ง",
  INVALID_EMAIL_OR_PASSWORD: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง ลองใหม่อีกครั้ง",
  USERNAME_IS_ALREADY_TAKEN: "ชื่อผู้ใช้นี้มีคนใช้แล้ว เลือกชื่ออื่น",
  USERNAME_TOO_SHORT: "ชื่อผู้ใช้ต้องยาว 3 ถึง 30 ตัว",
  USERNAME_TOO_LONG: "ชื่อผู้ใช้ต้องยาว 3 ถึง 30 ตัว",
  INVALID_USERNAME: "ชื่อผู้ใช้ใช้ได้เฉพาะ a-z, 0-9, _ และ .",
  USER_ALREADY_EXISTS: "อีเมลนี้สมัครไว้แล้ว เข้าสู่ระบบแทน",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "อีเมลนี้สมัครไว้แล้ว เข้าสู่ระบบแทน",
  DISPLAY_NAME_TAKEN: "ชื่อที่แสดงนี้มีคนใช้แล้ว เลือกชื่ออื่น",
  PASSWORD_TOO_SHORT: "รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร",
  INVALID_EMAIL: "รูปแบบอีเมลไม่ถูกต้อง",
  // session.create.before hook refused: suspended / unregistered account
  FAILED_TO_CREATE_SESSION: "บัญชีถูกระงับ กรุณาติดต่อผู้ดูแลระบบ",
  UNABLE_TO_CREATE_SESSION: "บัญชีถูกระงับ กรุณาติดต่อผู้ดูแลระบบ",
  // Google callback
  GOOGLE_EMAIL_NOT_VERIFIED: "อีเมล Google นี้ยังไม่ได้ยืนยัน ยืนยันอีเมลกับ Google ก่อน หรือสมัครด้วยชื่อผู้ใช้และรหัสผ่าน",
  // Google never links itself to an existing account (owner decision): password first, then link from the profile.
  ACCOUNT_NOT_LINKED: "อีเมลนี้มีบัญชีอยู่แล้ว เข้าสู่ระบบด้วยชื่อผู้ใช้และรหัสผ่านก่อน แล้วเชื่อม Google ที่หน้าโปรไฟล์",
  // Linking Google from the profile
  UNABLE_TO_LINK_ACCOUNT: "เชื่อมบัญชี Google ไม่สำเร็จ ตรวจสอบว่าอีเมล Google ยืนยันแล้ว แล้วลองใหม่",
  "EMAIL_DOESN'T_MATCH": "อีเมลของบัญชี Google ต้องตรงกับอีเมลของบัญชีนี้",
  EMAIL_DOES_NOT_MATCH: "อีเมลของบัญชี Google ต้องตรงกับอีเมลของบัญชีนี้",
  ACCOUNT_ALREADY_LINKED_TO_DIFFERENT_USER: "บัญชี Google นี้เชื่อมกับผู้ใช้อื่นอยู่แล้ว",
  ACCESS_DENIED: "ยกเลิกการเข้าสู่ระบบด้วย Google แล้ว",
};

export function authMessage(code: string | null | undefined, fallback = "เข้าสู่ระบบไม่สำเร็จ ลองใหม่อีกครั้ง") {
  return (code && authErrors[code.toUpperCase()]) || fallback;
}

type ApiErrorBody = { error?: { code?: string; message?: string; details?: { fields?: Record<string, string> } } };

/** Read our API error contract from an Eden `error`. */
export function readApiError(e: { value?: unknown } | null | undefined, fallback = "บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง") {
  const v = (e?.value ?? null) as ApiErrorBody | null;
  const fields = v?.error?.details && !Array.isArray(v.error.details) ? (v.error.details.fields ?? {}) : {};
  return { code: v?.error?.code, message: v?.error?.message ?? fallback, fields };
}

export const AVATAR_TYPES = ["image/png", "image/jpeg", "image/webp"];
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;

/** Quick client-side check before upload; the API re-checks the actual bytes. */
export function avatarFileError(f: { size: number; type: string }): string | null {
  if (!AVATAR_TYPES.includes(f.type)) return "ใช้ได้เฉพาะรูป PNG, JPEG หรือ WebP";
  if (f.size > AVATAR_MAX_BYTES) return "รูปต้องมีขนาดไม่เกิน 2 MB";
  return null;
}

type RegisterErrors = Partial<Record<"name" | "firstName" | "lastName" | "username" | "email" | "password" | "confirm", string>>;

export function validateRegister(v: Record<string, string | undefined>): RegisterErrors {
  const e: RegisterErrors = {};
  if (!v.name) e.name = "กรอกชื่อที่แสดง";
  else if (v.name.length > 255) e.name = "ชื่อที่แสดงยาวได้ไม่เกิน 255 ตัวอักษร";
  if (!v.firstName) e.firstName = "กรอกชื่อ";
  if (!v.lastName) e.lastName = "กรอกนามสกุล";
  if (!/^[a-zA-Z0-9_.]{3,30}$/.test(v.username ?? "")) e.username = "ใช้ a-z, 0-9, _ หรือ . ยาว 3 ถึง 30 ตัว";
  if (!/^\S+@\S+\.\S+$/.test(v.email ?? "")) e.email = "รูปแบบอีเมลไม่ถูกต้อง";
  if ((v.password ?? "").length < 8) e.password = "รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร";
  if (v.confirm !== v.password) e.confirm = "รหัสผ่านทั้งสองช่องไม่ตรงกัน";
  return e;
}
