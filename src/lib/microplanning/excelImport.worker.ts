import * as XLSX from "xlsx";
import { buildImportReview } from "./excelImportMatch";

type ExcelImportWorkerRequest =
  | { kind: "parse"; buffer: ArrayBuffer }
  | {
      kind: "review";
      rows: unknown[][];
      headerRow: number;
      mapping: Record<number, string | null>;
      existing: any[];
    };

self.onmessage = ({ data }: MessageEvent<ExcelImportWorkerRequest>) => {
  try {
    if (data.kind === "parse") {
      const workbook = XLSX.read(data.buffer);
      if (!workbook.SheetNames.length) throw new Error("This workbook has no worksheets.");
      const sheets: Record<string, unknown[][]> = {};
      for (const name of workbook.SheetNames) {
        sheets[name] = XLSX.utils.sheet_to_json(workbook.Sheets[name]!, {
          header: 1,
          defval: "",
          raw: true,
        }) as unknown[][];
      }
      const best = workbook.SheetNames.reduce((a, b) =>
        (sheets[b]?.length || 0) > (sheets[a!]?.length || 0) ? b : a,
      workbook.SheetNames[0]);
      self.postMessage({ kind: "parsed", sheets, best });
      return;
    }

    const review = buildImportReview(data.rows, data.headerRow, data.mapping, data.existing);
    self.postMessage({ kind: "reviewed", review });
  } catch (error) {
    self.postMessage({
      kind: "error",
      message: error instanceof Error ? error.message : "The Excel file could not be processed.",
    });
  }
};
