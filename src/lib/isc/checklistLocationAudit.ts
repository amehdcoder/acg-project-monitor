import { geometryContains, normState } from "@/lib/microplanning/heatmaps";
import { kmToPolygon, normLga } from "@/lib/microplanning/gpsQuality";
import type { AdminBoundary } from "@/lib/microplanning/nigeriaAdminBoundaries";
import { nearestGrid3Settlement } from "./grid3Nearest";

/**
 * Explainable out-of-State screening for Checklist map evidence.
 *
 * The statistical test answers only whether a team's number of mismatches is
 * unusual under a 5% location-error screening benchmark. It is not a model of
 * honesty and must never be presented as proof of intent or misconduct.
 */
export const OUT_OF_STATE_SCREENING_RATE = 0.05;
export const OUT_OF_STATE_SIGNIFICANCE = 0.01;
export const BOUNDARY_TOLERANCE_M = 100;

export interface ChecklistLocationAuditInput {
  id: string;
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
  submitted?: string;
}

export type LocationAuditVerdict =
  | "accuracy-plausible"
  | "isolated-inconclusive"
  | "repeated-investigate"
  | "insufficient-evidence";

export interface ChecklistLocationAuditFinding extends ChecklistLocationAuditInput {
  actualState: string | null;
  actualLga: string | null;
  actualWard: string | null;
  actualCommunity: string | null;
  nearestSettlementM: number | null;
  distanceToReportedStateM: number | null;
  teamChecked: number;
  teamOutsideState: number;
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

export interface ChecklistLocationAuditReport {
  findings: ChecklistLocationAuditFinding[];
  clusters: ChecklistLocationAuditCluster[];
}

const teamKey = (row: ChecklistLocationAuditInput) =>
  `${row.monitor.trim().toLowerCase()}|${row.supervisor.trim().toLowerCase()}|${row.designation?.trim().toLowerCase() ?? ""}`;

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
  accuracyPlausible: boolean,
  outsideCount: number,
  pValue: number,
  accuracyRecorded: boolean,
): Pick<ChecklistLocationAuditFinding, "verdict" | "verdictLabel" | "explanation"> {
  if (accuracyPlausible) {
    return {
      verdict: "accuracy-plausible",
      verdictLabel: "Accuracy or boundary explanation plausible",
      explanation: accuracyRecorded
        ? "The device accuracy radius and the 100 m boundary tolerance can reach the reported State. Treat this as location uncertainty, not evidence of misconduct."
        : "The point is within 100 m of the reported State boundary, but device accuracy was not recorded. Boundary precision remains plausible; no misconduct inference is supported.",
    };
  }
  if (outsideCount >= 3 && pValue < OUT_OF_STATE_SIGNIFICANCE) {
    return {
      verdict: "repeated-investigate",
      verdictLabel: "Statistically unusual repetition — investigate",
      explanation: `This monitoring team has ${outsideCount} out-of-State records; the exact binomial screening p-value is below 1%. This supports field verification, not a conclusion about motive or honesty.`,
    };
  }
  if (outsideCount === 1) {
    return {
      verdict: "isolated-inconclusive",
      verdictLabel: "Isolated mismatch — inconclusive",
      explanation: "One out-of-State capture does not pass the repeated-mismatch screening rule. Recheck the source form, device accuracy and field itinerary.",
    };
  }
  return {
    verdict: "insufficient-evidence",
    verdictLabel: "Repeated mismatch — statistically inconclusive",
    explanation: "The mismatches do not pass the 1% repeated-mismatch screening threshold. This is neither proof of an accuracy problem nor proof of misconduct.",
  };
}

function clusterFindings(findings: ChecklistLocationAuditFinding[]): ChecklistLocationAuditCluster[] {
  const groups = new Map<string, ChecklistLocationAuditFinding[]>();
  for (const finding of findings) {
    // About 11 m at Nigeria's latitudes; this identifies shared capture spots,
    // not arbitrary geographic clusters whose centres could mislead reviewers.
    const key = `${finding.lat.toFixed(4)}|${finding.lng.toFixed(4)}`;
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
      : rows.every((row) => row.verdict === "accuracy-plausible")
        ? "accuracy-plausible"
        : "insufficient-evidence",
  })).sort((a, b) => b.count - a.count);
}

