import { describe, expect, test } from "bun:test";
import { formatDateTime, spanPercent } from "./format";
import { safeNext } from "./redirect";

describe("safeNext", () => {
  test("keeps relative paths, rejects open redirects", () => {
    expect(safeNext("/admin/events", "/home")).toBe("/admin/events");
    expect(safeNext("//evil.com", "/home")).toBe("/home");
    expect(safeNext("https://evil.com", "/home")).toBe("/home");
    expect(safeNext("/\\evil.com", "/home")).toBe("/home");
    expect(safeNext(null, "/home")).toBe("/home");
  });
});

describe("spanPercent", () => {
  test("clips to the window and drops spans outside it", () => {
    expect(spanPercent(10, 50, { from: 0, to: 100 })).toEqual({ left: 10, width: 40 });
    expect(spanPercent(-20, 30, { from: 0, to: 100 })).toEqual({ left: 0, width: 30 });
    expect(spanPercent(90, 200, { from: 0, to: 100 })).toEqual({ left: 90, width: 10 });
    expect(spanPercent(120, 200, { from: 0, to: 100 })).toBeNull();
  });
});

test("Thai date uses Buddhist year", () => {
  expect(formatDateTime("2026-11-26T07:00:00Z")).toContain("2569");
});
