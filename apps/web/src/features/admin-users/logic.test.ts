import { describe, expect, test } from "bun:test";
import { apiError, listHref, toQuery, validateUser, type UserValues } from "./logic";

const valid: UserValues = {
  username: "alice_1", name: "อลิซ", firstName: "อลิซ", lastName: "ใจดี", email: "a@x.com",
  phoneNumber: "", organizationId: "", roles: ["user"], password: "password123", confirmPassword: "password123",
};

describe("toQuery / listHref", () => {
  test("drops garbage and clamps page (BUG-5)", () => {
    expect(toQuery({ page: "-3", status: "disactive", role: "root", organizationId: "x", search: "  " })).toEqual({ page: 1 });
    expect(toQuery({ page: "2.7", status: "suspended" })).toEqual({ page: 2, status: "suspended" });
  });
  test("page links keep every filter (PAG-R3)", () => {
    expect(listHref({ search: "081", status: "active", role: "admin", page: "4" }, 2)).toBe("/admin/accounts?search=081&status=active&role=admin&page=2");
    expect(listHref({}, 1)).toBe("/admin/accounts");
  });
});

describe("validateUser", () => {
  test("valid create has no errors", () => expect(validateUser(valid, true)).toEqual({}));
  test("ACC-T15 phone messages", () => {
    expect(validateUser({ ...valid, phoneNumber: "08123" }, true).phoneNumber).toBe("หมายเลขโทรศัพท์ต้องมี 10 หลัก");
    expect(validateUser({ ...valid, phoneNumber: "08x2345678" }, true).phoneNumber).toBe("กรุณากรอกเฉพาะตัวเลข 10 หลักเท่านั้น");
  });
  test("create needs a matching password; edit ignores it", () => {
    expect(validateUser({ ...valid, password: "" }, true).password).toBeDefined();
    expect(validateUser({ ...valid, confirmPassword: "x" }, true).confirmPassword).toBe("รหัสผ่านไม่ตรงกัน");
    expect(validateUser({ ...valid, password: "" }, false)).toEqual({});
  });
  test("roles required, username format", () => {
    expect(validateUser({ ...valid, roles: [] }, false).roles).toBeDefined();
    expect(validateUser({ ...valid, username: "a b" }, false).username).toBeDefined();
  });
});

test("apiError reads the error contract", () => {
  expect(apiError({ value: { error: { code: "EMAIL_TAKEN", message: "m" } } })).toEqual({ code: "EMAIL_TAKEN", message: "m" });
  expect(apiError(null).code).toBe("");
});
