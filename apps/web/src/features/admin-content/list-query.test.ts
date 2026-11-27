import { describe, expect, test } from "bun:test";
import { apiMessage, formatSize, pageCount, pageHref } from "./list-query";

describe("admin list helpers", () => {
  test("pageHref keeps filters and drops empty ones", () => {
    expect(pageHref("/admin/categories", { name: "we", status: "deleted", page: "4" }, 2)).toBe("/admin/categories?name=we&status=deleted&page=2");
    expect(pageHref("/admin/categories", { name: "", status: undefined }, 1)).toBe("/admin/categories");
  });
  test("pageCount", () => {
    expect(pageCount(0, 20)).toBe(1);
    expect(pageCount(45, 20)).toBe(3);
  });
  test("apiMessage reads the error contract", () => {
    expect(apiMessage({ status: 409, value: { error: { code: "X", message: "ซ้ำ" } } })).toBe("ซ้ำ");
    expect(apiMessage(null, "fallback")).toBe("fallback");
  });
  test("formatSize", () => {
    expect(formatSize(1536)).toBe("1.50 KB");
  });
});
