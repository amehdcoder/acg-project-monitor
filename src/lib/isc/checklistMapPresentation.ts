import { resolveChecklistValue } from "@/components/IntegratedSupervisory/checklistSchema";
import { escapeHtmlText } from "@/lib/security/escapeHtml";

export type ChecklistMapAttention = "not-started" | "halted" | "not-offered";
export type ChecklistRow = Record<string, unknown>;

const text = (value: unknown) => String(value ?? "").trim();
const label = (field: string, value: unknown) => text(resolveChecklistValue(field, value) || value);

export function statusAttention(value: unknown): ChecklistMapAttention | undefined {
  const status = text(value);
  if (/halt|stopp|suspend|paus/i.test(status)) return "halted";
  if (/not\s*start|no[t]?\s*commenc|yet\s*to/i.test(status)) return "not-started";
  return undefined;
}

/** Only explicit no-offer answers become priority points; blank evidence stays unclassified. */
export function explicitNotOffered(raw: unknown, resolvedLabel: unknown): boolean {
  const combined = `${text(raw)} ${text(resolvedLabel)}`.toLowerCase();
  if (/not[\s_-]*offered|not[\s_-]*given/.test(combined)) return true;
  return /^(no|none)$/i.test(text(resolvedLabel) || text(raw));
}

export function checklistPeople(row: ChecklistRow) {
  return {
    designation: label("Designation", row.Designation),
    monitor: label("Independent_Monitor_s_Name", row.Independent_Monitor_s_Name),
    supervisor: label("Name_of_Supervisor", row.Name_of_Supervisor),
  };
}

export function checklistRowDetails(row: ChecklistRow): { label: string; value: string }[] {
  const people = checklistPeople(row);
  return [
    { label: "State", value: text(row.State) },
    { label: "LGA", value: text(row.LGA) },
    { label: "Ward", value: text(row.Ward) },
    { label: "FLHF", value: text(row.FLHF) },
    { label: "Designation", value: people.designation },
    { label: "Independent Monitor", value: people.monitor },
    { label: "Supervisor", value: people.supervisor },
    { label: "Submitted", value: text(row._submission_time).slice(0, 10) },
  ];
}

export function checklistMapPopup({
  title,
  status,
  attention,
  details,
  note,
}: {
  title: unknown;
  status: unknown;
  attention?: ChecklistMapAttention;
  details: { label: string; value: unknown }[];
  note?: string;
}): string {
  const rows = details.map((detail) =>
    `<div class="checklist-popup-detail"><dt>${escapeHtmlText(detail.label)}</dt><dd>${escapeHtmlText(detail.value) || "—"}</dd></div>`,
  ).join("");
  return `<div class="checklist-popup-card">
    <strong class="checklist-popup-title">${escapeHtmlText(title) || "—"}</strong>
    <span class="checklist-popup-status${attention ? ` checklist-popup-${attention}` : ""}">${escapeHtmlText(status) || "—"}</span>
    <dl class="checklist-popup-details">${rows}</dl>
    ${note ? `<small class="checklist-popup-note">${escapeHtmlText(note)}</small>` : ""}
  </div>`;
}
