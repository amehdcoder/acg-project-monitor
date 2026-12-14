import { geometryContains, normState } from "@/lib/microplanning/heatmaps";
import { kmToPolygon, normLga } from "@/lib/microplanning/gpsQuality";
import {
  adminStateKey,
  NIGERIA_ADMIN_SOURCE_URL,
  type AdminBoundary,
} from "@/lib/microplanning/nigeriaAdminBoundaries";
import { nearestGrid3Settlement } from "./grid3Nearest";
import { fetchAuditWardCell, resolveAuditWard, unavailableWardEvidence, type WardEvidence } from "./checklistWardEvidence";
import type { CommunityEvidence } from "./checklistCommunityEvidence";

/**
 * Explainable out-of-State screening for Checklist map evidence.
 *
 * The statistical test answers only whether a team's number of mismatches is
 * unusual under a 5% location-error screening benchmark. Distinct rounded
 * capture spots are used so repeated submissions at one GPS fix do not inflate
 * the sample. The test is not a model of honesty, device integrity or attendance.
 */
export const OUT_OF_STATE_SCREENING_RATE = 0.05;
export const OUT_OF_STATE_SIGNIFICANCE = 0.01;
export const BOUNDARY_TOLERANCE_M = 100;
export const CHECKLIST_LOCATION_AUDIT_METHOD = "checklist-location-audit-v3";
export const CHECKLIST_BOUNDARY_REFERENCE = "OSGOF · OCHA COD-AB v01";
export const CHECKLIST_SETTLEMENT_REFERENCE = "Bundled GRID3 settlement registry";

/** Missing values are unknown, never a fabricated zero-metre GPS fix. */
export function recordedChecklistAccuracy(value: unknown): number | null {
  if (value == null || String(value).trim() === "") return null;
  const accuracy = Number(value);
  return Number.isFinite(accuracy) && accuracy >= 0 ? accuracy : null;
}

export interface ChecklistLocationAuditInput {
  /** Stable internal map-point key. */
  id: string;
  /** Genuine source UUID/ID, or blank when the source supplied neither. */
  sourceRecordId: string;
  lat: number;
  lng: number;
  accuracy: number | null;
  reportedState: string;
  reportedLga: string;
  reportedWard: string;
  reportedCommunity: string;
  monitor: string;
  supervisor: string;
  designation?: string;
  /** Source submission time; it is not represented as the GPS fix time. */
  submitted?: string;
}

export type LocationAuditVerdict =
  | "accuracy-plausible"
  | "isolated-inconclusive"
  | "repeated-investigate"
  | "location-discrepancy-investigate"
  | "source-geography-unresolved"
  | "insufficient-evidence";

export interface ChecklistLocationAuditFinding extends ChecklistLocationAuditInput {
  actualState: string | null;
  actualLga: string | null;
  actualWard: string | null;
  actualCommunity: string | null;
  nearestSettlementM: number | null;
  registryWard?: string | null;
  wardEvidence?: WardEvidence;
  /** Optional, explicitly requested corroboration; never alters the GPS verdict. */
  communityEvidence?: CommunityEvidence;
  distanceToReportedStateM: number | null;
  reportedStateResolved: boolean;
  actualAdminResolved: boolean;
  accuracyPlausible: boolean;
  teamChecked: number;
  teamOutsideState: number;
  teamCaptureSpots: number;
  teamOutsideCaptureSpots: number;
  pValue: number;
  verdict: LocationAuditVerdict;
  verdictLabel: string;
  explanation: string;
}

export interface ChecklistLocationAuditCluster {
  key: string;
  lat: number;
  lng: number;
  count: number;
  findingIds: string[];
  monitors: string[];
  supervisors: string[];
  reportedState: string;
  actualState: string | null;
  actualLga: string | null;
  verdict: LocationAuditVerdict;
}

