import { describe, expect, it } from "vitest";
import { clusterByGrid } from "./presentationClusters";

describe("checklist GPS presentation clusters", () => {
  it("keeps every household count while combining nearby points", () => {
    const rows = [
      { id: 1, lat: 12.0001, long: 8.0001 },
      { id: 2, lat: 12.0002, long: 8.0002 },
      { id: 3, lat: 13.1, long: 9.1 },
    ];
    const clusters = clusterByGrid(rows, (r) => r, 0.02);
    expect(clusters).toHaveLength(2);
    expect(clusters.reduce((sum, cluster) => sum + cluster.count, 0)).toBe(rows.length);
    expect(clusters.find((cluster) => cluster.count === 2)?.rows.map((r) => r.id)).toEqual([1, 2]);
  });

  it("uses the mean position and rejects an invalid grid size", () => {
    const [cluster] = clusterByGrid(
      [{ lat: 10.1, long: 8.1 }, { lat: 10.2, long: 8.2 }],
      (r) => r,
      1,
    );
    expect(cluster!.lat).toBeCloseTo(10.15);
    expect(cluster!.long).toBeCloseTo(8.15);
    expect(() => clusterByGrid([], (r: { lat: number; long: number }) => r, 0)).toThrow();
  });
});
