import { buildProjectDataWorkbook, type ProjectDataMeta, type ProjectDataRow } from './projectDataExcel';
import { projectWorkbookFileName } from './projectWorkbookDelivery';

self.onmessage = async ({ data }: MessageEvent<{ entries: ProjectDataRow[]; meta: ProjectDataMeta }>) => {
  try {
    self.postMessage({ kind: 'progress', stage: 'Preparing records' });
    const workbook = buildProjectDataWorkbook(data.entries, data.meta);
    self.postMessage({ kind: 'progress', stage: 'Writing Excel file' });
    const bytes = new Uint8Array(await workbook.xlsx.writeBuffer());
    self.postMessage({ kind: 'workbook', buffer: bytes.buffer, fileName: projectWorkbookFileName(data.meta.project) }, { transfer: [bytes.buffer] });
  } catch (error) {
    self.postMessage({ kind: 'error', message: error instanceof Error ? error.message : 'Excel could not be prepared. Please try again.' });
  }
};