export function analyseChecklistLocations(
  inputs: readonly ChecklistLocationAuditInput[],
  lgas: readonly AdminBoundary[],
  states: readonly AdminBoundary[],
): ChecklistLocationAuditReport {
  const teams = new Map<string, { checked: number; outside: number }>();
  for (const input of inputs) {
    const key = teamKey(input);
    const team = teams.get(key) ?? { checked: 0, outside: 0 };
    team.checked++;
    teams.set(key, team);
  }

  const located = inputs.map((input) => {
    const found = lgas.find((feature) => geometryContains(feature.geometry as never, input.lat, input.lng)) ?? null;
    const reported = states.find((feature) => normState(feature.properties.state) === normState(input.reportedState)) ?? null;
    const insideReported = reported
      ? geometryContains(reported.geometry as never, input.lat, input.lng)
      : !!found && normState(found.properties.state) === normState(input.reportedState);
    if (insideReported || !input.reportedState.trim()) return null;
    if (found && normState(found.properties.state) === normState(input.reportedState)) return null;
    const key = teamKey(input);
    teams.get(key)!.outside++;
    const distanceToReportedStateM = reported
      ? Math.round(kmToPolygon(reported.geometry, input.lat, input.lng) * 1000)
      : null;
    const accuracyAllowance = input.accuracy == null ? 0 : Math.max(0, input.accuracy);
    const accuracyPlausible = distanceToReportedStateM != null
      && distanceToReportedStateM <= accuracyAllowance + BOUNDARY_TOLERANCE_M;
    return { input, found, distanceToReportedStateM, accuracyPlausible };
  });

  const findings = located.flatMap((item) => {
    if (!item) return [];
    const { input, found, distanceToReportedStateM, accuracyPlausible } = item;
    const team = teams.get(teamKey(input))!;
    const pValue = outOfStateUpperTail(team.outside, team.checked);
    return [{
      ...input,
      actualState: found?.properties.state ?? null,
      actualLga: found?.properties.lga ?? null,
      actualWard: null,
      actualCommunity: null,
      nearestSettlementM: null,
      distanceToReportedStateM,
      teamChecked: team.checked,
      teamOutsideState: team.outside,
      pValue,
      ...verdictFor(accuracyPlausible, team.outside, pValue, input.accuracy != null),
    }];
  }).sort((a, b) => a.pValue - b.pValue || b.teamOutsideState - a.teamOutsideState || a.id.localeCompare(b.id));

  return { findings, clusters: clusterFindings(findings) };
}

/** Add Ward/community evidence without confusing a nearest settlement with an exact observation. */
export async function enrichChecklistLocationAudit(
  report: ChecklistLocationAuditReport,
): Promise<ChecklistLocationAuditReport> {
  const cache = new Map<string, Awaited<ReturnType<typeof nearestGrid3Settlement>>>();
  for (const finding of report.findings) {
    const key = `${finding.lat.toFixed(5)}|${finding.lng.toFixed(5)}`;
    if (!cache.has(key)) cache.set(key, await nearestGrid3Settlement(finding.lat, finding.lng, 25000));
    const nearest = cache.get(key);
    if (!nearest) continue;
    // Never borrow a place name from a different boundary-derived admin area.
    if (finding.actualState && normState(nearest.state) !== normState(finding.actualState)) continue;
    if (finding.actualLga && normLga(nearest.lga) !== normLga(finding.actualLga)) continue;
    finding.actualWard = nearest.ward || null;
    finding.actualCommunity = nearest.settlement || null;
    finding.nearestSettlementM = nearest.distanceM;
  }
  return { findings: report.findings, clusters: clusterFindings(report.findings) };
}

export const LOCATION_INTENT_VERDICT =
  "Evasion of responsibility or dishonesty is not established by GPS evidence. Verify field attendance, source forms, device logs and staff explanations before making any personnel finding.";
