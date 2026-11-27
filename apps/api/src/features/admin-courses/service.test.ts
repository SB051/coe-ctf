import { describe, expect, test } from "bun:test";
import { checkOrder, detectImageType, thresholdsFromTable, validateThresholds } from "./service";

describe("service helpers", () => {
  test("detectImageType by magic bytes", () => {
    expect(detectImageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))).toBe("image/png");
    expect(detectImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(detectImageType(new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 "))).toBe("image/webp");
    expect(detectImageType(new TextEncoder().encode("GIF89a......"))).toBeNull();
    expect(detectImageType(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
  });
  test("checkOrder needs the exact same id set", () => {
    expect(() => checkOrder(["a", "b"], ["b", "a"])).not.toThrow();
    expect(() => checkOrder(["a", "b"], ["a"])).toThrow();
    expect(() => checkOrder(["a", "b"], ["a", "a"])).toThrow();
    expect(() => checkOrder(["a", "b"], ["a", "c"])).toThrow();
  });
  test("level thresholds must strictly increase", () => {
    expect(validateThresholds([100, 200, 300])).toEqual({ "1": 100, "2": 200, "3": 300 });
    expect(() => validateThresholds([])).toThrow();
    expect(() => validateThresholds([100, 100])).toThrow();
    expect(() => validateThresholds([200, 100])).toThrow();
    expect(() => validateThresholds([0, 100])).toThrow();
    expect(() => validateThresholds([1.5])).toThrow();
  });
  test("thresholds read in numeric level order, not key order", () => {
    expect(thresholdsFromTable({ "10": 1000, "2": 200, "1": 100 })).toEqual([100, 200, 1000]);
    expect(thresholdsFromTable(null)).toEqual([]);
  });
});
