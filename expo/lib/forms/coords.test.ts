import { describe, expect, it } from "bun:test";

import { degrees, degreesText, typedPosition } from "./coords";

describe("latitude and longitude typed by hand", () => {
  it("keeps a pair of valid decimal degrees", () => {
    expect(typedPosition("12.002179", "8.591956")).toEqual({ lat: 12.002179, lng: 8.591956, accuracy: null, source: "typed" });
    expect(typedPosition(" -33.9 ", "18,42")).toEqual({ lat: -33.9, lng: 18.42, accuracy: null, source: "typed" });
    expect(typedPosition("0", "0")?.lat).toBe(0);
  });

  it("needs both boxes", () => {
    expect(typedPosition("12.0", "")).toBeNull();
    expect(typedPosition("", "8.5")).toBeNull();
  });

  it("refuses values outside the globe and anything that is not a number", () => {
    expect(typedPosition("90.0001", "8.5")).toBeNull();
    expect(typedPosition("12", "180.5")).toBeNull();
    expect(typedPosition("12N", "8.5")).toBeNull();
    expect(degrees("1e2", 180)).toBeNull();
    expect(degrees("-", 90)).toBeNull();
    expect(degrees("90", 90)).toBe(90);
  });

  it("shows a kept number without trailing noise", () => {
    expect(degreesText(12.0021789999)).toBe("12.002179");
    expect(degreesText(8.5)).toBe("8.5");
  });
});
