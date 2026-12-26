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
export const CHECKLIST_LOCATION_AUDIT_METHOD = "checklist-location-audit-v4";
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
  designation?: string | undefined;
  /** Source submission time; it is not represented as the GPS fix time. */
  submitted?: string | undefined;
}

export type LocationAuditVerdict =
  | "accuracy-plausible"
  | "coordinate-order-review"
  | "accuracy-unrecorded-review"
  | "outside-reference-review"
  | "location-discrepancy-investigate"
  | "source-geography-unresolved"
  | "insufficient-evidence";

export type LocationAuditDecisionLevel = "priority" | "review" | "uncertain";
export type LocationAuditEvidenceCompleteness = "complete" | "partial" | "limited";
export type LocationAuditTeamPattern =
  | "unusual-repetition"
  | "repetition-not-unusual"
  | "single-unexplained-spot"
  | "no-unexplained-spot"
  | "not-applicable";

export interface ChecklistLocationAuditFinding extends ChecklistLocationAuditInput {
  actualState: string | null;
  actualLga: string | null;
  actualWard: string | null;
  actualCommunity: string | null;
  nearestSettlementM: number | null;
  registryWard?: string | null | undefined;
  wardEvidence?: WardEvidence | undefined;
  /** Optional, explicitly requested corroboration; never alters the GPS verdict. */
  communityEvidence?: CommunityEvidence | undefined;
  distanceToReportedStateM: number | null;
  reportedStateResolved: boolean;
  actualAdminResolved: boolean;
  accuracyPlausible: boolean;
  /** Reversing latitude/longitude falls inside the reported State polygon. */
  coordinateSwapPlausible: boolean;
  /** Distance beyond recorded accuracy + screening tolerance; null without accuracy. */
  uncertaintyClearanceM: number | null;
  evidenceCompleteness: LocationAuditEvidenceCompleteness;
  decisionLevel: LocationAuditDecisionLevel;
  /** Record-specific facts, kept separate from team-level repetition. */
  evidenceBasis: string;
  recommendedAction: string;
  teamPattern: LocationAuditTeamPattern;
  teamPatternLabel: string;
  teamPatternExplanation: string;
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
  const t = z + 7.5;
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

const auditDistance = (metres: number | null) => metres == null
  ? "an unmeasurable distance"
  : metres >= 1000 ? `${(metres / 1000).toFixed(1)} km` : `${metres.toLocaleString()} m`;

interface LocationJudgementCandidate {
  reportedState: string;
  reportedStateResolved: boolean;
  actualState: string | null;
  actualAdminResolved: boolean;
  accuracy: number | null;
  accuracyPlausible: boolean;
  coordinateSwapPlausible: boolean;
  distanceToReportedStateM: number | null;
  uncertaintyClearanceM: number | null;
}

/** Individual GPS evidence only. Team repetition never upgrades this judgement. */
function verdictFor(
  candidate: LocationJudgementCandidate,
): Pick<ChecklistLocationAuditFinding,
  "verdict" | "verdictLabel" | "explanation" | "evidenceBasis" | "recommendedAction" | "decisionLevel"
> {
  const actual = candidate.actualState || "no available State polygon";
  const distance = auditDistance(candidate.distanceToReportedStateM);
  if (!candidate.reportedStateResolved) {
    const evidenceBasis = `The reported State “${candidate.reportedState || "Not recorded"}” is absent from the official boundary register; the GPS resolves to ${actual}.`;
    return {
      verdict: "source-geography-unresolved",
      verdictLabel: "Reported State unresolved",
      decisionLevel: "review",
      evidenceBasis,
      explanation: evidenceBasis,
      recommendedAction: "Verify and correct the source State spelling against the assignment register, then rerun the audit. Do not treat this as a confirmed State mismatch.",
    };
  }
  if (candidate.coordinateSwapPlausible) {
    const evidenceBasis = `Reversing the recorded latitude and longitude places the point inside ${candidate.reportedState}; the unreversed GPS resolves to ${actual}.`;
    return {
      verdict: "coordinate-order-review",
      verdictLabel: "Possible latitude/longitude reversal",
      decisionLevel: "review",
      evidenceBasis,
      explanation: evidenceBasis,
      recommendedAction: "Inspect the original KoboCollect GPS field and device export for reversed coordinate order before treating this as a field-attendance discrepancy.",
    };
  }
  if (candidate.accuracyPlausible) {
    const evidenceBasis = candidate.accuracy != null
      ? `The point is ${distance} from the reported State boundary, within the recorded ±${Math.round(candidate.accuracy)} m accuracy radius plus the ${BOUNDARY_TOLERANCE_M} m screening tolerance.`
      : `The point is within ${BOUNDARY_TOLERANCE_M} m of the reported State boundary, but device accuracy was not recorded.`;
    return {
      verdict: "accuracy-plausible",
      verdictLabel: "Accuracy or boundary overlap",
      decisionLevel: "uncertain",
      evidenceBasis,
      explanation: evidenceBasis,
      recommendedAction: "Retain as a boundary/accuracy review, not a priority mismatch. Check the original fix only if other field evidence raises a concern.",
    };
  }
  if (candidate.accuracy != null && candidate.actualAdminResolved) {
    const evidenceBasis = `GPS resolves to ${candidate.actualState}, not ${candidate.reportedState}. The point is ${distance} from the reported State boundary and clears recorded accuracy plus screening tolerance by ${auditDistance(candidate.uncertaintyClearanceM)}.`;
    return {
      verdict: "location-discrepancy-investigate",
      verdictLabel: "Clear polygon mismatch — verify",
      decisionLevel: "priority",
      evidenceBasis,
      explanation: evidenceBasis,
      recommendedAction: "Verify the original GPS fix, assignment, field attendance and device logs with the named staff. Corroborate independently before any personnel decision; GPS alone does not establish intent or dishonesty.",
    };
  }
  if (candidate.accuracy != null) {
    const evidenceBasis = `The point lies ${distance} outside ${candidate.reportedState} and beyond recorded accuracy plus screening tolerance, but no available State/LGA polygon resolves its destination.`;
    return {
      verdict: "outside-reference-review",
      verdictLabel: "Outside reported State; destination unresolved",
      decisionLevel: "priority",
      evidenceBasis,
      explanation: evidenceBasis,
      recommendedAction: "Check coordinate validity, original device evidence and national boundary coverage. Do not name a destination State or infer misconduct until the GPS geography is resolved.",
    };
  }
  if (candidate.actualAdminResolved) {
    const evidenceBasis = `GPS resolves to ${candidate.actualState}, not ${candidate.reportedState}, at ${distance} from the reported State boundary. Device accuracy is missing, so the full location uncertainty cannot be evaluated.`;
    return {
      verdict: "accuracy-unrecorded-review",
      verdictLabel: "Different State polygon; accuracy missing",
      decisionLevel: "review",
      evidenceBasis,
      explanation: evidenceBasis,
      recommendedAction: "Retrieve the original device accuracy/GPS fix and confirm the field itinerary before deciding whether this mismatch is unexplained.",
    };
  }
  const evidenceBasis = `The point is outside ${candidate.reportedState}, but neither its destination State nor device accuracy is available.`;
  return {
    verdict: "insufficient-evidence",
    verdictLabel: "Location evidence insufficient",
    decisionLevel: "uncertain",
    evidenceBasis,
    explanation: evidenceBasis,
    recommendedAction: "Recover the original GPS accuracy and validate the coordinates against current boundary references before making a location judgement.",
  };
}

function teamPatternFor(
  reportedStateResolved: boolean,
  outsideCaptureSpots: number,
  captureSpots: number,
  pValue: number,
): Pick<ChecklistLocationAuditFinding, "teamPattern" | "teamPatternLabel" | "teamPatternExplanation"> {
  if (!reportedStateResolved) return {
    teamPattern: "not-applicable",
    teamPatternLabel: "Team screen not applicable",
    teamPatternExplanation: "The reported State is unresolved, so this record does not contribute to the team's verified repetition denominator or numerator.",
  };
  if (outsideCaptureSpots >= 3 && pValue < OUT_OF_STATE_SIGNIFICANCE) return {
    teamPattern: "unusual-repetition",
    teamPatternLabel: "Unusual repeated team pattern",
    teamPatternExplanation: `${outsideCaptureSpots} of ${captureSpots} distinct team capture spots remain unexplained; the one-sided screening p-value is below 1% under the stated 5% benchmark. This supports team-level verification and does not change the individual GPS judgement.`,
  };
  if (outsideCaptureSpots === 0) return {
    teamPattern: "no-unexplained-spot",
    teamPatternLabel: "No unexplained team spot",
    teamPatternExplanation: "This record has an accuracy, boundary or coordinate-order explanation and adds no unexplained capture spot to the team screen.",
  };
  if (outsideCaptureSpots === 1) return {
    teamPattern: "single-unexplained-spot",
    teamPatternLabel: "One unexplained team spot",
    teamPatternExplanation: "One distinct capture spot remains after accuracy, boundary and coordinate-order checks; repetition is not established.",
  };
  return {
    teamPattern: "repetition-not-unusual",
    teamPatternLabel: "Repeated spots; screen inconclusive",
    teamPatternExplanation: `${outsideCaptureSpots} of ${captureSpots} distinct team capture spots remain unexplained, but the 1% screening threshold is not met. This is not a probability of innocence or guilt.`,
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
    lat: rows[0]!.lat,
    lng: rows[0]!.lng,
    count: rows.length,
    findingIds: rows.map((row) => row.id),
    monitors: unique(rows.map((row) => row.monitor)),
    supervisors: unique(rows.map((row) => row.supervisor)),
    reportedState: unique(rows.map((row) => row.reportedState)).join(" / ") || "Not recorded",
    actualState: rows[0]!.actualState,
    actualLga: rows[0]!.actualLga,
    verdict: rows.some((row) => row.verdict === "location-discrepancy-investigate")
      ? "location-discrepancy-investigate"
      : rows.some((row) => row.verdict === "outside-reference-review")
        ? "outside-reference-review"
        : rows.some((row) => row.verdict === "coordinate-order-review")
          ? "coordinate-order-review"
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
    // A reversed point inside the reported State is a concrete data-order lead,
    // not an unexplained field-location spot in the repetition numerator.
    const coordinateSwapPlausible = !!reported
      && Math.abs(input.lng) <= 90
      && (input.lat !== input.lng)
      && geometryContains(reported.geometry as never, input.lng, input.lat);
    const uncertaintyClearanceM = reported && input.accuracy != null && distanceToReportedStateM != null
      ? Math.max(0, Math.round(distanceToReportedStateM - accuracyAllowance - BOUNDARY_TOLERANCE_M))
      : null;
    if (reported && !accuracyPlausible && !coordinateSwapPlausible) team.outsideCaptureSpots.add(spot);
    return {
      input, found, reportedStateResolved: !!reported, distanceToReportedStateM,
      accuracyPlausible, coordinateSwapPlausible, uncertaintyClearanceM,
    };
  });

