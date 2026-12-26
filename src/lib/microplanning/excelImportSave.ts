export const EXCEL_IMPORT_BATCH_SIZE = 250;

export interface ExcelImportBatchResult {
  processed: number;
  created: number;
  updated: number;
}

export interface ExcelImportProgress {
  savedRows: number;
  totalRows: number;
}

export class ExcelImportSaveError extends Error {
  readonly savedRows: number;
  readonly totalRows: number;
  override readonly cause?: unknown;

  constructor(message: string, savedRows: number, totalRows: number, cause?: unknown) {
    super(message);
    this.name = "ExcelImportSaveError";
    this.savedRows = savedRows;
    this.totalRows = totalRows;
    this.cause = cause;
  }
}

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException("The import was cancelled.", "AbortError");
}

/**
 * Saves reviewed rows in confirmed, retryable batches. The caller retains the
 * returned cursor and reuses the same create references after uncertain errors.
 */
export async function saveExcelRowsInBatches({
  rows,
  writeBatch,
  startAt = 0,
  batchSize = EXCEL_IMPORT_BATCH_SIZE,
  onProgress,
  signal,
}: {
  rows: Record<string, unknown>[];
  writeBatch: (batch: Record<string, unknown>[], signal?: AbortSignal) => Promise<ExcelImportBatchResult>;
  startAt?: number | undefined;
  batchSize?: number | undefined;
  onProgress?: ((progress: ExcelImportProgress) => void) | undefined;
  signal?: AbortSignal | undefined;
}): Promise<ExcelImportProgress> {
  if (!Number.isInteger(startAt) || startAt < 0 || startAt > rows.length) {
    throw new Error("The saved import position is invalid. Review the file again.");
  }
  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > EXCEL_IMPORT_BATCH_SIZE) {
    throw new Error(`Import batches must contain 1 to ${EXCEL_IMPORT_BATCH_SIZE} rows.`);
  }

  let savedRows = startAt;
  onProgress?.({ savedRows, totalRows: rows.length });
  try {
    while (savedRows < rows.length) {
      throwIfAborted(signal);
      const batch = rows.slice(savedRows, savedRows + batchSize);
      const result = await writeBatch(batch, signal);
      if (!result || result.processed !== batch.length) {
        throw new Error("The server did not confirm every row in this batch. Retry before changing the file.");
      }
      savedRows += batch.length;
      onProgress?.({ savedRows, totalRows: rows.length });
    }
    return { savedRows, totalRows: rows.length };
  } catch (error) {
    if (error instanceof ExcelImportSaveError) throw error;
    throw new ExcelImportSaveError(
      error instanceof Error ? error.message : "The import could not be saved.",
      savedRows,
      rows.length,
      error,
    );
  }
}
