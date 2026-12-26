import { useEffect, useMemo, useState } from "react";
import { MapPinOff, ChevronDown, ChevronUp, Check, EyeOff, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { loadNigeriaAdminBoundaries } from "@/lib/microplanning/nigeriaAdminBoundaries";
import { findOutsideStateRecords, parseCorrection, type StateShape } from "@/lib/microplanning/outsideStateGps";
import { geometryContains, normState, type HeatEntry } from "@/lib/microplanning/heatmaps";
import { exKeyRecord, type ExcludedRef } from "@/lib/microplanning/geoExclusions";

type Row = Record<string, any> & { id: string };
interface Props {
  /** Scoped records before exclusions, so excluded ones can be restored. */
  entries: Row[];
  excluded: ExcludedRef[];
  onExclude: (refs: ExcludedRef[]) => void;
  onRestore: (keys: string[]) => void;
  /** Saves the corrected GPS; resolves once stored (or queued offline). */
  onCorrect: (row: Row, lat: number, lng: number) => Promise<void>;
  readOnly?: boolean | undefined;
}

const name = (e: Row) => e["settlement_name"] || e["community_name"] || "Unnamed place";

export default function OutsideStateGpsReview({ entries, excluded, onExclude, onRestore, onCorrect, readOnly }: Props) {
  const [open, setOpen] = useState(false);
  const [states, setStates] = useState<StateShape[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [lat, setLat] = useState(""); const [lng, setLng] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || states) return;
    loadNigeriaAdminBoundaries().then((b) => setStates(b.states.features as unknown as StateShape[])).catch((e) => setError(e.message));
  }, [open, states]);

  const excludedKeys = useMemo(() => new Set(excluded.filter((x) => x.level === "Record").map((x) => x.key)), [excluded]);
  const found = useMemo(() => (states ? findOutsideStateRecords(entries as (Row & HeatEntry)[], states) : []), [entries, states]);
  const active = found.filter((f) => !excludedKeys.has(exKeyRecord(f.entry.id)));
  const setAside = excluded.filter((x) => x.level === "Record");

  const exclude = (rows: typeof found) => onExclude(rows.map((f) => ({
    key: exKeyRecord(f.entry.id), level: "Record", state: f.recordedState, lga: String(f.entry.lga ?? ""), ward: name(f.entry),
    records: 1, population: Number(f.entry.estimated_total_population) || 0, archivedAt: new Date().toISOString(),
  })));

  const save = async (f: (typeof found)[number]) => {
    const p = parseCorrection(lat, lng);
    if (!p) { toast({ title: "Enter a valid latitude and longitude", variant: "destructive" }); return; }
    const inside = states!.some((s) => normState(s.properties.state) === normState(f.recordedState) && geometryContains(s.geometry, p[0], p[1]));
    if (!inside && !window.confirm(`These coordinates are still outside ${f.recordedState}. Save anyway?`)) return;
    setSaving(true);
    try { await onCorrect(f.entry, p[0], p[1]); setEditing(null); toast({ title: "GPS corrected", description: `${name(f.entry)} now uses the corrected location; the original GPS is kept.` }); }
    catch (e: any) { toast({ title: "Could not save the correction", description: e?.message, variant: "destructive" }); }
    finally { setSaving(false); }
  };

  return (
    <Card className="border-amber-300/60">
      <CardContent className="p-3">
        <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-2 text-left">
          <MapPinOff className="h-4 w-4 text-amber-600" />
          <span className="flex-1 text-sm font-semibold">GPS outside recorded State — review</span>
          {states && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">{active.length}</span>}
          {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>
        {open && (
          <div className="mt-3 space-y-3">
            <p className="text-xs text-muted-foreground">These records are left off the maps because their GPS falls outside the State they were recorded in. Correct the location (the original GPS is kept) or exclude the record from every dashboard figure, map and export. Excluded records can be restored.</p>
            {error && <p className="text-xs text-destructive">{error}</p>}
            {!states && !error && <p className="text-xs text-muted-foreground">Checking locations…</p>}
            {states && active.length === 0 && <p className="text-xs font-medium text-emerald-700">Every record's GPS is inside its recorded State.</p>}
            {states && active.length > 1 && !readOnly && (
              <Button size="sm" variant="outline" onClick={() => { if (window.confirm(`Exclude all ${active.length} records from dashboard figures?`)) exclude(active); }}>
                <EyeOff className="mr-1 h-3.5 w-3.5" /> Exclude all {active.length}
              </Button>
            )}
            <div className="max-h-[28rem] space-y-2 overflow-y-auto overscroll-contain">
              {active.map((f) => (
                <div key={f.entry.id} className="rounded-md border p-2 text-xs">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-sm">{name(f.entry)}</div>
                      <div className="text-muted-foreground">{[f.entry.ward, f.entry.lga, f.recordedState].filter(Boolean).join(" · ")}</div>
                      <div className="mt-1">GPS {f.lat.toFixed(5)}, {f.lng.toFixed(5)} — <span className="font-medium text-amber-700">{f.foundState ? `falls in ${f.foundState}` : "outside every Nigerian State"}</span></div>
                    </div>
                    {!readOnly && editing !== f.entry.id && (
                      <div className="flex gap-1">
                        <Button size="sm" variant="outline" className="h-8" onClick={() => { setEditing(f.entry.id); setLat(""); setLng(""); }}>Correct</Button>
                        <Button size="sm" variant="ghost" className="h-8" onClick={() => exclude([f])}><EyeOff className="mr-1 h-3.5 w-3.5" />Exclude</Button>
                      </div>
                    )}
                  </div>
                  {editing === f.entry.id && (
                    <div className="mt-2 flex flex-wrap items-end gap-2">
                      <label className="flex flex-col gap-0.5">Latitude<Input inputMode="decimal" className="h-9 w-32" value={lat} onChange={(e) => setLat(e.target.value)} placeholder="e.g. 11.9964" /></label>
                      <label className="flex flex-col gap-0.5">Longitude<Input inputMode="decimal" className="h-9 w-32" value={lng} onChange={(e) => setLng(e.target.value)} placeholder="e.g. 8.5167" /></label>
                      <Button size="sm" className="h-9" disabled={saving} onClick={() => save(f)}><Check className="mr-1 h-3.5 w-3.5" />Save</Button>
                      <Button size="sm" variant="ghost" className="h-9" onClick={() => setEditing(null)}>Cancel</Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
            {setAside.length > 0 && (
              <div className="border-t pt-2">
                <div className="mb-1 text-xs font-semibold">Excluded records ({setAside.length})</div>
                {setAside.map((x) => (
                  <div key={x.key} className="flex items-center justify-between gap-2 py-0.5 text-xs">
                    <span className="truncate">{x.ward} · {x.lga} · {x.state}</span>
                    {!readOnly && <Button size="sm" variant="ghost" className="h-7" onClick={() => onRestore([x.key])}><RotateCcw className="mr-1 h-3 w-3" />Restore</Button>}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