export interface ChecklistLocationAuditMetadata {
  methodologyVersion: string;
  generatedAt: string;
  inputCount: number;
  evidenceHash: string | null;
  hashAlgorithm: "SHA-256" | null;
  boundaryReference: string;
  boundarySourceUrl: string;
  settlementReference: string;
}

export interface ChecklistLocationAuditReport {
  findings: ChecklistLocationAuditFinding[];
  clusters: ChecklistLocationAuditCluster[];
  meta: ChecklistLocationAuditMetadata;
}

export function emptyChecklistLocationAuditReport(): ChecklistLocationAuditReport {
  return {
    findings: [],
    clusters: [],
    meta: {
      methodologyVersion: CHECKLIST_LOCATION_AUDIT_METHOD,
      generatedAt: "",
      inputCount: 0,
      evidenceHash: null,
      hashAlgorithm: null,
      boundaryReference: CHECKLIST_BOUNDARY_REFERENCE,
      boundarySourceUrl: NIGERIA_ADMIN_SOURCE_URL,
      settlementReference: CHECKLIST_SETTLEMENT_REFERENCE,
    },
  };
}

const teamKey = (row: ChecklistLocationAuditInput) =>
  row.monitor.trim() || row.supervisor.trim()
    ? `${row.monitor.trim().toLowerCase()}|${row.supervisor.trim().toLowerCase()}|${row.designation?.trim().toLowerCase() ?? ""}`
    : `unattributed:${row.id}`;

// About 11 m at Nigeria's latitudes. This is a duplicate-spot screen, not a
// claim that two nearby submissions are necessarily the same field visit.
const captureSpotKey = (row: ChecklistLocationAuditInput) =>
  `${row.lat.toFixed(4)}|${row.lng.toFixed(4)}`;

