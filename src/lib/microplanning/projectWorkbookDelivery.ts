import type { ProjectDataMeta, ProjectDataRow } from './projectDataExcel';

export const PROJECT_WORKBOOK_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export interface PreparedProjectWorkbook { blob: Blob; fileName: string }

/** Content equality, not array identity; include the account and every exported value. */
export function projectWorkbookSnapshot(userId: string, entries: ProjectDataRow[], meta: ProjectDataMeta) {
  return JSON.stringify([userId, meta, entries]);
}

export function projectWorkbookFileName(project: string, now = new Date()) {
  const slug = project.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'Project';
  return `NTD-Microplan-Complete-Data-${slug}-${now.toISOString().slice(0, 10)}.xlsx`;
}

/** Invoke directly from a click. File sharing opens Save to Files on supported phones. */
export async function deliverProjectWorkbook({ blob, fileName }: PreparedProjectWorkbook): Promise<'shared' | 'download' | 'cancelled'> {
  if (!blob.size) throw new Error('The Excel file is empty. Please prepare it again.');
  const file = new File([blob], fileName, { type: blob.type });
  if (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] }) && navigator.share) {
    try {
      await navigator.share({ files: [file], title: fileName });
      return 'shared';
    } catch (error) {
      if (error && typeof error === 'object' && 'name' in error && error.name === 'AbortError') return 'cancelled';
      throw new Error('File sharing could not open. Use Open Excel instead.');
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = fileName;
  document.body.appendChild(link);
  link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return 'download';
}