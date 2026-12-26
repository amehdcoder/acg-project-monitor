import { MdaExportGate } from "./MdaLensBoundary";
import { neutralizeFormula } from "@/lib/security/csvSafe";
import { useTableSort } from './tableSort';
import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Crosshair, Download, ExternalLink, Loader2, MapPinOff, Search, ShieldCheck, Users } from "lucide-react";
import { GPS_FLAG_ORDER, LOW_ACCURACY_M, type GpsFlag, type GpsInput, type GpsQualitySummary, type GpsSource, type SharedCommunityPoint } from "@/lib/isc/checklistGpsQuality";
import { collector } from "./ChecklistMaps";
import { TablePagination, usePagedRows } from "./tablePagination";

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v ?? "").trim();
const fmtTime = (v: string) => { if (!v) return "Not recorded"; const d = new Date(v); return Number.isNaN(d.getTime()) ? v : d.toLocaleString(undefined, { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }); };
const spanOf = (a: string, b: string) => { const m = Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000); return Number.isFinite(m) && m > 0 ? (m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`) : ""; };

const FLAG_META: Record<GpsFlag, { label: string; hint: string; tone: string }> = {
  outside_nigeria: { label: "Outside Nigeria", hint: "GPS falls outside the country", tone: "bg-[hsl(var(--chart-danger))] text-primary-foreground" },
  other_state: { label: "Outside recorded State", hint: "GPS falls in another State", tone: "bg-[hsl(var(--chart-danger)/.85)] text-primary-foreground" },
  other_lga: { label: "Outside recorded LGA", hint: "GPS falls in another LGA of the same State", tone: "bg-[hsl(var(--chart-highlight))] text-foreground" },
  swapped: { label: "Latitude/longitude swapped", hint: "Valid only when the two numbers are reversed", tone: "bg-[hsl(var(--chart-accent))] text-primary-foreground" },
  same_point: { label: "Same point as other records", hint: "Captured at an identical spot (~1 m) as another record", tone: "bg-[hsl(var(--chart-secondary))] text-primary-foreground" },
  low_accuracy: { label: `Low accuracy (> ${LOW_ACCURACY_M} m)`, hint: "Device reported a weak GPS fix", tone: "bg-[hsl(var(--health-teal))] text-primary-foreground" },
  unverified_lga: { label: "LGA name not recognised", hint: "Recorded LGA is not an official LGA name, so only the State was checked", tone: "bg-muted text-muted-foreground" },
};

function buildInputs(parents: Row[], respondents: Row[]): GpsInput[] {
  const out: GpsInput[] = [];
  parents.forEach((p, i) => { const who = collector(p); out.push({
    id: s(p["_id"]) || `c${i}`, source: "community", name: s(p["COMMUNITIES"]) || "Community visit",
    state: s(p["State"]), lga: s(p["LGA"]), ward: s(p["Ward"]), collector: who.value, date: s(p["_submission_time"]).slice(0, 10),
    gps: p["GPS"] ?? p["_geolocation"],
    // Kobo `start` = checklist opened; `end` = first save on the device (draft, or finalization when never drafted).
    collectorRole: who.label, started: s(p["_start"] ?? p["start"]), concluded: s(p["_end"] ?? p["end"]) || s(p["_submission_time"]),
  }); });
  respondents.forEach((r, i) => out.push({
    id: `${s(r["_parent_id"] ?? r["_id"]) || "h"}-${i}`, source: "household", name: s(r["COMMUNITIES"]) || "Household",
    state: s(r["State"]), lga: s(r["LGA"]), ward: s(r["Ward"]), collector: collector(r).value, date: s(r["_submission_time"]).slice(0, 10),
    gps: r["GPS_of_Household"],
  }));
  return out;
}

export default function ChecklistGpsQuality({ parents, respondents }: { parents: Row[]; respondents: Row[] }) {
  const [report, setReport] = useState<GpsQualitySummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [flag, setFlag] = useState<GpsFlag | "all">("all");
  const [source, setSource] = useState<GpsSource | "all">("all");
  const [query, setQuery] = useState("");
  const [sharedPoints, setSharedPoints] = useState<SharedCommunityPoint[]>([]);
  const [retry, setRetry] = useState(0);
  const sharedFiltered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sharedPoints.filter((p) => !q || p.communities.some((c) => `${c.name} ${c.state} ${c.lga} ${c.ward}`.toLowerCase().includes(q)));
  }, [sharedPoints, query]);
  const sharedSort = useTableSort(sharedFiltered,[{key:'lat',label:'Latitude',value:p=>p.lat},{key:'lng',label:'Longitude',value:p=>p.lng},{key:'communities',label:'Distinct communities',value:p=>p.communities.length},{key:'names',label:'Community names',value:p=>p.communities.map(c=>c.name).join(' ')},{key:'visits',label:'Visits',value:p=>p.visits}], 'shared-gps');
  const sharedPages = usePagedRows(sharedSort.rows, 10);

  useEffect(() => {
    let live = true;
    let worker: Worker | undefined;
    setReport(null); setSharedPoints([]); setError(null);
    try {
      worker = new Worker(new URL("./checklistGpsQuality.worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (event: MessageEvent<{ report?: GpsQualitySummary | undefined; sharedPoints?: SharedCommunityPoint[] | undefined; error?: string | undefined }>) => {
        if (!live) return;
        if (event.data.report) {
          setReport(event.data.report);
          setSharedPoints(event.data.sharedPoints ?? []);
        } else setError(event.data.error || "Unable to check GPS data. Try again.");
        worker?.terminate();
      };
      worker.onerror = (event) => {
        event.preventDefault();
        if (live) setError("GPS checks could not start. Try again or reopen this page after reconnecting.");
        worker?.terminate();
      };
      worker.postMessage(buildInputs(parents, respondents));
    } catch {
      setError("GPS checks could not start. Try again or reopen this page after reconnecting.");
      worker?.terminate();
    }
    return () => { live = false; worker?.terminate(); };
  }, [parents, respondents, retry]);

  const filtered = useMemo(() => {
    if (!report) return [];
    const q = query.trim().toLowerCase();
    return report.rows.filter((r) => (flag === "all" || r.flags.includes(flag)) && (source === "all" || r.source === source)
      && (!q || `${r.name} ${r.lga} ${r.state} ${r.ward} ${r.collector}`.toLowerCase().includes(q)));
  }, [report, flag, source, query]);
  const sort = useTableSort(filtered,[{key:'issue',label:'Issue',value:r=>FLAG_META[r.primary].label},...['name','state','lga','ward','foundState','foundLga','lat','lng','accuracy','samePointCount','collector','date'].map(key=>({key,label:({name:'Place',state:'Recorded State',lga:'Recorded LGA',ward:'Ward',foundState:'GPS State',foundLga:'GPS LGA',lat:'Latitude',lng:'Longitude',accuracy:'Accuracy (m)',samePointCount:'Same-point records',collector:'Collector',date:'Date'})[key]!,value:(r:typeof filtered[number])=>(r as Record<string, any>)[key]}))], 'gps-quality');
  const { page, pageRows, setPage, pageSize } = usePagedRows(sort.rows, 50);

  const exportCsv = () => {
    const head = ["Issue", "All issues", "Source", "Name", "Recorded State", "Recorded LGA", "Ward", "GPS falls in State", "GPS falls in LGA", "Latitude", "Longitude", "Accuracy (m)", "Records at this point", "Collector", "Date"];
    const esc = (v: unknown) => `"${neutralizeFormula(v ?? "").replace(/"/g, '""')}"`;
    const lines = filtered.map((r) => [FLAG_META[r.primary].label, r.flags.map((f) => FLAG_META[f].label).join("; "), r.source, r.name, r.state, r.lga, r.ward,
      r.foundState ?? "Outside Nigeria", r.foundLga ?? "—", r.lat, r.lng, r.accuracy ?? "", r.samePointCount, r.collector, r.date].map(esc).join(","));
    const url = URL.createObjectURL(new Blob([[head.map(esc).join(","), ...lines].join("\n")], { type: "text/csv" }));
    const a = document.createElement("a"); a.href = url; a.download = "checklist-gps-quality.csv"; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <Card className="overflow-hidden border-border/50 shadow-xs">
      <CardHeader className="bg-[linear-gradient(135deg,hsl(var(--chart-primary))_0%,hsl(var(--chart-primary)/.82)_100%)] pb-4 text-primary-foreground">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base"><Crosshair className="h-5 w-5" /> GPS data quality</CardTitle>
            <p className="mt-1 text-xs text-primary-foreground/80">Every community visit and household GPS checked against official State and LGA boundaries.</p>
          </div>
          {report && (
            <div className="flex items-center gap-3 rounded-xl bg-primary-foreground/15 px-4 py-2">
              <ShieldCheck className="h-6 w-6" />
              <div><div className="text-2xl font-bold tabular-nums leading-none">{report.score}%</div><div className="text-[10px] uppercase tracking-wide text-primary-foreground/80">GPS quality score</div></div>
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4 p-4">
        {error && <div role="alert" className="flex flex-wrap items-center gap-3"><p className="text-sm text-destructive">{error}</p><Button variant="outline" size="sm" onClick={() => setRetry((n) => n + 1)}>Retry GPS checks</Button></div>}
        {!report && !error && <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground justify-center"><Loader2 className="h-4 w-4 animate-spin" /> Checking GPS against State and LGA boundaries…</div>}
        {report && <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ["Records checked", report.records], ["With GPS", report.withGps], ["No GPS captured", report.missing], ["Clean GPS", report.clean],
            ].map(([label, value]) => (
              <div key={label as string} className="rounded-lg border bg-muted/30 p-3">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</div>
                <div className="text-xl font-bold tabular-nums">{Number(value).toLocaleString()}</div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by GPS issue">
            <button type="button" onClick={() => setFlag("all")} className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${flag === "all" ? "bg-foreground text-background" : "bg-background"}`}>
              All issues · {report.rows.length.toLocaleString()}
            </button>
            {GPS_FLAG_ORDER.map((f) => (
              <button key={f} type="button" title={FLAG_META[f].hint} onClick={() => setFlag(f)} disabled={!report.counts[f]}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold disabled:opacity-40 ${FLAG_META[f].tone} ${flag === f ? "ring-2 ring-offset-2 ring-foreground" : ""}`}>
                {FLAG_META[f].label} · {report.counts[f].toLocaleString()}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search community, LGA, ward or collector" className="h-9 pl-8 text-xs" aria-label="Search GPS issues" />
            </div>
            <select value={source} onChange={(e) => setSource(e.target.value as GpsSource | "all")} aria-label="Record type" className="h-9 rounded-md border border-input bg-background px-2 text-xs">
              <option value="all">Communities and households</option><option value="community">Community visits</option><option value="household">Households</option>
            </select>
            <MdaExportGate><Button type="button" variant="outline" size="sm" className="h-9 text-xs" onClick={exportCsv} disabled={!filtered.length}><Download className="mr-1.5 h-3.5 w-3.5" /> Export CSV</Button></MdaExportGate>
          </div>

          {sort.controls}{filtered.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed py-10 text-sm text-muted-foreground"><MapPinOff className="h-6 w-6" /> No GPS issues match this view.</div>
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full min-w-[900px] text-xs">
                <thead className="bg-muted/60 text-left text-[10px] uppercase tracking-wide text-muted-foreground">
                  <tr><th className="px-3 py-2">#</th><th className="px-3 py-2">Issue</th><th className="px-3 py-2">Place</th><th className="px-3 py-2">Recorded</th><th className="px-3 py-2">GPS actually in</th><th className="px-3 py-2">Coordinates</th><th className="px-3 py-2 text-right">Same point</th><th className="px-3 py-2">Collector</th></tr>
                </thead>
                <tbody>
                  {pageRows.map((r, i) => (
                    <tr key={`${r.id}-${i}`} className="border-t odd:bg-background even:bg-muted/20 hover:bg-muted/40">
                      <td className="px-3 py-2 tabular-nums text-muted-foreground">{((page - 1) * pageSize + i + 1).toLocaleString()}</td>
                      <td className="px-3 py-2"><div className="flex flex-wrap gap-1">{r.flags.map((f) => <span key={f} title={FLAG_META[f].hint} className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${FLAG_META[f].tone}`}>{FLAG_META[f].label}</span>)}</div></td>
                      <td className="px-3 py-2"><div className="font-semibold">{r.name}</div><div className="text-[10px] text-muted-foreground">{r.source === "community" ? "Community visit" : "Household"}{r.date ? ` · ${r.date}` : ""}</div></td>
                      <td className="px-3 py-2">{r.lga || "—"}<div className="text-[10px] text-muted-foreground">{r.state || "—"}{r.ward ? ` · ${r.ward}` : ""}</div></td>
                      <td className="px-3 py-2">{r.foundState ? <>{r.foundLga}<div className="text-[10px] text-muted-foreground">{r.foundState}</div></> : <span className="font-semibold text-destructive">Outside Nigeria</span>}</td>
                      <td className="px-3 py-2 font-mono text-[11px]">
                        <a className="inline-flex items-center gap-1 text-primary hover:underline" href={`https://www.google.com/maps?q=${r.lat},${r.lng}`} target="_blank" rel="noopener noreferrer">{r.lat.toFixed(5)}, {r.lng.toFixed(5)}<ExternalLink className="h-3 w-3" /></a>
                        {r.accuracy != null && <div className="text-[10px] text-muted-foreground">± {Math.round(r.accuracy)} m</div>}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">{r.samePointCount > 1 ? <Badge variant="secondary">{r.samePointCount}</Badge> : "—"}</td>
                      <td className="px-3 py-2">{r.collector}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <TablePagination page={page} pageSize={pageSize} total={filtered.length} onPage={setPage} />

          <section className="overflow-hidden rounded-xl border border-[hsl(var(--chart-secondary)/.3)]" aria-label="Communities sharing GPS">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-[hsl(var(--chart-secondary)/.08)] p-4">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-bold"><Users className="h-4 w-4 text-[hsl(var(--chart-secondary))]" /> Communities sharing the same GPS</h3>
                <p className="mt-1 text-xs text-muted-foreground">Distinct recorded communities at one captured point. Repeat visits to the same community are counted separately.</p>
              </div>
              <Badge variant="secondary">{sharedPoints.length.toLocaleString()} shared {sharedPoints.length === 1 ? "location" : "locations"}</Badge>
            </div>
            {sharedFiltered.length === 0 ? <p className="p-4 text-xs text-muted-foreground">{sharedPoints.length ? "No shared locations match your search." : "No distinct named communities share a captured GPS point."}</p> : <>
              {sharedSort.controls}<div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-xs">
                  <thead className="bg-muted/40 text-left text-[10px] uppercase tracking-wide text-muted-foreground"><tr><th className="px-4 py-3">Shared GPS location</th><th className="px-4 py-3">Communities involved</th><th className="px-4 py-3 text-right">Visits</th></tr></thead>
                  <tbody>{sharedPages.pageRows.map((p) => <tr key={`${p.lat}|${p.lng}`} className="border-t align-top even:bg-muted/20">
                    <td className="px-4 py-3"><a className="inline-flex items-center gap-1 font-mono text-primary hover:underline" href={`https://www.google.com/maps?q=${p.lat},${p.lng}`} target="_blank" rel="noopener noreferrer">{p.lat.toFixed(5)}, {p.lng.toFixed(5)}<ExternalLink className="h-3 w-3" /></a><div className="mt-2"><Badge variant="secondary">{p.communities.length} distinct communities</Badge></div></td>
                    <td className="px-4 py-3"><details><summary className="cursor-pointer font-semibold">{p.communities.slice(0, 2).map((c) => c.name).join(" · ")}{p.communities.length > 2 ? ` +${p.communities.length - 2} more` : ""}<span className="ml-2 text-[10px] font-normal text-primary">View communities</span></summary><ul className="mt-2 max-h-64 space-y-2 overflow-y-auto">{p.communities.map((c) => <li key={`${c.state}|${c.lga}|${c.ward}|${c.name}`} className="rounded-md border bg-background p-2"><div className="flex justify-between gap-3"><span className="font-semibold">{c.name}</span><span className="shrink-0 text-muted-foreground">{c.visits} {c.visits === 1 ? "visit" : "visits"}</span></div><div className="mt-0.5 text-[10px] text-muted-foreground">{[c.ward, c.lga, c.state].filter(Boolean).join(" · ") || "Administrative area not recorded"}</div>
                      <table className="mt-2 w-full border-collapse text-[11px]"><thead><tr className="border-b text-left text-[10px] uppercase tracking-wide text-muted-foreground"><th className="py-1.5 pr-3 font-semibold">Recorded by</th><th className="py-1.5 pr-3 font-semibold">Started checklist</th><th className="py-1.5 font-semibold">Concluded checklist</th></tr></thead>
                      <tbody>{[...c.records].sort((a, b) => a.started.localeCompare(b.started)).map((v) => <tr key={v.id} className="border-b last:border-0 align-top">
                        <td className="py-1.5 pr-3"><div className="font-semibold">{v.collector}</div>{v.role && <div className="text-[10px] text-muted-foreground">{v.role}</div>}</td>
                        <td className="py-1.5 pr-3 tabular-nums">{fmtTime(v.started)}</td>
                        <td className="py-1.5 tabular-nums">{fmtTime(v.concluded)}{v.started && v.concluded && spanOf(v.started, v.concluded) && <div className="text-[10px] text-muted-foreground">after {spanOf(v.started, v.concluded)}</div>}</td>
                      </tr>)}</tbody></table></li>)}</ul></details></td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">{p.visits.toLocaleString()}</td>
                  </tr>)}</tbody>
                </table>
              </div>
              <TablePagination page={sharedPages.page} pageSize={sharedPages.pageSize} total={sharedFiltered.length} onPage={sharedPages.setPage} />
            </>}
            <p className="border-t bg-muted/20 px-4 py-3 text-[10px] text-muted-foreground">Based on community-visit GPS, rounded to five decimal places (~1 m). Community identity includes State, LGA, ward and name. Started = when the checklist was first opened on KoboCollect; concluded = when it was first saved as a draft, or first finalized if never drafted. Shared coordinates need review; they do not prove duplicate or incorrect records.</p>
          </section>

          <div className="grid gap-3 lg:grid-cols-2">
            <div className="rounded-lg border p-3">
              <div className="mb-2 flex items-center gap-2 text-xs font-bold"><Crosshair className="h-4 w-4 text-primary" /> Most-repeated GPS points</div>
              {report.samePoints.length === 0 ? <p className="text-xs text-muted-foreground">No two records share an identical point.</p> : (
                <ul className="space-y-1.5">{report.samePoints.slice(0, 8).map((g) => (
                  <li key={`${g.source}${g.lat}${g.lng}`} className="flex items-center justify-between gap-2 text-xs">
                    <span className="min-w-0 truncate"><b>{g.names.slice(0, 2).join(", ")}</b>{g.names.length > 2 ? ` +${g.names.length - 2}` : ""} <span className="text-muted-foreground">· {g.lgas.join(", ") || "—"} · {g.collectors.slice(0, 2).join(", ")}</span></span>
                    <Badge className="shrink-0">{g.count} {g.source === "household" ? "households" : "visits"}</Badge>
                  </li>))}</ul>
              )}
            </div>
            <div className="rounded-lg border p-3">
              <div className="mb-2 flex items-center gap-2 text-xs font-bold"><Users className="h-4 w-4 text-primary" /> Collectors needing GPS coaching</div>
              {report.collectors.length === 0 ? <p className="text-xs text-muted-foreground">Every collector's GPS passed the checks.</p> : (
                <ul className="space-y-1.5">{report.collectors.slice(0, 8).map((c) => (
                  <li key={c.collector} className="text-xs">
                    <div className="flex justify-between gap-2"><span className="truncate font-semibold">{c.collector}</span><span className="tabular-nums text-muted-foreground">{c.flagged.toLocaleString()} of {c.checked.toLocaleString()} · {c.rate}%</span></div>
                    <div className="mt-1 h-1.5 rounded-full bg-muted"><div className="h-1.5 rounded-full bg-[hsl(var(--chart-danger))]" style={{ width: `${Math.min(100, c.rate)}%` }} /></div>
                  </li>))}</ul>
              )}
            </div>
          </div>
          <p className="text-[10px] text-muted-foreground">Score = records with GPS that passed every check ÷ all records (missing GPS counts against the score). Same point = identical coordinates to ~1 m. Boundaries: OSGOF · OCHA COD-AB.</p>
        </>}
      </CardContent>
    </Card>
  );
}
