// Which forms are on this phone, compared with what the server offers. Plain data, so the rule is testable.

export interface BlankForm {
  id: string;
  name: string;
  projectId: string;
  projectName: string;
  questionCount: number;
  /** The form's version on the server when it was downloaded. */
  updatedAt: string;
  downloadedAt: string;
}

export type DownloadState = "new" | "updated" | "current";

/** New: not on this phone. Updated: the server's copy changed since the download. Current: nothing to fetch. */
export function downloadState(server: { id: string; updatedAt: string }, blanks: BlankForm[]): DownloadState {
  const mine = blanks.find((blank) => blank.id === server.id);
  if (!mine) return "new";
  return new Date(server.updatedAt).getTime() > new Date(mine.updatedAt).getTime() ? "updated" : "current";
}

export function withBlank(blanks: BlankForm[], blank: BlankForm): BlankForm[] {
  return [...blanks.filter((item) => item.id !== blank.id), blank].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}
