// Joining a project without an account, as plain rules: reading the project's QR code, what a valid collector name
// is, and what the phone shows for the project it joined. Mirrors the web (`src/lib/microplanning/projectQr.ts`,
// `collectionRules.ts`). Kept apart from storage and the network so the rules are testable.

const CODE = /^[A-Z0-9-]{4,64}$/i;

/**
 * The project code, and the PIN when the QR carries one, from what a scan read. A project QR is the web's join
 * address (`https://…/join?code=…&pin=…`); a bare code is accepted too. The address is only read, never opened.
 */
export function parseProjectQr(text: string): { code: string; pin?: string } | null {
  const value = text.trim();
  const link = /^https?:\/\/[^/?#\s]+\/join\/?\?([^#\s]*)/i.exec(value);
  if (!link) return /^https?:/i.test(value) ? null : CODE.test(value) ? { code: value.toUpperCase() } : null;
  const fields = new Map<string, string>();
  for (const part of (link[1] ?? "").split("&")) {
    const at = part.indexOf("=");
    if (at < 1) continue;
    try {
      const name = decodeURIComponent(part.slice(0, at));
      if (!fields.has(name)) fields.set(name, decodeURIComponent(part.slice(at + 1).replace(/\+/g, " ")));
    } catch {
      return null;
    }
  }
  const code = (fields.get("code") ?? "").trim().toUpperCase();
  if (!CODE.test(code)) return null;
  const pin = fields.get("pin");
  return pin ? { code, pin } : { code };
}

export const collectorNameValid = (name: string): boolean => !!name.trim() && name.trim().length <= 120;

/** What a joined phone's saved work is kept under: joining the same project again finds it. */
export const deviceAccountId = (projectId: string): string => `device:${projectId.toLowerCase()}`;
export const isDeviceAccount = (account: string): boolean => account.startsWith("device:");

interface Workspace {
  project: { id: string; name: string };
  label: string;
  forms: unknown[];
  microplan: unknown | null;
}

/** The joined project in the shape the app's home is read in: one project, forms only, no beneficiary records. */
export function homeOf(workspace: Workspace) {
  return {
    user: { name: workspace.label, email: null, active: true, approved: true },
    projects: [{ id: workspace.project.id, name: workspace.project.name, formCount: workspace.forms.length + (workspace.microplan ? 1 : 0), recordsEnabled: false, recordsTitle: null }],
  };
}

/** What stops the join form being sent, or null. */
export function joinFormProblem(code: string, label: string): string | null {
  if (!code.trim()) return "Enter the project code, or scan the project QR code.";
  if (!CODE.test(code.trim().replace(/\s+/g, ""))) return "A project code has letters and numbers only, at least four of them.";
  if (!collectorNameValid(label)) return "Enter a name for this collector or phone. It is saved with every entry sent.";
  return null;
}
