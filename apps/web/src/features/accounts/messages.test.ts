import { describe, expect, test } from "bun:test";
import { authMessage, avatarFileError, readApiError, validateRegister } from "./messages";

describe("accounts messages", () => {
  test("Google callback codes map to Thai, case-insensitively", () => {
    expect(authMessage("account_not_linked")).toContain("เชื่อม Google ที่หน้าโปรไฟล์");
    expect(authMessage("email_doesn't_match")).toContain("ต้องตรงกับอีเมล");
    expect(authMessage("GOOGLE_EMAIL_NOT_VERIFIED")).toContain("ยังไม่ได้ยืนยัน");
    expect(authMessage("unable_to_create_session")).toBe("บัญชีถูกระงับ กรุณาติดต่อผู้ดูแลระบบ");
    expect(authMessage("something_else")).toBe("เข้าสู่ระบบไม่สำเร็จ ลองใหม่อีกครั้ง");
  });

  test("readApiError reads field errors and ignores TypeBox detail arrays", () => {
    const body = { error: { code: "VALIDATION", message: "x", details: { fields: { name: "ซ้ำ" } } } };
    expect(readApiError({ value: body }).fields).toEqual({ name: "ซ้ำ" });
    expect(readApiError({ value: { error: { code: "VALIDATION", message: "y", details: [{}] } } }).fields).toEqual({});
    expect(readApiError(null).message).toBe("บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง");
  });

  test("avatar pre-check", () => {
    expect(avatarFileError({ size: 10, type: "image/gif" })).toBe("ใช้ได้เฉพาะรูป PNG, JPEG หรือ WebP");
    expect(avatarFileError({ size: 3 * 1024 * 1024, type: "image/png" })).toBe("รูปต้องมีขนาดไม่เกิน 2 MB");
    expect(avatarFileError({ size: 10, type: "image/webp" })).toBeNull();
  });

  test("ACC-T4 register: confirm must match, display name required", () => {
    const ok = { name: "neo", firstName: "a", lastName: "b", username: "neo_1", email: "n@x.co", password: "password1", confirm: "password1" };
    expect(validateRegister(ok)).toEqual({});
    expect(validateRegister({ ...ok, confirm: "password2" }).confirm).toBe("รหัสผ่านทั้งสองช่องไม่ตรงกัน");
    expect(validateRegister({ ...ok, name: "" }).name).toBe("กรอกชื่อที่แสดง");
  });
});
