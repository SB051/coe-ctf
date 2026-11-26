import { describe, expect, test } from "bun:test";
import { traceLevels } from "@/components/ui/trace";
import { formatDateTime } from "./format";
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

describe("traceLevels", () => {
  test("register window is half level, competition is full level", () => {
    const pts = traceLevels(
      { registerStart: 10, registerEnd: 50, start: 40, end: 80 },
      { from: 0, to: 100 },
    );
    expect(pts).toEqual([
      [0, 0], [0.1, 0.5], [0.4, 1], [0.8, 0], [1, 0],
    ]);
  });
});

test("Thai date uses Buddhist year", () => {
  expect(formatDateTime("2026-11-26T07:00:00Z")).toContain("2569");
});
