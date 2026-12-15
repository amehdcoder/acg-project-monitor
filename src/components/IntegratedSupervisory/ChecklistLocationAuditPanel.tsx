import { MdaExportGate } from "./MdaLensBoundary";
import { AlertTriangle, CheckCircle2, Download, Loader2, MapPin, RefreshCw, ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LOCATION_INTENT_VERDICT, type ChecklistLocationAuditFinding } from "@/lib/isc/checklistLocationAudit";
import { downloadChecklistLocationAuditCsv } from "@/lib/isc/checklistLocationAuditExport";
import type { useChecklistLocationAudit } from "./useChecklistLocationAudit";
import { AUDIT_WARD_REFERENCE_URL } from "@/lib/isc/checklistWardEvidence";
import { lazy, Suspense, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import ChecklistAuditCommunity, { communityEvidenceKey } from "./ChecklistAuditCommunity";
import type { CommunityEvidence } from "@/lib/isc/checklistCommunityEvidence";
const AuditImagery = lazy(() => import("./ChecklistAuditImagery"));

const place = (state: string | null, lga: string | null, ward: string | null, community: string | null) =>
  [state || "State not established", lga || "LGA not established", ward || "Ward not established", community || "No reliable nearby community"].join(" → ");

const distance = (metres: number | null) => metres == null
  ? "distance unavailable"
  : metres >= 1000 ? `approx. ${(metres / 1000).toFixed(1)} km to reported State` : `approx. ${metres} m to reported State`;

const screeningProbability = (finding: ChecklistLocationAuditFinding) => !finding.reportedStateResolved
  ? "repetition screen not applicable"
  : `screening p=${finding.pValue < 0.001 ? "<0.001" : finding.pValue.toFixed(3)}`;

const DECISION_LABEL = { priority: "Priority verification", review: "Review needed", uncertain: "Uncertain evidence" } as const;
const COMPLETENESS_LABEL = { complete: "Complete evidence", partial: "Partial evidence", limited: "Limited evidence" } as const;

function Finding({ finding, scope, onInspect }: { finding: ChecklistLocationAuditFinding; scope: string; onInspect: () => void }) {
  return (
    <li className="rounded-lg border bg-background p-3 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-foreground">{finding.monitor || finding.supervisor || `Location finding ${finding.id}`}</p>
          <p className="mt-0.5 text-muted-foreground">
            {[finding.monitor && `Independent Monitor: ${finding.monitor}`, finding.supervisor && `Supervisor: ${finding.supervisor}`].filter(Boolean).join(" · ")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant={finding.decisionLevel === "priority" ? "destructive" : "secondary"}>{finding.verdictLabel}</Badge>
          <Badge variant="outline">{DECISION_LABEL[finding.decisionLevel]}</Badge>
          <Badge variant="outline">{COMPLETENESS_LABEL[finding.evidenceCompleteness]}</Badge>
        </div>
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <div className="rounded-md bg-muted/40 p-2"><span className="font-semibold">Reported:</span> {place(finding.reportedState, finding.reportedLga, finding.reportedWard, finding.reportedCommunity)}</div>
        <div className="rounded-md bg-muted/40 p-2"><span className="font-semibold">GPS polygon evidence:</span> {[finding.actualState, finding.actualLga, finding.actualWard].filter(Boolean).join(" → ") || "Location unresolved"}</div>
      </div>
      <div className="mt-2 rounded-md border p-2 text-[11px] text-muted-foreground">
        <p><span className="font-semibold text-foreground">Ward verification:</span> {finding.wardEvidence?.status === "contained" ? "Coordinate contained in one GRID3 ward polygon" : finding.wardEvidence?.status === "boundary-uncertain" ? "Coordinate contained; accuracy/boundary tolerance may cross the ward edge" : finding.wardEvidence?.status === "reference-conflict" ? "Conflicting polygons — ward withheld pending review" : "Online ward reference unavailable — ward not confirmed"}.</p>
        {finding.actualCommunity && <p className="mt-1"><span className="font-semibold text-foreground">Nearest named community:</span> {finding.actualCommunity}{finding.registryWard ? ` (${finding.registryWard} registry ward)` : ""} · {finding.nearestSettlementM?.toLocaleString()} m from GPS. Proximity does not establish the community visited.</p>}
        {finding.wardEvidence?.featureId && <p className="mt-1">GRID3 feature {finding.wardEvidence.featureId} · retrieved {finding.wardEvidence.retrievedAt}{finding.wardEvidence.sourceDate ? ` · source date ${finding.wardEvidence.sourceDate}` : ""}.</p>}
      </div>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <div className="rounded-md border p-2"><p className="text-[10px] font-semibold uppercase tracking-wide text-foreground">GPS point judgement</p><p className="mt-1 leading-relaxed text-muted-foreground">{finding.evidenceBasis}</p></div>
        <div className="rounded-md border p-2"><p className="text-[10px] font-semibold uppercase tracking-wide text-foreground">Team pattern · {finding.teamPatternLabel}</p><p className="mt-1 leading-relaxed text-muted-foreground">{finding.teamPatternExplanation}</p></div>
      </div>
      <p className="mt-2 rounded-md bg-primary/5 p-2 leading-relaxed text-muted-foreground"><span className="font-semibold text-foreground">Recommended action:</span> {finding.recommendedAction}</p>
      <dl className="mt-2 grid gap-x-4 gap-y-1 text-[11px] text-muted-foreground sm:grid-cols-2">
        <div><dt className="inline font-semibold text-foreground">Source submission ID: </dt><dd className="inline break-all">{finding.sourceRecordId || "Not recorded"}</dd></div>
        <div><dt className="inline font-semibold text-foreground">Map point ID: </dt><dd className="inline break-all">{finding.id}</dd></div>
        <div><dt className="inline font-semibold text-foreground">Observed GPS: </dt><dd className="inline font-mono">{finding.lat.toFixed(6)}, {finding.lng.toFixed(6)}</dd></div>
        <div><dt className="inline font-semibold text-foreground">Submission time: </dt><dd className="inline">{finding.submitted || "Not recorded"} (not necessarily the GPS fix time)</dd></div>
        <div><dt className="inline font-semibold text-foreground">Device accuracy: </dt><dd className="inline">{finding.accuracy == null ? "Not recorded" : `±${Math.round(finding.accuracy)} m`}</dd></div>
      </dl>
      <p className="mt-2 text-[11px] text-muted-foreground">
        {distance(finding.distanceToReportedStateM)}
        {" · "}{finding.teamOutsideState} of {finding.teamChecked} team records outside State
        {" · "}{finding.teamOutsideCaptureSpots} of {finding.teamCaptureSpots} distinct capture spots
        {" · "}{screeningProbability(finding)}
        {finding.nearestSettlementM != null ? ` · nearest named community ${finding.nearestSettlementM.toLocaleString()} m away` : ""}
      </p>
      <ChecklistAuditCommunity finding={finding} scope={scope} />
      <Button type="button" size="sm" variant="outline" className="mt-3" onClick={onInspect}>Inspect satellite and pegman</Button>
    </li>
  );
}

export default function ChecklistLocationAuditPanel({ audit }: { audit: ReturnType<typeof useChecklistLocationAudit> }) {
  const queryClient = useQueryClient();
  const [sessionScope] = useState(() => crypto.randomUUID());
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<ChecklistLocationAuditFinding | null>(null);
  const scope = `${sessionScope}:${audit.report.meta.evidenceHash || audit.report.meta.generatedAt}`;
  const currentPage = Math.min(page, Math.max(0, Math.ceil(audit.report.findings.length / 12) - 1));
  const exportEvidence = () => downloadChecklistLocationAuditCsv({ ...audit.report, findings: audit.report.findings.map(finding => ({ ...finding, communityEvidence: queryClient.getQueryData<CommunityEvidence>(communityEvidenceKey(scope, finding)) })) });
  if (audit.status === "idle") return null;
  const count = audit.report.findings.length;
  const repeated = audit.report.findings.filter((finding) => finding.decisionLevel === "priority").length;
  const review = audit.report.findings.filter((finding) => finding.decisionLevel === "review").length;
  const plausible = audit.report.findings.filter((finding) => finding.decisionLevel === "uncertain").length;
  const unresolved = audit.report.findings.filter((finding) => finding.verdict === "source-geography-unresolved").length;
  return (
    <section className="overflow-hidden rounded-xl border bg-card text-foreground" aria-label="Out-of-State GPS audit">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-muted/30 px-4 py-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-bold"><ShieldAlert className="h-4 w-4 text-primary" /> Out-of-State GPS audit</h3>
          <p className="mt-1 text-[11px] text-muted-foreground">COD State/LGA and GRID3 ward evidence, with optional OpenStreetMap community corroboration and satellite inspection.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {audit.status === "loading" && <Badge variant="secondary"><Loader2 className="mr-1 h-3 w-3 animate-spin" /> Auditing map locations</Badge>}
          {audit.status === "ready" && <Badge variant={count ? "destructive" : "secondary"}>{count.toLocaleString()} finding{count === 1 ? "" : "s"}</Badge>}
          {audit.status === "ready" && count > 0 && (
            <MdaExportGate><Button type="button" variant="outline" size="sm" onClick={exportEvidence}>
              <Download className="mr-1.5 h-3.5 w-3.5" />Download all evidence (CSV)
            </Button></MdaExportGate>
          )}
        </div>
      </div>
      {audit.status === "error" && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs">
          <p className="flex items-center gap-2 text-destructive"><AlertTriangle className="h-4 w-4" />{audit.error}</p>
          <Button type="button" variant="outline" size="sm" onClick={audit.retry}><RefreshCw className="mr-1 h-3.5 w-3.5" />Retry location audit</Button>
        </div>
      )}
      {audit.status === "ready" && !count && <p className="flex items-center gap-2 p-4 text-xs text-muted-foreground"><CheckCircle2 className="h-4 w-4" />No mapped GPS point falls outside its reported State across {audit.report.meta.inputCount.toLocaleString()} mapped record{audit.report.meta.inputCount === 1 ? "" : "s"}.</p>}
      {count > 0 && (
        <div className="space-y-3 p-4">
          <div className="flex flex-wrap gap-2 text-[11px]">
            <Badge variant="outline">{repeated} priority verification</Badge>
            <Badge variant="outline">{review} review needed</Badge>
            <Badge variant="outline">{plausible} uncertain evidence</Badge>
            {unresolved > 0 && <Badge variant="outline">{unresolved} unresolved source geography</Badge>}
            <Badge variant="outline">{audit.report.clusters.length} shared-point clusters</Badge>
          </div>
          <div className="rounded-md border bg-muted/20 p-2.5 text-[11px] leading-relaxed text-muted-foreground">
            <p><span className="font-semibold text-foreground">Verification basis:</span> {audit.report.meta.inputCount.toLocaleString()} mapped inputs · {audit.report.meta.boundaryReference} · {audit.report.meta.settlementReference} · <a href={AUDIT_WARD_REFERENCE_URL} target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline">GRID3 ward reference and limitations</a>.</p>
            <p className="mt-1 break-all"><span className="font-semibold text-foreground">SHA-256 input fingerprint:</span> {audit.report.meta.evidenceHash || "Unavailable in this browser"}. Use the download to compare the exact inputs and every derived field.</p>
          </div>
          <p className="rounded-md border border-primary/20 bg-primary/5 p-2.5 text-[11px] leading-relaxed text-muted-foreground">{LOCATION_INTENT_VERDICT}</p>
          <details className="group">
            <summary className="cursor-pointer text-xs font-semibold text-primary">Review point and shared-point cluster findings</summary>
            <ul className="mt-3 space-y-2">
              {audit.report.findings.slice(currentPage * 12, (currentPage + 1) * 12).map((finding) => <Finding key={`${scope}:${finding.id}`} finding={finding} scope={scope} onInspect={() => setSelected(finding)} />)}
            </ul>
            {count > 12 && <div className="mt-3 flex flex-wrap items-center gap-2 text-xs"><Button type="button" size="sm" variant="outline" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous findings</Button><span>Findings {currentPage * 12 + 1}–{Math.min(count, (currentPage + 1) * 12)} of {count}</span><Button type="button" size="sm" variant="outline" disabled={(currentPage + 1) * 12 >= count} onClick={() => setPage(currentPage + 1)}>Next findings</Button><span>Download includes all findings and completed community checks.</span></div>}
            {audit.report.clusters.length > 0 && (
              <div className="mt-3 rounded-lg border p-3">
                <p className="flex items-center gap-2 text-xs font-semibold"><MapPin className="h-3.5 w-3.5" />Shared capture spots</p>
                <ul className="mt-2 space-y-1 text-[11px] text-muted-foreground">
                  {audit.report.clusters.slice(0, 6).map((cluster) => <li key={cluster.key}>{cluster.count} records at {cluster.lat.toFixed(5)}, {cluster.lng.toFixed(5)} · {[cluster.monitors.join(", "), cluster.supervisors.join(", ")].filter(Boolean).join(" / ")}</li>)}
                </ul>
              </div>
            )}
          </details>
          <p className="text-[10px] leading-relaxed text-muted-foreground">The p-value screens distinct capture spots against a 5% location-error benchmark at 1% significance. The benchmark is not a measured team error rate, independence is not guaranteed, and the result is not a probability of innocence or guilt. Coordinate/polygon results are reproducible; they do not certify device integrity, field attendance or intent. Ward names use polygon containment when available. GRID3 community names are nearest-registry evidence; optional OSM mapped-area evidence is qualified separately. Neither proves a visit. GRID3 v4.0 has documented gaps and known errors; conflicting or near-boundary results require review.</p>
        </div>
      )}
      {selected && audit.report.findings.includes(selected) && <Suspense fallback={<p role="status" className="p-4 text-xs">Opening satellite inspector…</p>}><AuditImagery finding={selected} onClose={() => setSelected(null)} /></Suspense>}
    </section>
  );
}
