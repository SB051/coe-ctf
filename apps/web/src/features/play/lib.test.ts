import { describe, expect, test } from "bun:test";
import { byCategory, countdown, errorMessage, eventStatus } from "./lib";

describe("play lib", () => {
  test("countdown", () => {
    expect(countdown(-1)).toBeNull();
    expect(countdown(3_723_000)).toBe("01:02:03");
    expect(countdown(86_400_000 + 5_000)).toBe("1 วัน 00:00:05");
  });
  test("eventStatus prefers running over registration", () => {
    expect(eventStatus({ registrationOpen: true, started: true, running: true, ended: false }).label).toBe("กำลังแข่ง");
    expect(eventStatus({ registrationOpen: true, started: false, running: false, ended: false }).label).toBe("เปิดรับสมัคร");
    expect(eventStatus({ registrationOpen: false, started: true, running: false, ended: true }).label).toBe("จบแล้ว");
  });
  test("byCategory keeps channel index of the full category list", () => {
    const g = byCategory(["Crypto", "Web"], [{ category: "Web", n: 1 }]);
    expect(g).toEqual([{ name: "Web", index: 1, items: [{ category: "Web", n: 1 }] }]);
  });
  test("errorMessage reads the API error contract", () => {
    expect(errorMessage({ value: { error: { code: "X", message: "ผิด" } } })).toBe("ผิด");
    expect(errorMessage(null)).toBe("ระบบขัดข้อง ลองใหม่อีกครั้ง");
  });
});
