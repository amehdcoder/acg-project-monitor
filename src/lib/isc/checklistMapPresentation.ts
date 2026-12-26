import { resolveChecklistValue } from "@/components/IntegratedSupervisory/checklistSchema";
import { escapeHtmlText } from "@/lib/security/escapeHtml";
import type { ChecklistLocationAuditFinding } from "./checklistLocationAudit";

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
    designation: label("Designation", row["Designation"]),
    monitor: label("Independent_Monitor_s_Name", row["Independent_Monitor_s_Name"]),
    supervisor: label("Name_of_Supervisor", row["Name_of_Supervisor"]),
  };
}

export function checklistRowDetails(row: ChecklistRow): { label: string; value: string }[] {
  const people = checklistPeople(row);
  return [
    { label: "State", value: text(row["State"]) },
    { label: "LGA", value: text(row["LGA"]) },
    { label: "Ward", value: text(row["Ward"]) },
    { label: "FLHF", value: text(row["FLHF"]) },
    { label: "Designation", value: people.designation },
    { label: "Independent Monitor", value: people.monitor },
    { label: "Supervisor", value: people.supervisor },
    { label: "Submitted", value: text(row["_submission_time"]).slice(0, 10) },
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
  attention?: ChecklistMapAttention | undefined;
  details: { label: string; value: unknown }[];
  note?: string | undefined;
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

const auditPlace = (state: string | null, lga: string | null, ward: string | null, community: string | null) =>
  [state || "State not established", lga || "LGA not established", ward || "Ward not established", community || "No reliable nearby community"].join(" → ");

/** Safe, compact hover/tap comparison for an audited point. */
export function checklistLocationAuditTooltip(audit: ChecklistLocationAuditFinding): string {
  return `<div class="checklist-audit-tooltip">
    <strong>${escapeHtmlText(audit.monitor || audit.supervisor || `Location finding ${audit.id}`)}</strong>
    ${audit.monitor ? `<span>Independent Monitor: ${escapeHtmlText(audit.monitor)}</span>` : ""}
    ${audit.supervisor ? `<span>Supervisor: ${escapeHtmlText(audit.supervisor)}</span>` : ""}
    <span><b>Reported:</b> ${escapeHtmlText(auditPlace(audit.reportedState, audit.reportedLga, audit.reportedWard, audit.reportedCommunity))}</span>
    <span><b>GPS polygon State/LGA/Ward:</b> ${escapeHtmlText([audit.actualState, audit.actualLga, audit.actualWard].filter(Boolean).join(" → ") || "Location unresolved")}</span>
    <span><b>Ward evidence:</b> ${audit.wardEvidence?.status === "contained" ? "Unique polygon containment" : audit.wardEvidence?.status === "boundary-uncertain" ? "Near ward edge — location uncertainty remains" : audit.wardEvidence?.status === "reference-conflict" ? "Conflicting references — ward withheld" : "Ward not confirmed"}</span>
    ${audit.actualCommunity ? `<span><b>Nearest community (not confirmed visit):</b> ${escapeHtmlText(audit.actualCommunity)}${audit.nearestSettlementM != null ? ` · ${audit.nearestSettlementM} m away` : ""}</span>` : ""}
    <span><b>Observed GPS:</b> ${audit.lat.toFixed(6)}, ${audit.lng.toFixed(6)}</span>
    <span><b>Source submission ID:</b> ${escapeHtmlText(audit.sourceRecordId || "Not recorded")}</span>
    <span><b>Map point ID:</b> ${escapeHtmlText(audit.id)}</span>
    <em>${escapeHtmlText(audit.verdictLabel)} · ${escapeHtmlText(({ priority: "Priority verification", review: "Review needed", uncertain: "Uncertain evidence" })[audit.decisionLevel])}</em>
  </div>`;
}

/** Full evidence block appended to the existing record popup, preserving its details. */
export function checklistLocationAuditPopup(audit: ChecklistLocationAuditFinding): string {
  const details = [
    ...(audit.monitor ? [{ label: "Independent Monitor", value: audit.monitor }] : []),
    ...(audit.supervisor ? [{ label: "Supervisor", value: audit.supervisor }] : []),
    { label: "Reported State / LGA", value: `${audit.reportedState || "—"} / ${audit.reportedLga || "—"}` },
    { label: "Reported Ward / community", value: `${audit.reportedWard || "—"} / ${audit.reportedCommunity || "—"}` },
    { label: "GPS State / LGA", value: `${audit.actualState || "Not established"} / ${audit.actualLga || "Not established"}` },
    { label: "GPS polygon Ward", value: audit.actualWard || "Not confirmed" },
    { label: "Ward verification", value: audit.wardEvidence?.status || "unavailable" },
    ...(audit.wardEvidence?.featureId ? [{ label: "GRID3 ward feature / retrieval UTC", value: `${audit.wardEvidence.featureId} / ${audit.wardEvidence.retrievedAt}` }] : []),
    ...(audit.actualCommunity ? [{ label: "Nearest community (not confirmed visit)", value: `${audit.actualCommunity}${audit.registryWard ? ` / ${audit.registryWard} registry ward` : ""}` }] : []),
    { label: "Approx. distance to reported State", value: audit.distanceToReportedStateM == null ? "Not measurable" : audit.distanceToReportedStateM >= 1000 ? `${(audit.distanceToReportedStateM / 1000).toFixed(1)} km` : `${audit.distanceToReportedStateM} m` },
    { label: "Source submission ID", value: audit.sourceRecordId || "Not recorded" },
    { label: "Map point ID", value: audit.id },
    { label: "Observed GPS (latitude, longitude)", value: `${audit.lat.toFixed(6)}, ${audit.lng.toFixed(6)}` },
    { label: "Submission time (not GPS fix time)", value: audit.submitted || "Not recorded" },
    { label: "Device accuracy", value: audit.accuracy == null ? "Not recorded" : `± ${Math.round(audit.accuracy)} m` },
    { label: "Reported State boundary matched", value: audit.reportedStateResolved ? "Yes" : "No — source geography requires review" },
    { label: "Decision level", value: ({ priority: "Priority verification", review: "Review needed", uncertain: "Uncertain evidence" })[audit.decisionLevel] },
    { label: "Evidence completeness", value: ({ complete: "Complete evidence", partial: "Partial evidence", limited: "Limited evidence" })[audit.evidenceCompleteness] },
    { label: "GPS point judgement", value: audit.evidenceBasis },
    { label: "Team pattern", value: `${audit.teamPatternLabel} — ${audit.teamPatternExplanation}` },
    { label: "Recommended action", value: audit.recommendedAction },
    { label: "Team records outside State", value: `${audit.teamOutsideState} of ${audit.teamChecked}` },
    { label: "Distinct-spot mismatch screen", value: audit.reportedStateResolved ? `${audit.teamOutsideCaptureSpots} of ${audit.teamCaptureSpots}; p=${audit.pValue < 0.001 ? "<0.001" : audit.pValue.toFixed(3)}` : "Not applicable" },
  ];
  const rows = details.map((detail) => `<div class="checklist-popup-detail"><dt>${escapeHtmlText(detail.label)}</dt><dd>${escapeHtmlText(detail.value)}</dd></div>`).join("");
  return `<section class="checklist-popup-audit">
    <strong class="checklist-popup-audit-heading">Out-of-State location audit</strong>
    <span class="checklist-popup-audit-verdict">${escapeHtmlText(audit.verdictLabel)}</span>
    <dl class="checklist-popup-details">${rows}</dl>
    <small class="checklist-popup-note">${escapeHtmlText(audit.explanation)}</small>
    <small class="checklist-popup-note">State/LGA use OSGOF · OCHA COD-AB v01 polygons; Ward uses unsimplified GRID3 v4.0 polygons when available. Near-edge or conflicting references require review. Nearest community evidence comes from GRID3${audit.nearestSettlementM == null ? "" : ` (${audit.nearestSettlementM.toLocaleString()} m away)`}; it is not proof of a visit. The repetition screen uses distinct capture spots and a 5% benchmark, not a measured team error rate. GPS alone does not establish device integrity, attendance, evasion or dishonesty.</small>
  </section>`;
}
