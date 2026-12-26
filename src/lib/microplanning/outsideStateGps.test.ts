import { describe, expect, it } from "vitest";
import { findOutsideStateRecords, parseCorrection } from "./outsideStateGps";
import { rowExcluded, exKeyRecord } from "./geoExclusions";

const sq = (x0: number, x1: number) => ({ type: "Polygon", coordinates: [[[x0, 10], [x1, 10], [x1, 11], [x0, 11], [x0, 10]]] });
const states = [{ properties: { state: "Kano" }, geometry: sq(8, 9) }, { properties: { state: "Jigawa" }, geometry: sq(9, 10) }];

describe("outside-State GPS review", () => {
  it("lists only records whose GPS falls outside the recorded State and names the State it falls in", () => {
    const rows = [
      { id: "a", state: "Kano", community_latitude: 10.5, community_longitude: 8.5 },
      { id: "b", state: "Kano State", community_latitude: 10.5, community_longitude: 9.5 },
      { id: "c", state: "Kano", community_latitude: 12.5, community_longitude: 8.5 },
      { id: "d", state: "Kano" },
    ];
    const out = findOutsideStateRecords(rows, states);
    expect(out.map((o) => o.entry.id)).toEqual(["b", "c"]);
    expect(out[0]!.foundState).toBe("Jigawa");
    expect(out[1]!.foundState).toBeNull();
  });
  it("a correction inside the State clears the record", () => {
    const rows = [{ id: "b", state: "Kano", community_latitude: 10.5, community_longitude: 9.5, community_lat_override: 10.5, community_lng_override: 8.5 }];
    expect(findOutsideStateRecords(rows, states)).toHaveLength(0);
  });
  it("rejects invalid corrections", () => {
    expect(parseCorrection("10.5", "8.5")).toEqual([10.5, 8.5]);
    expect(parseCorrection("0", "0")).toBeNull();
    expect(parseCorrection("95", "8")).toBeNull();
    expect(parseCorrection("", "8")).toBeNull();
  });
  it("an excluded record is dropped by its id", () => {
    expect(rowExcluded(new Set([exKeyRecord("b")]), { id: "b", state: "Kano", lga: "X" })).toBe(true);
    expect(rowExcluded(new Set([exKeyRecord("b")]), { id: "a", state: "Kano", lga: "X" })).toBe(false);
  });
});
