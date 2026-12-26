import { describe, expect, it } from "vitest";
import { buildLandblocks } from "./landblocks";

const sq = (x0: number, x1: number) => ({ type: "Polygon", coordinates: [[[x0, 0], [x1, 0], [x1, 1], [x0, 1], [x0, 0]]] });

describe("LGA-confined landblocks", () => {
  it("never lets a block cross into the neighbouring LGA", () => {
    const state = [sq(0, 2)];
    const lgas = [sq(0, 1), sq(1, 2)];
    const blocks = buildLandblocks([{ lat: 0.5, lng: 0.99, pop: 10 }, { lat: 0.5, lng: 1.5, pop: 10 }], state, 5, lgas);
    expect(blocks).toHaveLength(2);
    const xs = (i: number) => blocks.find((b) => b.index === i)!.rings.flat(2).map((p) => p[0]);
    expect(Math.max(...xs(0))).toBeLessThanOrEqual(1 + 1e-9);
    expect(Math.min(...xs(1))).toBeGreaterThanOrEqual(1 - 1e-9);
  });

  it("keeps a GPS point just outside its LGA line inside the nearest LGA", () => {
    const state = [sq(0, 3)];
    const lgas = [sq(0, 1), sq(1.001, 2)];
    // Point sits in the sliver gap, nearer the first LGA.
    const blocks = buildLandblocks([{ lat: 0.5, lng: 1.0003, pop: 10 }], state, 5, lgas);
    expect(blocks).toHaveLength(1);
    expect(Math.max(...blocks[0]!.rings.flat(2).map((p) => p[0]))).toBeLessThanOrEqual(1 + 1e-9);
  });
});
