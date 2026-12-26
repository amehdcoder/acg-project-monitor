import { describe, expect, it, vi } from "vitest";
import { ExcelImportSaveError, saveExcelRowsInBatches } from "./excelImportSave";

const rows = (count: number) => Array.from({ length: count }, (_, index) => ({
  state: "Kano",
  community_name: `Community ${index}`,
  ...(index % 2 ? { id: `matched-${index}` } : { idempotency_key: `excel:reference-${index}` }),
}));

describe("large Excel import saving", () => {
  it("saves 1,000 rows in four confirmed batches", async () => {
    const writeBatch = vi.fn(async (batch: Record<string, unknown>[]) => ({
      processed: batch.length,
      created: batch.filter((row) => !row["id"]).length,
      updated: batch.filter((row) => row["id"]).length,
    }));
    const progress = vi.fn();
    const result = await saveExcelRowsInBatches({ rows: rows(1000), writeBatch, onProgress: progress });
    expect(writeBatch.mock.calls.map(([batch]) => batch.length)).toEqual([250, 250, 250, 250]);
    expect(result).toEqual({ savedRows: 1000, totalRows: 1000 });
    expect(progress).toHaveBeenLastCalledWith({ savedRows: 1000, totalRows: 1000 });
  });

  it("resumes after confirmed batches without sending them again", async () => {
    const input = rows(1000);
    const writeBatch = vi.fn(async (batch: Record<string, unknown>[]) => ({ processed: batch.length, created: 0, updated: batch.length }));
    await saveExcelRowsInBatches({ rows: input, writeBatch, startAt: 500 });
    expect(writeBatch).toHaveBeenCalledTimes(2);
    expect(writeBatch.mock.calls[0]![0][0]).toBe(input[500]);
  });

  it("retains the exact completed cursor when a later request fails", async () => {
    let call = 0;
    const error = await saveExcelRowsInBatches({
      rows: rows(600),
      writeBatch: async (batch) => {
        call += 1;
        if (call === 3) throw new Error("Connection lost");
        return { processed: batch.length, created: batch.length, updated: 0 };
      },
    }).catch((caught) => caught);
    expect(error).toBeInstanceOf(ExcelImportSaveError);
    expect(error.savedRows).toBe(500);
    expect(error.totalRows).toBe(600);
    expect(error.message).toBe("Connection lost");
  });

  it("rejects an incomplete server confirmation instead of skipping rows", async () => {
    const error = await saveExcelRowsInBatches({
      rows: rows(20),
      writeBatch: async (batch) => ({ processed: batch.length - 1, created: batch.length - 1, updated: 0 }),
    }).catch((caught) => caught);
    expect(error).toBeInstanceOf(ExcelImportSaveError);
    expect(error.savedRows).toBe(0);
    expect(error.message).toContain("did not confirm every row");
  });

  it("stops before another request when cancelled", async () => {
    const controller = new AbortController();
    const writeBatch = vi.fn(async (batch: Record<string, unknown>[]) => {
      controller.abort();
      return { processed: batch.length, created: batch.length, updated: 0 };
    });
    const error = await saveExcelRowsInBatches({ rows: rows(500), writeBatch, signal: controller.signal }).catch((caught) => caught);
    expect(writeBatch).toHaveBeenCalledTimes(1);
    expect(error.savedRows).toBe(250);
    expect((error.cause as DOMException).name).toBe("AbortError");
  });
});
