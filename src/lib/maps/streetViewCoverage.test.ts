import { describe, expect, it } from "vitest";
import { streetViewCoverageSearches } from "./streetViewCoverage";

describe("original Pegman coverage", () => {
  it("restores progressively wider official imagery searches instead of stopping at 50m", () => {
    expect(streetViewCoverageSearches().filter(([, source]) => source === "google").map(([radius]) => radius)).toEqual([100, 500, 1000, 5000, 25000]);
  });
  it("retains contributed coverage after official imagery is unavailable", () => {
    expect(streetViewCoverageSearches().slice(5)).toEqual([[1000, "default"], [5000, "default"], [25000, "default"]]);
  });
});