import { useTableSort } from './tableSort';
import { useEffect, useMemo, useState } from "react";
import { Copy, ExternalLink, Loader2, Route, Search, Users } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { communityDistancePage, formatCommunityDistance, normalizePlace, type CommunityVisit, type DuplicateCommunityGroup, type DuplicateCommunityReport, type DuplicateVisit } from "@/lib/isc/duplicateCommunities";
import { resolveChecklistValue } from "./checklistSchema";
import { TablePagination, usePagedRows } from "./tablePagination";

type Row = Record<string, unknown>;
const text = (v: unknown) => String(v ?? "").trim();
const monitorLabel = { same: "Same monitor", different: "Different monitors", unknown: "Monitor evidence incomplete" };

/** Parent checklist submissions only: respondent/household GPS never becomes a community visit. */
export function buildCommunityVisits(parents: Row[]): CommunityVisit[] {
  const visits: CommunityVisit[] = [];
  parents.forEach((p, i) => {
    if (p["parent_id"] != null || p["_parent_id"] != null || p["respondent_index"] != null || p["GPS_of_Household"] != null) return;
    const designation = text(resolveChecklistValue("Designation", p["Designation"]) || p["Designation"]);
    if (normalizePlace(designation) !== "independent monitor") return;
    const monitor = text(resolveChecklistValue("Independent_Monitor_s_Name", p["Independent_Monitor_s_Name"]) || p["Independent_Monitor_s_Name"]);
    visits.push({ id: text(p["_id"]) || `visit-${i}`, name: text(p["COMMUNITIES"]), facility: text(p["FLHF"]),
      state: text(p["State"]), lga: text(p["LGA"]), ward: text(p["Ward"]),
      monitor, date: text(p["_submission_time"]), gps: p["GPS"] ?? p["_geolocation"] });
  });
  return visits;
}
function Coordinate({ visit }: { visit: DuplicateVisit }) {
  return visit.point ? <a href={`https://www.google.com/maps?q=${visit.point.lat},${visit.point.lng}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-mono text-primary hover:underline">{visit.point.lat.toFixed(5)}, {visit.point.lng.toFixed(5)}<ExternalLink className="h-3 w-3" /><span className="sr-only">Open recorded location</span></a> : <span className="text-muted-foreground">GPS not recorded</span>;
}
function GroupDetail({ group, close }: { group: DuplicateCommunityGroup; close: () => void }) {
  const visitSort = useTableSort(group.visits,[...['id','date','name','facility','monitor'].map(key=>({key,label:({id:'Checklist',date:'Submission date',name:'Community',facility:'FLHF',monitor:'Independent Monitor'})[key]!,value:(v:DuplicateVisit)=>(v as Record<string, any>)[key]})),{key:'lat',label:('Latitude')!,value:v=>v.point?.lat},{key:'lng',label:('Longitude')!,value:v=>v.point?.lng}], 'duplicate-visits');
  const visits = usePagedRows(visitSort.rows, 10);
  const pairSort = useTableSort(group.visits,[{key:'id',label:'Checklist identifier',value:v=>v.id},{key:'date',label:'Checklist date',value:v=>v.date},{key:'monitor',label:'Independent Monitor',value:v=>v.monitor},{key:'name',label:'Community name',value:v=>v.name}], 'distance-pairs');
  const [distancePage, setDistancePage] = useState(1);
  const distances = useMemo(() => communityDistancePage(pairSort.rows, distancePage, 20), [pairSort.rows, distancePage]);
  useEffect(() => setDistancePage(1), [pairSort.rows]);
  return <section aria-label="Community match details" className="w-full min-w-0 max-w-full space-y-4 rounded-xl border border-primary/30 bg-primary/5 p-4">
    <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="text-sm font-bold">{group.name} · checklist evidence</h3><p className="mt-1 text-xs text-muted-foreground">{group.ward} · {group.lga} · {group.state} · {group.visits.length.toLocaleString()} checklist submissions</p></div><Button variant="outline" size="sm" onClick={close}>Close details</Button></div>
    {visitSort.controls}<div className="w-full min-w-0 max-w-full overflow-x-auto rounded-lg border bg-background"><table className="w-full min-w-[760px] text-xs"><thead className="bg-muted/60 text-left"><tr>{["Checklist / submission date", "Recorded community", "Recorded FLHF", "Independent Monitor", "Recorded community GPS"].map((h) => <th key={h} className="px-3 py-3">{h}</th>)}</tr></thead><tbody>{visits.pageRows.map((v, i) => <tr key={`${v.id}-${i}`} className="border-t align-top even:bg-muted/20"><td className="px-3 py-3"><div className="font-semibold">{v.id}</div><div className="text-muted-foreground">{v.date ? v.date.replace("T", " ").slice(0, 19) : "Date not recorded"}</div></td><td className="px-3 py-3">{v.name}</td><td className="px-3 py-3">{v.facility}</td><td className="px-3 py-3 font-medium">{v.monitor || "Name not recorded"}</td><td className="px-3 py-3"><Coordinate visit={v} />{v.point?.accuracy != null && <div className="mt-1 text-muted-foreground">Device accuracy ±{v.point.accuracy.toFixed(0)} m</div>}</td></tr>)}</tbody></table></div>
    <TablePagination page={visits.page} pageSize={10} total={group.visits.length} onPage={visits.setPage} />
    <h4 className="flex items-center gap-2 text-sm font-bold"><Route className="h-4 w-4 text-primary" /> Pairwise community GPS distances <Badge variant="secondary">{distances.total.toLocaleString()} checklist pairs</Badge></h4>
    {pairSort.controls}<p className="text-xs text-muted-foreground">Pairs follow the selected checklist order, from then to; distances are calculated only for the displayed page.</p><div className="w-full min-w-0 max-w-full overflow-x-auto rounded-lg border bg-background"><table className="w-full min-w-[640px] text-xs"><thead className="bg-muted/60 text-left"><tr><th className="px-3 py-3">From checklist</th><th className="px-3 py-3">To checklist</th><th className="px-3 py-3">Monitor comparison</th><th className="px-3 py-3 text-right">Haversine distance</th></tr></thead><tbody>{distances.rows.map((r, i) => <tr key={`${distancePage}-${i}`} className="border-t align-top even:bg-muted/20"><td className="px-3 py-3"><b>{r.a.name}</b><div className="text-muted-foreground">{r.a.id} · {r.a.monitor || "Monitor name not recorded"}</div><Coordinate visit={r.a} /></td><td className="px-3 py-3"><b>{r.b.name}</b><div className="text-muted-foreground">{r.b.id} · {r.b.monitor || "Monitor name not recorded"}</div><Coordinate visit={r.b} /></td><td className="px-3 py-3">{!r.a.monitor || !r.b.monitor ? "Not established" : normalizePlace(r.a.monitor) === normalizePlace(r.b.monitor) ? "Same monitor" : "Different monitors"}</td><td className="px-3 py-3 text-right font-semibold tabular-nums">{formatCommunityDistance(r.metres)}</td></tr>)}</tbody></table></div>
    <TablePagination page={distancePage} pageSize={20} total={distances.total} onPage={setDistancePage} />
    <p className="text-[11px] text-muted-foreground">Straight-line great-circle distances between recorded community GPS points (Haversine, Earth radius 6,371.0088 km), not travel distances or FLHF-to-community distances. Missing GPS is never treated as zero; device accuracy can exceed a small separation.</p>
  </section>;
}
export default function ChecklistDuplicateCommunities({ parents }: { parents: Row[] }) {
  const [report, setReport] = useState<DuplicateCommunityReport | null>(null);
  const [error, setError] = useState(""); const [retry, setRetry] = useState(0);
  const [query, setQuery] = useState(""); const [filter, setFilter] = useState("all"); const [selected, setSelected] = useState<string | null>(null);
  useEffect(() => {
    let active = true; let worker: Worker | undefined;
    setReport(null); setError(""); setSelected(null);
    try {
      worker = new Worker(new URL("./duplicateCommunities.worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (e: MessageEvent<{ report?: DuplicateCommunityReport | undefined; error?: string | undefined }>) => {
        if (!active) return;
        if (e.data.report) setReport(e.data.report); else setError(e.data.error || "Community matching could not finish. Please retry.");
        worker?.terminate();
      };
      worker.onerror = (e) => { e.preventDefault(); if (active) setError("Community matching could not start. Please retry."); worker?.terminate(); };
      worker.postMessage(buildCommunityVisits(parents));
    } catch { setError("Community matching could not start. Please retry."); worker?.terminate(); }
    return () => { active = false; worker?.terminate(); };
  }, [parents, retry]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (report?.groups ?? []).filter((g) => (filter === "all" || g.monitorType === filter || g.match === filter) && (!q || [g.state, g.lga, g.ward, ...g.names, ...g.facilities, ...g.monitors].join(" ").toLowerCase().includes(q)));
  }, [report, query, filter]);
  const sort = useTableSort(filtered,[{key:'name',label:'Community',value:g=>g.name},{key:'ward',label:'Ward',value:g=>g.ward},{key:'lga',label:'LGA',value:g=>g.lga},{key:'state',label:'State',value:g=>g.state},{key:'flhf',label:'FLHF',value:g=>g.facilities.join(' ')},{key:'monitors',label:'Independent Monitor names',value:g=>g.monitors.join(' ')},{key:'visits',label:'Checklist submissions',value:g=>g.visits.length},{key:'gps',label:'Distinct community GPS',value:g=>g.uniquePoints},{key:'similarity',label:'Match similarity',value:g=>g.similarity}], 'duplicate-communities');
  const pages = usePagedRows(sort.rows, 10);
  const detail = filtered.find((g) => g.id === selected);
  const metrics = useMemo(() => report ? [
    ["Likely same-community groups", report.groups.length], ["Checklist submissions", report.groups.reduce((n, g) => n + g.visits.length, 0)],
    ["Across different monitors", report.groups.filter((g) => g.monitorType === "different").length], ["Spelling-variant groups", report.groups.filter((g) => g.match === "fuzzy").length],
  ] as const : [], [report]);
  return <Card className="w-full min-w-0 max-w-full overflow-hidden border-primary/20 shadow-xs" style={{ contain: "inline-size layout paint" }} aria-label="Duplicate community review">
    <CardHeader className="bg-[linear-gradient(120deg,hsl(var(--chart-primary)),hsl(var(--chart-secondary)))] text-primary-foreground"><div className="flex flex-wrap items-center justify-between gap-3"><div><CardTitle className="flex items-center gap-2 text-base text-primary-foreground"><Copy className="h-5 w-5" /> Same & duplicate community review</CardTitle><p className="mt-2 max-w-2xl text-xs text-primary-foreground/85">Compare only communities submitted more than once by Independent Monitors, within the same ward and FLHF—even when spellings differ slightly.</p></div><Badge className="border-primary-foreground/30 bg-primary-foreground/15 text-primary-foreground" variant="outline">Independent Monitor checklists · no records changed</Badge></div></CardHeader>
    <CardContent className="min-w-0 max-w-full space-y-4 p-4">
      {!report && !error && <div role="status" className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Matching communities and FLHFs…</div>}
      {error && <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-destructive">{error}<Button size="sm" variant="outline" onClick={() => setRetry((r) => r + 1)}>Retry community review</Button></div>}
      {report && <>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{metrics.map(([label, value]) => <div key={label} className="rounded-xl border bg-muted/25 p-3"><div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</div><div className="mt-1 text-2xl font-bold tabular-nums text-primary">{value.toLocaleString()}</div></div>)}</div>
        <div className="flex flex-wrap gap-2"><div className="relative min-w-[180px] flex-1"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input aria-label="Search duplicate communities" placeholder="Search community, FLHF, ward or monitor" className="pl-9" value={query} onChange={(e) => setQuery(e.target.value)} /></div><select aria-label="Community match filter" className="h-10 rounded-md border bg-background px-3 text-xs" value={filter} onChange={(e) => setFilter(e.target.value)}><option value="all">All matched groups</option><option value="same">Same monitor</option><option value="different">Different monitors</option><option value="unknown">Monitor evidence incomplete</option><option value="fuzzy">Spelling variants</option><option value="exact">Exact-name repeats</option></select></div>
        {sort.controls}{!filtered.length ? <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground"><Users className="mx-auto mb-2 h-6 w-6" />{report.groups.length ? "No matched communities fit this search." : "No repeated Independent Monitor checklist communities found within a complete ward and FLHF scope."}</div> : <div className="w-full min-w-0 max-w-full overflow-x-auto rounded-xl border"><table className="w-full min-w-[850px] text-xs"><thead className="bg-muted/60 text-left text-[10px] uppercase tracking-wide text-muted-foreground"><tr>{["Community / match", "Ward · LGA · State", "FLHF spellings", "Independent Monitors", "Checklists / community GPS", "Review"].map((h) => <th key={h} className="px-4 py-3">{h}</th>)}</tr></thead><tbody>{pages.pageRows.map((g) => <tr key={g.id} className="border-t align-top even:bg-muted/20"><td className="px-4 py-4"><div className="font-bold">{g.name}</div><Badge className="mt-2" variant={g.match === "fuzzy" ? "default" : "secondary"}>{g.match === "fuzzy" ? `Fuzzy · ${Math.round(g.similarity * 100)}% minimum similarity` : "Exact-name repeat"}</Badge><div className="mt-2 text-muted-foreground">{g.names.slice(0, 3).join(" · ")}{g.names.length > 3 ? ` +${g.names.length - 3} more` : ""}</div></td><td className="px-4 py-4"><b>{g.ward}</b><div className="mt-1 text-muted-foreground">{g.lga} · {g.state}</div></td><td className="px-4 py-4">{g.facilities.slice(0, 3).join(" · ")}{g.facilities.length > 3 ? ` +${g.facilities.length - 3} more` : ""}</td><td className="px-4 py-4"><Badge variant="outline">{monitorLabel[g.monitorType]}</Badge><ul className="mt-2 space-y-1" aria-label="Independent Monitor names">{g.monitors.length ? g.monitors.slice(0, 4).map((name) => <li key={name} className="font-medium text-foreground">{name}</li>) : <li className="text-muted-foreground">Names not recorded</li>}</ul>{g.monitors.length > 4 && <div className="mt-1 text-muted-foreground">+{g.monitors.length - 4} more in checklist evidence</div>}{g.missingMonitors > 0 && <div className="mt-1 text-muted-foreground">{g.missingMonitors} submissions without monitor names</div>}</td><td className="px-4 py-4 tabular-nums"><b>{g.visits.length.toLocaleString()} checklist submissions</b><div className="mt-1 text-muted-foreground">{g.uniquePoints.toLocaleString()} distinct community GPS points</div>{g.missingGps > 0 && <div className="mt-1 text-muted-foreground">{g.missingGps} without community GPS</div>}</td><td className="px-4 py-4"><Button size="sm" variant="outline" aria-expanded={selected === g.id} onClick={() => setSelected(selected === g.id ? null : g.id)}>Visits & distances</Button></td></tr>)}</tbody></table></div>}
        <TablePagination page={pages.page} pageSize={10} total={filtered.length} onPage={pages.setPage} />
        {detail && <GroupDetail key={detail.id} group={detail} close={() => setSelected(null)} />}
        <div className="rounded-lg bg-muted/40 p-3 text-[11px] leading-relaxed text-muted-foreground"><b className="text-foreground">How to interpret this review:</b> {report.checked.toLocaleString()} Independent Monitor checklist submissions compared; {report.excluded.toLocaleString()} excluded because community, FLHF or administrative names are missing. Only parent checklists with the Independent Monitor designation enter matching, and only communities with at least two qualifying submissions appear. Household/respondent interviews and their GPS captures are never counted as submissions or distinct communities. State/LGA/ward must match after punctuation and case normalization. Community similarity ≥88% and FLHF similarity ≥85%; facility abbreviations are normalized. Each spelling must match every spelling in its group—no loose match chains. Numbered communities remain distinct. Recorded monitor names are shown separately and never fuzzy-merged. Repeated submissions may be legitimate follow-up; neither a name match nor shared GPS proves duplication.</div>
      </>}
    </CardContent>
  </Card>;
}
