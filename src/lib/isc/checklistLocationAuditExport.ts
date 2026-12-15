import { csvCell } from "@/lib/security/csvSafe";
import { AUDIT_WARD_REFERENCE_URL, AUDIT_WARD_QUERY_URL } from "./checklistWardEvidence";
import { COMMUNITY_EVIDENCE_LIMITATION } from "./checklistCommunityEvidence";
import {
  LOCATION_INTENT_VERDICT,
  OUT_OF_STATE_SCREENING_RATE,
  OUT_OF_STATE_SIGNIFICANCE,
  BOUNDARY_TOLERANCE_M,
  type ChecklistLocationAuditReport,
} from "./checklistLocationAudit";

const exactCoordinate = (value: number) => value.toFixed(6);
const probability = (value: number) => value.toPrecision(6);

/** Every finding, including those beyond the panel's visible twelve-row preview. */
export function buildChecklistLocationAuditCsv(report: ChecklistLocationAuditReport): string {
  const headings = [
    "Audit methodology", "Audit generated UTC", "SHA-256 input fingerprint", "Mapped inputs checked",
    "Map point ID", "Source submission ID", "Submission timestamp (not GPS fix time)", "GPS latitude", "GPS longitude",
    "Recorded device accuracy (m)", "Independent Monitor", "Supervisor", "Designation",
    "Reported State", "Reported LGA", "Reported Ward", "Reported community",
    "GPS-derived State", "GPS-derived LGA", "Nearest GRID3 Ward", "Nearest GRID3 community",
    "Nearest community distance (m)", "Approx. distance to reported State boundary (m)",
    "Reported State boundary matched", "GPS State/LGA resolved", "Accuracy/boundary explanation plausible",
    "Team records checked", "Team records outside State", "Team distinct capture spots",
    "Team distinct out-of-State capture spots", "One-sided binomial screening p-value",
    "Verdict", "Decision level", "Evidence completeness", "Evidence basis", "Recommended action", "Team pattern", "Explanation", "Boundary reference", "Boundary source URL", "Settlement reference",
    "Screening assumptions", "Conduct limitation", "GPS polygon Ward", "Ward verification status",
    "GRID3 Ward feature ID", "Ward source date", "Ward retrieved UTC", "Approx. distance to ward edge (m)", "Ward reference URL", "Ward query service", "Community evidence limitation",
    "OSM community evidence status", "OSM mapped community (subject to corroboration)", "OSM versus GRID3 name comparison", "OSM candidates and evidence links", "OSM data timestamp", "OSM retrieved UTC", "Reproducible OSM query", "OSM query endpoint", "OSM verification limitation",
    "OSM generated-area timestamp",
  ];
  const rows = report.findings.map((finding) => [
    report.meta.methodologyVersion, report.meta.generatedAt, report.meta.evidenceHash || "Unavailable", report.meta.inputCount,
    finding.id, finding.sourceRecordId || "Not recorded", finding.submitted || "Not recorded", exactCoordinate(finding.lat), exactCoordinate(finding.lng),
    finding.accuracy ?? "Not recorded", finding.monitor || "", finding.supervisor || "", finding.designation || "",
    finding.reportedState || "Not recorded", finding.reportedLga || "Not recorded", finding.reportedWard || "Not recorded", finding.reportedCommunity || "Not recorded",
    finding.actualState || "Not established", finding.actualLga || "Not established", finding.registryWard || "", finding.actualCommunity || "Not established",
    finding.nearestSettlementM ?? "Not established", finding.distanceToReportedStateM ?? "Not measurable",
    finding.reportedStateResolved ? "Yes" : "No", finding.actualAdminResolved ? "Yes" : "No", finding.accuracyPlausible ? "Yes" : "No",
    finding.teamChecked, finding.teamOutsideState, finding.teamCaptureSpots, finding.teamOutsideCaptureSpots,
    probability(finding.pValue), finding.verdictLabel, ({ priority: "Priority verification", review: "Review needed", uncertain: "Uncertain evidence" })[finding.decisionLevel], ({ complete: "Complete evidence", partial: "Partial evidence", limited: "Limited evidence" })[finding.evidenceCompleteness], finding.evidenceBasis, finding.recommendedAction, finding.teamPatternLabel, finding.explanation,
    report.meta.boundaryReference, report.meta.boundarySourceUrl, report.meta.settlementReference,
    `Exploratory one-sided binomial screen; benchmark ${OUT_OF_STATE_SCREENING_RATE * 100}%; significance ${OUT_OF_STATE_SIGNIFICANCE * 100}%; distinct capture spots rounded to 4 decimal degrees; boundary screening tolerance ${BOUNDARY_TOLERANCE_M} m. The benchmark is not a measured team error rate and independence is not guaranteed.`,
    LOCATION_INTENT_VERDICT,
    finding.actualWard || "", finding.wardEvidence?.status || "unavailable", finding.wardEvidence?.featureId || "",
    finding.wardEvidence?.sourceDate || "", finding.wardEvidence?.retrievedAt || "", finding.wardEvidence?.boundaryDistanceM ?? "",
    AUDIT_WARD_REFERENCE_URL, AUDIT_WARD_QUERY_URL, "Nearest named settlement only; not a verified community visit. Ward polygons may contain known gaps/errors; check original reference and field evidence.",
    finding.communityEvidence?.status || "Not requested", finding.communityEvidence?.suggestedCommunity || "",
    finding.communityEvidence?.grid3Agreement || "", finding.communityEvidence?.candidates.map(c => `${c.name} [${c.kind}; ${c.basis}${c.distanceM == null ? "" : `; ${c.distanceM} m`}${c.editedAt ? `; edited ${c.editedAt}` : ""}] ${c.sourceUrl}`).join(" | ") || "",
    finding.communityEvidence?.osmDataAt || "", finding.communityEvidence?.retrievedAt || "", finding.communityEvidence?.query || "", finding.communityEvidence?.endpoint || "", COMMUNITY_EVIDENCE_LIMITATION,
    finding.communityEvidence?.osmAreaDataAt || "",
  ]);
  return [headings, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
}

export function downloadChecklistLocationAuditCsv(report: ChecklistLocationAuditReport): void {
  const blob = new Blob(["\uFEFF", buildChecklistLocationAuditCsv(report)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  const fingerprint = report.meta.evidenceHash?.slice(0, 12) || new Date().toISOString().slice(0, 10);
  anchor.href = url;
  anchor.download = `checklist-location-audit-${fingerprint}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