// Lanczos approximation keeps the exact binomial tail stable for large teams.
function logGamma(value: number): number {
  const coefficients = [
    676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61502916214059, 12.507343278686905, -0.13857109526572012,
    9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (value < 0.5) return Math.log(Math.PI) - Math.log(Math.sin(Math.PI * value)) - logGamma(1 - value);
  let x = 0.99999999999980993;
  const z = value - 1;
  coefficients.forEach((coefficient, index) => { x += coefficient / (z + index + 1); });
  const t = z + coefficients.length - 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
}

/** Exact one-sided P(X >= observed), X ~ Binomial(n, screeningRate). */
export function outOfStateUpperTail(
  observed: number,
  checked: number,
  screeningRate = OUT_OF_STATE_SCREENING_RATE,
): number {
  if (observed <= 0) return 1;
  if (observed > checked || checked <= 0) return 0;
  let sum = 0;
  for (let x = observed; x <= checked; x++) {
    const logProbability = logGamma(checked + 1) - logGamma(x + 1) - logGamma(checked - x + 1)
      + x * Math.log(screeningRate) + (checked - x) * Math.log(1 - screeningRate);
    const term = Math.exp(logProbability);
    sum += term;
    if (x > observed + 5 && term < Math.max(1e-16, sum * 1e-12)) break;
  }
  return Math.min(1, Math.max(0, sum));
}

function verdictFor(
  candidate: {
    reportedStateResolved: boolean;
    accuracyPlausible: boolean;
    accuracyRecorded: boolean;
    actualAdminResolved: boolean;
    outsideCaptureSpots: number;
    pValue: number;
  },
): Pick<ChecklistLocationAuditFinding, "verdict" | "verdictLabel" | "explanation"> {
  if (!candidate.reportedStateResolved) {
    return {
      verdict: "source-geography-unresolved",
      verdictLabel: "Reported State unresolved — verify source geography",
      explanation: "The recorded State name could not be matched to the official boundary register. This is a source-geography review, not a verified State mismatch or evidence of misconduct.",
    };
  }
  if (candidate.accuracyPlausible) {
    return {
      verdict: "accuracy-plausible",
      verdictLabel: "Accuracy or boundary explanation plausible",
      explanation: candidate.accuracyRecorded
        ? "The recorded device accuracy radius and the 100 m screening tolerance can reach the reported State. Treat this as location uncertainty, not evidence of misconduct."
        : "The point is within 100 m of the reported State boundary, but device accuracy was not recorded. Boundary precision remains plausible; no misconduct inference is supported.",
    };
  }
  if (candidate.outsideCaptureSpots >= 3 && candidate.pValue < OUT_OF_STATE_SIGNIFICANCE) {
    return {
      verdict: "repeated-investigate",
      verdictLabel: "Statistically unusual repetition — investigate",
      explanation: `This monitoring team has ${candidate.outsideCaptureSpots} distinct out-of-State capture spots; the exact binomial screening p-value is below 1% under the stated 5% benchmark. This supports field verification, not a conclusion about motive or honesty.`,
    };
  }
  if (candidate.accuracyRecorded && candidate.actualAdminResolved) {
    return {
      verdict: "location-discrepancy-investigate",
      verdictLabel: "Outside recorded GPS uncertainty — investigate",
      explanation: "The coordinate resolves to a different State and its recorded accuracy radius plus the 100 m screening tolerance does not reach the reported State. Recorded accuracy alone does not explain this discrepancy. Verify the original GPS fix, device logs, assignment and field attendance; possible evasion or false reporting requires corroboration, not an automatic finding of dishonesty.",
    };
  }
  if (candidate.outsideCaptureSpots === 1) {
    return {
      verdict: "isolated-inconclusive",
      verdictLabel: "Isolated mismatch — inconclusive",
      explanation: "One distinct out-of-State capture spot does not pass the repeated-mismatch screening rule. Recheck the source form, device accuracy and field itinerary.",
    };
  }
  return {
    verdict: "insufficient-evidence",
    verdictLabel: "Repeated mismatch — statistically inconclusive",
    explanation: "The distinct capture spots do not pass the 1% repeated-mismatch screening threshold. This is neither proof of an accuracy problem nor proof of misconduct.",
  };
}

function clusterFindings(findings: ChecklistLocationAuditFinding[]): ChecklistLocationAuditCluster[] {
  const groups = new Map<string, ChecklistLocationAuditFinding[]>();
  for (const finding of findings) {
    const key = captureSpotKey(finding);
    const group = groups.get(key) ?? [];
    group.push(finding);
    groups.set(key, group);
  }
  const unique = (values: string[]) => [...new Set(values.map((value) => value.trim()).filter(Boolean))].sort();
  return [...groups.entries()].filter(([, rows]) => rows.length > 1).map<ChecklistLocationAuditCluster>(([key, rows]) => ({
    key,
    lat: rows[0].lat,
    lng: rows[0].lng,
    count: rows.length,
    findingIds: rows.map((row) => row.id),
    monitors: unique(rows.map((row) => row.monitor)),
    supervisors: unique(rows.map((row) => row.supervisor)),
    reportedState: unique(rows.map((row) => row.reportedState)).join(" / ") || "Not recorded",
    actualState: rows[0].actualState,
    actualLga: rows[0].actualLga,
    verdict: rows.some((row) => row.verdict === "repeated-investigate")
      ? "repeated-investigate"
      : rows.some((row) => row.verdict === "location-discrepancy-investigate")
        ? "location-discrepancy-investigate"
      : rows.every((row) => row.verdict === "accuracy-plausible")
        ? "accuracy-plausible"
        : "insufficient-evidence",
  })).sort((a, b) => b.count - a.count);
}

interface TeamEvidence {
  checked: number;
  outside: number;
  captureSpots: Set<string>;
  outsideCaptureSpots: Set<string>;
}

export function analyseChecklistLocations(
  inputs: readonly ChecklistLocationAuditInput[],
  lgas: readonly AdminBoundary[],
  states: readonly AdminBoundary[],
): ChecklistLocationAuditReport {
  const teams = new Map<string, TeamEvidence>();
  const teamFor = (input: ChecklistLocationAuditInput) => {
    const key = teamKey(input);
    const team = teams.get(key) ?? { checked: 0, outside: 0, captureSpots: new Set<string>(), outsideCaptureSpots: new Set<string>() };
    teams.set(key, team);
    return team;
  };

  const located = inputs.map((input) => {
    const found = lgas.find((feature) => geometryContains(feature.geometry as never, input.lat, input.lng)) ?? null;
    const reported = states.find((feature) => adminStateKey(feature.properties.state) === adminStateKey(input.reportedState)) ?? null;
    const sameResolvedState = !!found && adminStateKey(found.properties.state) === adminStateKey(input.reportedState);
    const insideReported = reported
      ? geometryContains(reported.geometry as never, input.lat, input.lng)
      : sameResolvedState;
    const team = teamFor(input);

    // Only a recognized reported-State polygon contributes to the binomial
    // denominator. Unresolved or blank labels cannot create a verified mismatch.
    if (reported) {
      team.checked++;
      team.captureSpots.add(captureSpotKey(input));
    }
    if (insideReported || sameResolvedState || !input.reportedState.trim()) return null;
    // With neither a recognized reported polygon nor a located GPS polygon,
    // there is not enough geographic evidence to call this out-of-State.
    if (!reported && !found) return null;

    const spot = captureSpotKey(input);
    if (reported) team.outside++;
    const distanceToReportedStateM = reported
      ? Math.round(kmToPolygon(reported.geometry, input.lat, input.lng) * 1000)
      : null;
    const accuracyAllowance = input.accuracy == null ? 0 : Math.max(0, input.accuracy);
    const accuracyPlausible = distanceToReportedStateM != null
      && distanceToReportedStateM <= accuracyAllowance + BOUNDARY_TOLERANCE_M;
    if (reported && !accuracyPlausible) team.outsideCaptureSpots.add(spot);
    return { input, found, reportedStateResolved: !!reported, distanceToReportedStateM, accuracyPlausible };
  });

  const findings = located.flatMap((item) => {
    if (!item) return [];
    const { input, found, reportedStateResolved, distanceToReportedStateM, accuracyPlausible } = item;
    const team = teams.get(teamKey(input))!;
    const outsideCaptureSpots = team.outsideCaptureSpots.size;
    const captureSpots = team.captureSpots.size;
    const pValue = reportedStateResolved ? outOfStateUpperTail(outsideCaptureSpots, captureSpots) : 1;
    return [{
      ...input,
      actualState: found?.properties.state ?? null,
      actualLga: found?.properties.lga ?? null,
      actualWard: null,
      actualCommunity: null,
      nearestSettlementM: null,
      distanceToReportedStateM,
      reportedStateResolved,
      actualAdminResolved: !!found,
      accuracyPlausible,
      teamChecked: team.checked,
      teamOutsideState: team.outside,
      teamCaptureSpots: captureSpots,
      teamOutsideCaptureSpots: outsideCaptureSpots,
      pValue,
      ...verdictFor({
        reportedStateResolved,
        accuracyPlausible,
        accuracyRecorded: input.accuracy != null,
        actualAdminResolved: !!found,
        outsideCaptureSpots,
        pValue,
      }),
    }];
  }).sort((a, b) => a.pValue - b.pValue || b.teamOutsideCaptureSpots - a.teamOutsideCaptureSpots || a.id.localeCompare(b.id));

  return {
    ...emptyChecklistLocationAuditReport(),
    findings,
    clusters: clusterFindings(findings),
    meta: {
      ...emptyChecklistLocationAuditReport().meta,
      generatedAt: new Date().toISOString(),
      inputCount: inputs.length,
    },
  };
}

/** Add Ward/community evidence without confusing a nearest settlement with an exact observation. */
export async function enrichChecklistLocationAudit(
  report: ChecklistLocationAuditReport,
): Promise<ChecklistLocationAuditReport> {
  const cache = new Map<string, Awaited<ReturnType<typeof nearestGrid3Settlement>>>();
  const wardCells = new Map<string, ReturnType<typeof fetchAuditWardCell>>();
  const signal = AbortSignal.timeout(12000);
  let cursor = 0;
  const verifyWard = async () => {
    while (cursor < report.findings.length) {
      const finding = report.findings[cursor++];
      finding.wardEvidence = unavailableWardEvidence();
      const key = `${Math.floor(finding.lat * 10)}|${Math.floor(finding.lng * 10)}`;
      // At most 48 public cells per run, with four concurrent workers and a
      // single deadline. Unavailable enrichment must never fail ordinary maps.
      if (signal.aborted || (!wardCells.has(key) && wardCells.size >= 48)) continue;
      try {
        if (!wardCells.has(key)) wardCells.set(key, fetchAuditWardCell(finding.lat, finding.lng, signal));
        const features = await wardCells.get(key)!;
        const evidence = resolveAuditWard(finding.lat, finding.lng, finding.accuracy, finding.actualState, finding.actualLga, features);
        finding.wardEvidence = { ...evidence, retrievedAt: new Date().toISOString() };
        finding.actualWard = evidence.ward;
      } catch { /* retain qualified offline evidence */ }
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, report.findings.length) }, verifyWard));
  for (const finding of report.findings) {
    const key = `${finding.lat.toFixed(5)}|${finding.lng.toFixed(5)}`;
    if (!cache.has(key)) cache.set(key, await nearestGrid3Settlement(finding.lat, finding.lng, 25000));
    const nearest = cache.get(key);
    if (!nearest) continue;
    // Never borrow a place name from a different boundary-derived admin area.
    if (finding.actualState && normState(nearest.state) !== normState(finding.actualState)) continue;
    if (finding.actualLga && normLga(nearest.lga) !== normLga(finding.actualLga)) continue;
    finding.registryWard = nearest.ward || null;
    finding.actualCommunity = nearest.settlement || null;
    finding.nearestSettlementM = nearest.distanceM;
  }
  return { ...report, findings: report.findings, clusters: clusterFindings(report.findings) };
}

