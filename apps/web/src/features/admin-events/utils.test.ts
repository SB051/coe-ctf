import { describe, expect, test } from "bun:test";
import { defaultEventDates, fromInput, problemOf, toInput } from "./utils";

describe("Bangkok datetime-local round trip", () => {
  test("input is Bangkok wall time", () => {
    expect(fromInput("2026-11-26T14:00").toISOString()).toBe("2026-11-26T07:00:00.000Z");
    expect(toInput("2026-11-26T07:00:00.000Z")).toBe("2026-11-26T14:00");
    expect(toInput(fromInput("2027-01-01T00:05"))).toBe("2027-01-01T00:05");
  });
});

describe("T-43 create-event defaults", () => {
  test("publish today..+7d, register now..+30min, competition today..tomorrow (Bangkok)", () => {
    const d = defaultEventDates(new Date("2026-11-26T16:30:45Z")); // 23:30:45 in Bangkok
    expect(toInput(d.publishStartedAt)).toBe("2026-11-26T00:00");
    expect(toInput(d.publishEndedAt)).toBe("2026-12-03T00:00");
    expect(toInput(d.registerStartedAt)).toBe("2026-11-26T23:30");
    expect(toInput(d.registerEndedAt)).toBe("2026-11-27T00:00");
    expect(toInput(d.startedAt)).toBe("2026-11-26T00:00");
    expect(toInput(d.endedAt)).toBe("2026-11-27T00:00");
  });
});

test("problemOf reads field errors and falls back to a Thai message", () => {
  const p = problemOf({ value: { error: { code: "VALIDATION", message: "x", details: { fields: { endedAt: "y" }, index: 1 } } } });
  expect(p).toEqual({ code: "VALIDATION", message: "x", fields: { endedAt: "y" }, index: 1 });
  expect(problemOf(null).message).toContain("ลองใหม่");
});
