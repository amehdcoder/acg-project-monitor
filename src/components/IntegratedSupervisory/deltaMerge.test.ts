import { describe, expect, it } from "vitest";
import { mergeDeltaRows } from "./deltaMerge";

describe("mergeDeltaRows", () => {
  it("adds new rows, replaces edits, keeps newest first and reuses held flat rows", () => {
    const prev = [{ _id: 1, _submission_time: "2026-01-02", a: "x" }, { _id: 2, _submission_time: "2026-01-01", a: "y" }];
    const heldFlat = [{ marker: "held1" }, { marker: "held2" }];
    const fresh = [{ _id: 3, _submission_time: "2026-01-03", a: "z" }, { _id: 2, _submission_time: "2026-01-01", a: "edited" }];
    const { results, flatResults } = mergeDeltaRows({ prevResults: prev, prevFlat: heldFlat, fresh, survey: [], reuseFlat: true });
    expect(results.map((r) => r._id)).toEqual([3, 1, 2]);
    expect(results[2].a).toBe("edited");
    expect(flatResults[1]).toBe(heldFlat[0]);
    expect(flatResults[2]).not.toBe(heldFlat[1]);
  });
});
