import { describe, expect, test } from "bun:test";
import { errorMessage, imageProblem, moveItem, thresholdProblem } from "./logic";

describe("admin-courses logic", () => {
  test("moveItem", () => {
    expect(moveItem(["a", "b", "c"], 1, 0)).toEqual(["b", "a", "c"]);
    expect(moveItem(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);
    expect(moveItem(["a", "b"], 0, -1)).toEqual(["a", "b"]); // move first up: nothing changes
    expect(moveItem(["a", "b"], 1, 2)).toEqual(["a", "b"]);
  });
  test("errorMessage", () => {
    expect(errorMessage({ value: { error: { message: "ผิด" } } })).toBe("ผิด");
    expect(errorMessage(null, "x")).toBe("x");
  });
  test("imageProblem", () => {
    expect(imageProblem(new File(["x"], "a.png", { type: "image/png" }))).toBeNull();
    expect(imageProblem(new File(["x"], "a.gif", { type: "image/gif" }))).not.toBeNull();
    expect(imageProblem(null)).toBeNull();
  });
  test("thresholdProblem", () => {
    expect(thresholdProblem([100, 200])).toBeNull();
    expect(thresholdProblem([100, 100])).toContain("ระดับ 2");
    expect(thresholdProblem([])).not.toBeNull();
  });
});
