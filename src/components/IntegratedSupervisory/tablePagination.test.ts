import { describe, expect, it } from "vitest";
import { tablePageCount, tablePageSlice } from "./tablePagination";

describe("checklist table pagination", () => {
  it("renders only 100 of 11,220 visits while retaining every page", () => {
    const rows = Array.from({ length: 11_220 }, (_, i) => i + 1);
    expect(tablePageCount(rows.length)).toBe(113);
    expect(tablePageSlice(rows, 1)).toHaveLength(100);
    expect(tablePageSlice(rows, 113)).toEqual(Array.from({ length: 20 }, (_, i) => 11_201 + i));
  });

  it("clamps stale and invalid pages to a real page", () => {
    expect(tablePageSlice([1, 2, 3], 99, 2)).toEqual([3]);
    expect(tablePageSlice([1, 2, 3], 0, 2)).toEqual([1, 2]);
  });
});
