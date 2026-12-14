import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { COMMUNITY_EVIDENCE_LIMITATION, fetchCommunityEvidence } from "@/lib/isc/checklistCommunityEvidence";
import type { ChecklistLocationAuditFinding } from "@/lib/isc/checklistLocationAudit";

export const communityEvidenceKey = (scope: string, finding: ChecklistLocationAuditFinding) => ["checklist-community-evidence", scope, finding.lat, finding.lng, finding.actualCommunity];
export default function ChecklistAuditCommunity({ finding, scope }: { finding: ChecklistLocationAuditFinding; scope: string }) {
  const [requested, setRequested] = useState(false);
  const evidence = useQuery({ queryKey: communityEvidenceKey(scope, finding), queryFn: ({ signal }) => fetchCommunityEvidence(finding.lat, finding.lng, finding.actualCommunity, signal), enabled: requested, retry: false, staleTime: Infinity, gcTime: 30 * 60 * 1000, refetchOnWindowFocus: false, refetchOnReconnect: false });
  const data = evidence.data;
  return <div className="mt-3 rounded-lg border bg-muted/10 p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="font-semibold">OpenStreetMap community corroboration</p>
      <Button type="button" size="sm" variant="outline" disabled={evidence.isFetching} onClick={() => { if (requested || data) void evidence.refetch(); else setRequested(true); }}>{evidence.isFetching ? "Checking public map…" : data ? "Recheck community evidence" : "Check community with OpenStreetMap"}</Button>
    </div>
    {!data && !evidence.isFetching && <p className="mt-2 text-muted-foreground">Optional manual check: sends this GPS coordinate to the public map service, never staff names or source submissions. No bulk checks run during dashboard loading.</p>}
    <a className="mt-2 inline-block text-primary underline" href={`https://www.openstreetmap.org/?mlat=${finding.lat}&mlon=${finding.lng}#map=18/${finding.lat}/${finding.lng}`} target="_blank" rel="noopener noreferrer">Review captured GPS directly on OpenStreetMap</a>
    {evidence.isError && <p role="alert" className="mt-2 text-destructive">{evidence.error instanceof Error ? evidence.error.message : "Public map check unavailable. Retry later."}</p>}
    {data && <div className="mt-2 space-y-2 text-muted-foreground">
      <p className="font-semibold text-foreground">{data.status === "mapped-area" ? `Mapped community: ${data.suggestedCommunity} — subject to corroboration` : data.status === "ambiguous" ? "Overlapping community names — assignment withheld" : data.status === "nearby-only" ? "Nearby named places only — capture community not established" : "No usable community reference — capture community not established"}</p>
      {data.grid3Agreement !== "not-comparable" && <p>{data.grid3Agreement === "name-agrees" ? "OSM mapped-area and nearest GRID3 names agree; this supports corroboration, not proof of attendance." : "OSM mapped-area and nearest GRID3 names differ; investigate spelling, boundaries and local identity before assigning a community."}</p>}
      <ul className="space-y-1">{data.candidates.map(c => <li key={c.sourceUrl}><a href={c.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-primary underline">{c.name}</a> · {c.kind} · {c.basis === "mapped-area" ? "coordinate inside OSM mapped area; accuracy radius not verified" : `nearby place label, ${c.distanceM?.toLocaleString()} m away`}{c.editedAt ? ` · edited ${c.editedAt}` : ""}</li>)}</ul>
      <p>Retrieved {data.retrievedAt}{data.osmDataAt ? ` · OSM data timestamp ${data.osmDataAt}` : " · source timestamp not supplied"}. Timestamp is not a field visit or imagery date.</p>
      <p>OSM generated-area timestamp: {data.osmAreaDataAt || "not supplied"}. Generated areas may lag behind the source map edits.</p>
      <p>{COMMUNITY_EVIDENCE_LIMITATION}</p>
      <p>© OpenStreetMap contributors · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="text-primary underline">ODbL attribution and licence</a>. Checked results are included in Download all evidence (CSV); unchecked findings remain explicitly unrequested.</p>
    </div>}
  </div>;
}