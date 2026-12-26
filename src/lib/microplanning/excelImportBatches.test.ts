import { describe, it, expect } from "vitest";
import { buildImportBatches } from "./excelImportBatches";
const key = (n: number) => `excel:00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
describe("buildImportBatches", () => {
  it("splits 1,000 rows into 250-row batches and keeps stable keys", () => {
    const rows = Array.from({ length: 1000 }, (_, i) => ({ action: "create" as const, matchId: null, key: key(i), data: { lga: "A", project_id: "x", community_lat_override: 1 } }));
    const a = buildImportBatches(rows), b = buildImportBatches(rows);
    expect(a.map((x) => x.length)).toEqual([250, 250, 250, 250]);
    expect(a[0]![0]).toEqual({ lga: "A", idempotency_key: key(0) });
    expect(b[3]![249]!["idempotency_key"]).toBe(a[3]![249]!["idempotency_key"]);
  });
  it("sends matched rows by id without an import reference", () => {
    const r = buildImportBatches([{ action: "update", matchId: "id-1", key: key(1), data: { ward: "W" } }])[0]![0];
    expect(r).toEqual({ ward: "W", id: "id-1" });
  });
  it("rejects matched rows without an id", () => {
    expect(() => buildImportBatches([{ action: "update", matchId: null, key: key(1), data: {} }])).toThrow();
  });
});