  const findings = located.flatMap((item) => {
    if (!item) return [];
    const {
      input, found, reportedStateResolved, distanceToReportedStateM,
      accuracyPlausible, coordinateSwapPlausible, uncertaintyClearanceM,
    } = item;
    const team = teams.get(teamKey(input))!;
    const outsideCaptureSpots = team.outsideCaptureSpots.size;
    const captureSpots = team.captureSpots.size;
    const pValue = reportedStateResolved ? outOfStateUpperTail(outsideCaptureSpots, captureSpots) : 1;
    const actualState = found?.properties.state ?? null;
    const actualAdminResolved = !!found;
    const evidenceCompleteness: LocationAuditEvidenceCompleteness = reportedStateResolved && actualAdminResolved && input.accuracy != null
      ? "complete"
      : reportedStateResolved && (actualAdminResolved || input.accuracy != null) ? "partial" : "limited";
    return [{
      ...input,
      actualState,
      actualLga: found?.properties.lga ?? null,
      actualWard: null,
      actualCommunity: null,
      nearestSettlementM: null,
      distanceToReportedStateM,
      reportedStateResolved,
      actualAdminResolved,
      accuracyPlausible,
      coordinateSwapPlausible,
      uncertaintyClearanceM,
      evidenceCompleteness,
      ...teamPatternFor(reportedStateResolved, outsideCaptureSpots, captureSpots, pValue),
      teamChecked: team.checked,
      teamOutsideState: team.outside,
      teamCaptureSpots: captureSpots,
      teamOutsideCaptureSpots: outsideCaptureSpots,
      pValue,
      ...verdictFor({
        reportedState: input.reportedState,
        reportedStateResolved,
        actualState,
        actualAdminResolved,
        accuracy: input.accuracy,
        accuracyPlausible,
        coordinateSwapPlausible,
        distanceToReportedStateM,
        uncertaintyClearanceM,
      }),
    }];
  }).sort((a, b) => {
    const rank: Record<LocationAuditDecisionLevel, number> = { priority: 0, review: 1, uncertain: 2 };
    return rank[a.decisionLevel] - rank[b.decisionLevel]
      || (b.uncertaintyClearanceM ?? -1) - (a.uncertaintyClearanceM ?? -1)
      || a.pValue - b.pValue
      || b.teamOutsideCaptureSpots - a.teamOutsideCaptureSpots
      || a.id.localeCompare(b.id);
  });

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
      finding!.wardEvidence = unavailableWardEvidence();
      const key = `${Math.floor(finding!.lat * 10)}|${Math.floor(finding!.lng * 10)}`;
      // At most 48 public cells per run, with four concurrent workers and a
      // single deadline. Unavailable enrichment must never fail ordinary maps.
      if (signal.aborted || (!wardCells.has(key) && wardCells.size >= 48)) continue;
      try {
        if (!wardCells.has(key)) wardCells.set(key, fetchAuditWardCell(finding!.lat, finding!.lng, signal));
        const features = await wardCells.get(key)!;
        const evidence = resolveAuditWard(finding!.lat, finding!.lng, finding!.accuracy, finding!.actualState, finding!.actualLga, features);
        finding!.wardEvidence = { ...evidence, retrievedAt: new Date().toISOString() };
        finding!.actualWard = evidence.ward;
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
