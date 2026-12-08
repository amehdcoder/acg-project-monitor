import { describe, it, expect } from "vitest";
import { safeRegexTest, REGEX_MAX_INPUT } from "./formFieldValidation";

describe("safeRegexTest", () => {
  it("checks normal patterns", () => {
    expect(safeRegexTest("^[0-9]{11}$", "08012345678")).toBe(true);
    expect(safeRegexTest("^[0-9]{11}$", "0801")).toBe(false);
  });
  it("skips risky or malformed patterns", () => {
    expect(safeRegexTest("^(a+)+$", "aaaa")).toBeNull();
    expect(safeRegexTest("([", "x")).toBeNull();
  });
  it("fails over-long answers without running the pattern", () => {
    expect(safeRegexTest(".*", "a".repeat(REGEX_MAX_INPUT + 1))).toBe(false);
  });
});
