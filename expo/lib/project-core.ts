// Which project the phone is working in. As in KoboCollect, one project is open at a time: Forms and Records show
// that project's forms, drafts, entries and records, and the person switches between the projects they belong to.
// Plain data, so the rules are testable.

export interface Project {
  id: string;
  name: string;
  recordsEnabled: boolean;
  recordsTitle: string | null;
}

/** The project to open: the one last chosen while the person still belongs to it, else the first by name. */
export function pickProject<P extends { id: string; name: string }>(projects: P[], chosenId: string | null): P | null {
  return projects.find((project) => project.id === chosenId) ?? [...projects].sort((a, b) => a.name.localeCompare(b.name))[0] ?? null;
}

/**
 * True when something kept on the phone belongs to the open project. An entry made before projects could be
 * switched carries no project: a form is matched by its project's name, and anything else is shown under every
 * project, so unsent work is never hidden.
 */
export function inProject(item: { projectId?: string | null | undefined; kind?: string; detail?: string | null }, project: { id: string; name: string } | null): boolean {
  if (!project) return true;
  if (item.projectId) return item.projectId === project.id;
  if ((item.kind === "form" || item.kind === "microplan" || item.kind === "special") && item.detail) return item.detail === project.name;
  return true;
}

/** One or two letters for a project's badge, as KoboCollect shows the first letter of a project's name. */
export function projectInitials(name: string): string {
  const words = name
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const first = words[0]?.[0] ?? "";
  const second = words.length > 1 ? (words[1]?.[0] ?? "") : "";
  return (first + second).toUpperCase() || "?";
}

/** The projects the phone knows: the person's member projects, and any whose forms are already on the phone. */
export function knownProjects(member: Project[], blanks: { projectId: string; projectName: string }[]): Project[] {
  const out = new Map<string, Project>(member.map((project) => [project.id, project]));
  for (const blank of blanks) {
    // A KoboToolbox form belongs to no project; it shows under every one.
    if (blank.projectId && !out.has(blank.projectId)) out.set(blank.projectId, { id: blank.projectId, name: blank.projectName, recordsEnabled: false, recordsTitle: null });
  }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name));
}
