import { useEffect, useMemo, useRef, useState } from "react";
import { MapPin, LocateFixed, CheckCheck, ShieldCheck, Search, AlertTriangle, Loader2, Building2, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { candidateChoice, confirmedPoint, gpsTargets, reviewExcelGps, type GpsChoice, type GpsReview, type GpsTarget, type GpsUploadRow } from "@/lib/microplanning/excelGpsMatch";

export interface AppliedExcelGps { review: GpsReview; choices: Record<string, GpsChoice> }
interface Props { rows: GpsUploadRow[]; disabled: boolean; onApplied: (result: AppliedExcelGps) => void; onBusy: (busy: boolean) => void }

function ManualGps({ target, review, onConfirm }: { target: GpsTarget; review: GpsReview; onConfirm: (choice: GpsChoice) => void }) {
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [error, setError] = useState("");
  return <div className="flex flex-wrap items-end gap-2 pt-2">
    <label className="flex-1 min-w-[100px] text-xs text-muted-foreground">Latitude<Input aria-label={`Latitude for row ${target.rowNumber} ${target.slot}`} inputMode="decimal" value={lat} onChange={e => setLat(e.target.value)} className="mt-1 h-11" /></label>
    <label className="flex-1 min-w-[100px] text-xs text-muted-foreground">Longitude<Input aria-label={`Longitude for row ${target.rowNumber} ${target.slot}`} inputMode="decimal" value={lng} onChange={e => setLng(e.target.value)} className="mt-1 h-11" /></label>
    <Button variant="outline" className="h-11" onClick={() => {
      if (!lat.trim() || !lng.trim() || !confirmedPoint(target, Number(lat), Number(lng), review.boundaries)) { setError("Enter confirmed GPS inside the recorded LGA; check the State and LGA if no boundary matches."); return; }
      setError(""); onConfirm({ latitude: Number(lat), longitude: Number(lng), source: "Manually confirmed GPS" });
    }}><ShieldCheck className="mr-2 h-4 w-4" />Confirm GPS</Button>
    {error && <p role="alert" className="w-full text-xs text-destructive">{error}</p>}
  </div>;
}

export default function ExcelGpsReview({ rows, disabled, onApplied, onBusy }: Props) {
  const [review, setReview] = useState<GpsReview | null>(null);
  const [choices, setChoices] = useState<Record<string, GpsChoice>>({});
  const [applied, setApplied] = useState<Record<string, GpsChoice>>({});
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(0);
  const [manual, setManual] = useState<Record<string, boolean>>({});
  const controller = useRef<AbortController | undefined>(undefined);
  useEffect(() => () => controller.current?.abort(), []);
  const initial = useMemo(() => gpsTargets(rows), [rows]);
  const targets = review?.targets ?? initial;
  const ready = targets.filter(t => t.status === "existing" || applied[t.key]).length;
  const selected = Object.keys(choices).length;
  const confident = targets.filter(t => t.status === "confident").length;
  const filtered = targets.filter(t => (filter === "all" || t.status !== "existing" && !applied[t.key]) &&
    [t.name, t.lga, t.ward, t.slot, String(t.rowNumber)].join(" ").toLowerCase().includes(query.toLowerCase()));
  const pageCount = Math.max(1, Math.ceil(filtered.length / 20));
  const visible = filtered.slice(page * 20, page * 20 + 20);

  const scan = async () => {
    const abort = new AbortController(); controller.current = abort;
    setRunning(true); onBusy(true); setError(""); setProgress(0);
    try {
      const result = await reviewExcelGps(rows, (done, total) => { if (!abort.signal.aborted) setProgress(total ? done / total * 100 : 100); }, abort.signal);
      if (abort.signal.aborted) return;
      setReview(result);
      const picks: Record<string, GpsChoice> = {};
      for (const t of result.targets) {
        if (t.status !== "confident") continue;
        const candidate = t.candidates[0]; const choice = candidate ? candidateChoice(candidate) : null;
        if (choice) picks[t.key] = choice;
      }
      setChoices(picks); setApplied({});
      onApplied({ review: result, choices: {} });
    } catch (e) { if (!abort.signal.aborted) setError(e instanceof Error ? e.message : "GRID3 search unavailable. Reconnect and try again."); }
    finally { if (!abort.signal.aborted) { setRunning(false); onBusy(false); } }
  };

  return <section aria-label="GRID3 GPS review" className="border-y border-border py-4 space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><LocateFixed className="h-7 w-7" /></div>
        <div><h3 className="font-semibold">GRID3 location matching</h3><p className="text-xs text-muted-foreground">Communities · Settlements · Health facilities</p></div>
      </div>
      <Button onClick={scan} disabled={disabled || running || Boolean(review)} className="h-12 w-full sm:w-auto gap-2">
        {running ? <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" /> : <LocateFixed className="h-5 w-5" />}
        {running ? "Searching GRID3…" : review ? "GRID3 search complete" : "Find GPS in GRID3"}
      </Button>
    </div>
    <div className="grid grid-cols-3 divide-x border-y py-3">
      {[{ label: "Named locations", value: targets.length }, { label: "GPS ready", value: ready }, { label: review ? "Strong matches" : "Need GPS", value: review ? confident : targets.length - ready }].map(metric =>
        <div key={metric.label} className="px-3 first:pl-0"><div className="text-2xl font-semibold tabular-nums">{metric.value.toLocaleString()}</div><div className="text-xs text-muted-foreground">{metric.label}</div></div>)}
    </div>
    {running && <Progress value={progress} aria-label="GRID3 search progress" />}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {review && <>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[160px]"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input aria-label="Search GPS locations" className="pl-9 h-11" placeholder="Search locations…" value={query} onChange={e => { setQuery(e.target.value); setPage(0); }} /></div>
        <Select value={filter} onValueChange={value => { setFilter(value); setPage(0); }}><SelectTrigger aria-label="GPS review filter" className="w-44 h-11"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All locations</SelectItem><SelectItem value="attention">Needs attention</SelectItem></SelectContent></Select>
      </div>
      <div className="max-h-[34dvh] overflow-auto divide-y rounded-lg border">
        {visible.map(t => {
          const choice = choices[t.key]; const done = t.status === "existing" || Boolean(applied[t.key]);
          return <div key={t.key} className="p-3 space-y-2">
            <div className="flex items-start gap-2">
              {t.status !== "existing" ? <label className="flex h-12 w-6 shrink-0 items-start justify-center pt-1 cursor-pointer"><Checkbox aria-label={`Select GPS for row ${t.rowNumber} ${t.slot}`} className="h-4 w-4 !min-h-0 !min-w-0 shrink-0" checked={Boolean(choice)} disabled={!choice && !t.candidates[0]} onCheckedChange={checked => {
                if (!checked) setChoices(prev => { const next = { ...prev }; delete next[t.key]; return next; });
                else { const c = t.candidates[0]; const pick = c ? candidateChoice(c) : null; if (pick) setChoices(prev => ({ ...prev, [t.key]: pick })); }
              }} /></label> : <ShieldCheck className="h-4 w-4 text-status-success mt-1 shrink-0" />}
              {t.slot === "flhf" ? <Building2 className="h-4 w-4 mt-1 shrink-0 text-primary" /> : <MapPin className="h-4 w-4 mt-1 shrink-0 text-primary" />}
              <div className="min-w-0 flex-1"><div className="font-medium text-sm break-words">{t.name}</div><div className="text-xs text-muted-foreground break-words">Row {t.rowNumber} · {t.slot === "flhf" ? "Health facility" : t.slot === "community" ? "Community" : "Settlement"} · {t.state} / {t.lga} / {t.ward}</div></div>
              <Badge variant="outline" className={done ? "text-status-success shrink-0" : "text-status-warning shrink-0"}>{done ? "GPS ready" : t.status === "confident" ? "Strong match" : t.candidates.length ? "Review" : "No match"}</Badge>
            </div>
            {t.status === "existing" && t.point ? <p className="text-xs text-muted-foreground pl-6">{t.point[0].toFixed(6)}, {t.point[1].toFixed(6)} · Existing GPS retained</p> : <>
              {t.candidates.length > 0 && <Select value={choice ? t.candidates.find(c => candidateChoice(c)?.source === choice.source)?.id ?? "manual" : "none"} onValueChange={value => {
                if (value === "none") { setChoices(prev => { const next = { ...prev }; delete next[t.key]; return next; }); return; }
                const candidate = t.candidates.find(c => c.id === value); const selectedChoice = candidate ? candidateChoice(candidate) : null;
                if (selectedChoice) setChoices(prev => ({ ...prev, [t.key]: selectedChoice }));
              }}><SelectTrigger aria-label={`GRID3 match for row ${t.rowNumber} ${t.slot}`} className="h-auto min-h-11 text-xs [&>span]:whitespace-normal [&>span]:text-left"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="none">Choose a verified location</SelectItem>{choice?.source === "Manually confirmed GPS" && <SelectItem value="manual">Manually confirmed GPS</SelectItem>}{t.candidates.map(c => <SelectItem key={c.id} value={c.id}>{c.name} · {c.ward} · {Math.round(c.score * 100)}% similarity · {c.scope === "ward" ? "Same ward" : "LGA only"} · {c.latitude?.toFixed(5)}, {c.longitude?.toFixed(5)}</SelectItem>)}</SelectContent>
              </Select>}
              {choice && <p className="text-xs text-status-success break-words">{choice.latitude.toFixed(6)}, {choice.longitude.toFixed(6)} · {applied[t.key] === choice ? "Applied to import" : "Selected, not yet applied"}</p>}
              {!manual[t.key] && <Button variant="ghost" size="sm" onClick={() => setManual(prev => ({ ...prev, [t.key]: true }))}>Enter confirmed GPS</Button>}
              {manual[t.key] && <ManualGps target={t} review={review} onConfirm={value => setChoices(prev => ({ ...prev, [t.key]: value }))} />}
            </>}
          </div>;
        })}
        {!visible.length && <p className="p-4 text-sm text-muted-foreground">No locations in this view.</p>}
      </div>
      <div className="flex justify-between items-center gap-2 text-xs text-muted-foreground"><span>{filtered.length.toLocaleString()} locations · Page {Math.min(page + 1, pageCount)} of {pageCount}</span><div className="flex gap-1"><Button aria-label="Previous GPS page" variant="outline" size="icon" disabled={page === 0} onClick={() => setPage(p => p - 1)}><ChevronLeft className="h-4 w-4" /></Button><Button aria-label="Next GPS page" variant="outline" size="icon" disabled={page + 1 >= pageCount} onClick={() => setPage(p => p + 1)}><ChevronRight className="h-4 w-4" /></Button></div></div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground flex-1 min-w-[180px]"><AlertTriangle className="inline h-3.5 w-3.5 mr-1 text-status-warning" />{targets.length - ready > 0 ? `${targets.length - ready} locations still need applied GPS.` : "Every named location has GPS."} Unmatched places require confirmed GPS. No centroid substitutes.</p>
        <Button className="h-12 w-full sm:w-auto" disabled={!selected || disabled} onClick={() => { setApplied({ ...choices }); onApplied({ review, choices: { ...choices } }); }}><CheckCheck className="h-4 w-4 mr-2" />Apply {selected.toLocaleString()} GPS matches</Button>
      </div>
    </>}
  </section>;
}