function canonicalAuditInputs(inputs: readonly ChecklistLocationAuditInput[]): string {
  const rows = inputs.map((row) => ({
    id: row.id,
    sourceRecordId: row.sourceRecordId,
    lat: row.lat,
    lng: row.lng,
    accuracy: row.accuracy,
    reportedState: row.reportedState,
    reportedLga: row.reportedLga,
    reportedWard: row.reportedWard,
    reportedCommunity: row.reportedCommunity,
    monitor: row.monitor,
    supervisor: row.supervisor,
    designation: row.designation ?? "",
    submitted: row.submitted ?? "",
  })).map((row) => JSON.stringify(row)).sort();
  return JSON.stringify({ methodologyVersion: CHECKLIST_LOCATION_AUDIT_METHOD, inputs: rows });
}

/** A repeatable fingerprint of the exact audit inputs, not a claim of source authenticity. */
export async function finalizeChecklistLocationAudit(
  report: ChecklistLocationAuditReport,
  inputs: readonly ChecklistLocationAuditInput[],
): Promise<ChecklistLocationAuditReport> {
  if (!globalThis.crypto?.subtle) return report;
  const bytes = new TextEncoder().encode(canonicalAuditInputs(inputs));
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  const evidenceHash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return { ...report, meta: { ...report.meta, evidenceHash, hashAlgorithm: "SHA-256" } };
}

export const LOCATION_INTENT_VERDICT =
  "Evasion of responsibility or dishonesty is not established by GPS evidence. Verify field attendance, source forms, device logs and staff explanations before making any personnel finding.";
