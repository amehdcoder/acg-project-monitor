import { useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { buildImportBatches } from "@/lib/microplanning/excelImportBatches";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/hooks/use-toast";
import { FileSpreadsheet, Upload, CheckCircle2, AlertTriangle, RefreshCw, PlusCircle, XCircle } from "lucide-react";
import { IMPORT_FIELDS, buildWardIndex, findHeaderRow, matchExisting, parseRows, suggestColumnMapping } from "@/lib/microplanning/excelImportMatch";
import ExcelGpsReview, { type AppliedExcelGps } from "./ExcelGpsReview";
import { applyGpsChoices } from "@/lib/microplanning/excelGpsMatch";

interface Props { open: boolean; onOpenChange: (v: boolean) => void; projectId: string | null; projectName?: string; userId?: string; existing: any[]; onImported: () => void }

const NONE = "__none";
const groups = Array.from(new Set(IMPORT_FIELDS.map((f) => f.group)));

export default function MicroplanExcelImportDialog({ open, onOpenChange, projectId, projectName, userId, existing, onImported }: Props) {
  const [step, setStep] = useState<"pick" | "map" | "review">("pick");
  const [fileName, setFileName] = useState("");
  const [sheets, setSheets] = useState<Record<string, unknown[][]>>({});
  const [sheet, setSheet] = useState("");
  const [headerRow, setHeaderRow] = useState(0);
  const [mapping, setMapping] = useState<Record<number, string | null>>({});
  const [scores, setScores] = useState<Record<number, number>>({});
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState(0);
  const [gps, setGps] = useState<AppliedExcelGps | null>(null);
  const [gpsBusy, setGpsBusy] = useState(false);

  const reset = () => { setStep("pick"); setFileName(""); setSheets({}); setMapping({}); setProgress(0); setGps(null); setGpsBusy(false); };
  const rows = sheets[sheet] || [];
  const headers = (rows[headerRow] || []).map((h) => String(h ?? ""));

  const applySheet = (name: string, all = sheets) => {
    const r = all[name] || []; const h = findHeaderRow(r);
    const sug = suggestColumnMapping((r[h] || []).map((x) => String(x ?? "")));
    setSheet(name); setHeaderRow(h);
    setMapping(Object.fromEntries(sug.map((s) => [s.index, s.field])));
    setScores(Object.fromEntries(sug.map((s) => [s.index, s.score])));
  };

  const onFile = async (file?: File) => {
    if (!file) return;
    try {
      const wb = XLSX.read(await file.arrayBuffer());
      const all: Record<string, unknown[][]> = {};
      for (const n of wb.SheetNames) all[n] = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: "" }) as unknown[][];
      const best = wb.SheetNames.reduce((a, b) => ((all[b]?.length || 0) > (all[a]?.length || 0) ? b : a), wb.SheetNames[0]);
      setFileName(file.name); setSheets(all); applySheet(best, all); setStep("map");
    } catch (e: any) { toast({ title: "Could not read file", description: e?.message, variant: "destructive" }); }
  };

  const mapped = Object.values(mapping).filter(Boolean) as string[];
  const missingRequired = IMPORT_FIELDS.filter((f) => f.required && !mapped.includes(f.field));

  const review = useMemo(() => {
    if (step !== "review") return null;
    const parsed = parseRows(rows, headerRow, mapping);
    const idx = buildWardIndex(existing);
    const byId = new Map(existing.map(e => [e.id, e]));
    const seen = new Set<string>();
    return parsed.map((p) => {
      if (p.errors.length) return { ...p, action: "skip" as const, matchId: null, score: 0 };
      const m = matchExisting(p.data, existing, idx);
      const dupKey = m.existingId ?? JSON.stringify([p.data.lga, p.data.ward, p.data.flhf_name, p.data.community_name, p.data.settlement_name]).toLowerCase();
      if (seen.has(dupKey)) return { ...p, action: "skip" as const, errors: ["Repeated in this file"], matchId: null, score: 0 };
      seen.add(dupKey);
      // Keep stored coordinates and their corrections when the sheet omits GPS.
      const previous = m.existingId ? byId.get(m.existingId) : undefined;
      const data = { ...p.data };
      for (const slot of ["community", "settlement", "flhf"]) {
        for (const suffix of ["latitude", "longitude", "lat_override", "lng_override"]) {
          const key = `${slot}_${suffix}`;
          if (data[key] == null && previous?.[key] != null) data[key] = previous[key];
        }
      }
      if (data.notes == null && previous?.notes) data.notes = previous.notes;
      return { ...p, data, action: m.existingId ? ("update" as const) : ("create" as const), matchId: m.existingId, score: m.score };
    });
  }, [step, rows, headerRow, mapping, existing]);

  const counts = review ? { create: review.filter((r) => r.action === "create").length, update: review.filter((r) => r.action === "update").length, skip: review.filter((r) => r.action === "skip").length, warn: review.filter((r) => r.warnings.length).length } : null;
  const gpsRows = useMemo(() => review?.filter(r => r.action !== "skip").map(r => ({ rowNumber: r.rowNumber, data: r.data })) ?? [], [review]);
  const gpsPending = gps?.review.targets.filter(t => t.status !== "existing" && !gps.choices[t.key]).length ?? 0;
  const gpsByRow = useMemo(() => {
    const groups = new Map<number, NonNullable<AppliedExcelGps>["review"]["targets"]>();
    for (const target of gps?.review.targets ?? []) {
      const bucket = groups.get(target.rowNumber) ?? [];
      bucket.push(target); groups.set(target.rowNumber, bucket);
    }
    return groups;
  }, [gps]);
  const importData = (r: { rowNumber: number; data: Record<string, unknown> }) => gps ? applyGpsChoices(r.data, r.rowNumber, gpsByRow.get(r.rowNumber) ?? [], gps.choices) : r.data;

  // Stable per-review import references make retried batches idempotent.
  const rowKeys = useMemo(() => new Map((review ?? []).map((r) => [r.rowNumber, `excel:${crypto.randomUUID()}`])), [review]);
  const [savedBatches, setSavedBatches] = useState(0);
  useEffect(() => { setSavedBatches(0); }, [rowKeys]);

  const save = async () => {
    if (!review || !projectId || !userId || gpsBusy || gpsPending) return;
    setSaving(true);
    let made = 0, changed = 0;
    try {
      const batches = buildImportBatches(review.filter((r) => r.action !== "skip").map((r) => ({
        action: r.action as "create" | "update", matchId: r.matchId, key: rowKeys.get(r.rowNumber) ?? "", data: importData(r),
      })));
      setProgress(Math.round((savedBatches / (batches.length || 1)) * 100));
      for (let i = savedBatches; i < batches.length; i++) {
        let res: any = null, lastErr: any = null;
        for (let attempt = 0; attempt < 3 && !res; attempt++) {
          const { data, error } = await supabase.rpc("import_microplan_excel" as any, { _project_id: projectId, _rows: batches[i] } as any);
          if (!error) res = data; else { lastErr = error; if (!/fetch|network|timeout|50\d/i.test(`${error.message} ${(error as any).code ?? ""}`)) break; await new Promise((r) => setTimeout(r, 800 * (attempt + 1))); }
        }
        if (!res) throw lastErr ?? new Error("The import batch did not save.");
        made += Number(res.created ?? 0); changed += Number(res.updated ?? 0);
        setSavedBatches(i + 1); setProgress(Math.round(((i + 1) / batches.length) * 100));
      }
      toast({ title: `Imported into ${projectName || "project"}`, description: `${counts?.create ?? made} new, ${counts?.update ?? changed} updated, ${counts?.skip || 0} skipped` });
      onImported(); onOpenChange(false); reset(); setSavedBatches(0);
    } catch (e: any) { toast({ title: "Import paused", description: `${e?.message ?? "Connection problem"}. Saved rows are kept — tap Import again to continue.`, variant: "destructive" }); }
    finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!saving) { onOpenChange(v); if (!v) reset(); } }}>
      <DialogContent className="max-w-4xl w-[calc(100%-1rem)] max-h-[90dvh] flex flex-col p-4 sm:p-6">
        <DialogHeader className="shrink-0 text-left pr-6">
          <DialogTitle className="flex items-center gap-2"><FileSpreadsheet className="h-5 w-5 text-primary" /> Upload microplan data from Excel</DialogTitle>
          <DialogDescription>Into <b>{projectName || "the selected project"}</b>. Columns are matched to dashboard fields automatically; places already on the dashboard are updated instead of duplicated.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2 text-xs shrink-0">{(["pick", "map", "review"] as const).map((s, i) => (
          <Badge key={s} variant={step === s ? "default" : "outline"}>{i + 1}. {s === "pick" ? "Choose file" : s === "map" ? "Match columns" : "Review & import"}</Badge>))}</div>

        <div className="flex-1 overflow-auto min-h-0">
          {step === "pick" && (
            <label className="flex flex-col items-center justify-center gap-3 border-2 border-dashed rounded-xl p-10 cursor-pointer hover:bg-muted/40">
              <Upload className="h-8 w-8 text-primary" />
              <span className="font-medium">Choose an Excel or CSV file</span>
              <span className="text-xs text-muted-foreground">.xlsx, .xls or .csv — any column order or header wording</span>
              <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
            </label>
          )}

          {step === "map" && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-3 items-center text-sm">
                <span className="text-muted-foreground truncate max-w-[220px]">{fileName}</span>
                {Object.keys(sheets).length > 1 && (
                  <Select value={sheet} onValueChange={(v) => applySheet(v)}>
                    <SelectTrigger className="w-48 h-8"><SelectValue /></SelectTrigger>
                    <SelectContent>{Object.keys(sheets).map((n) => <SelectItem key={n} value={n}>{n}</SelectItem>)}</SelectContent>
                  </Select>)}
                <span className="text-xs text-muted-foreground">Header row {headerRow + 1} • {Math.max(rows.length - headerRow - 1, 0)} data rows • {mapped.length} of {headers.filter(Boolean).length} columns matched</span>
              </div>
              {missingRequired.length > 0 && (
                <div className="text-xs rounded-md bg-destructive/10 text-destructive p-2">Still needed: {missingRequired.map((f) => f.label).join(", ")}</div>)}
              <div className="rounded-lg border divide-y">
                {headers.map((h, i) => h.trim() && (
                  <div key={i} className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 p-2 text-sm">
                    <div className="min-w-0"><div className="font-medium truncate">{h}</div>
                      <div className="text-[11px] text-muted-foreground truncate">e.g. {String(rows[headerRow + 1]?.[i] ?? "—")}</div></div>
                    {mapping[i] ? <Badge variant="outline" className={scores[i] >= 0.9 ? "text-green-700 border-green-300" : "text-amber-700 border-amber-300"}>{scores[i] ? `${Math.round(scores[i] * 100)}%` : "set"}</Badge> : <span className="text-xs text-muted-foreground">→</span>}
                    <Select value={mapping[i] ?? NONE} onValueChange={(v) => {
                      setMapping((m) => { const n = { ...m }; for (const k in n) if (n[k] === v) n[k] = null; n[i] = v === NONE ? null : v; return n; });
                      setScores((s) => ({ ...s, [i]: 0 }));
                    }}>
                      <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NONE}>Don't import</SelectItem>
                        {groups.map((g) => <SelectGroup key={g}><SelectLabel>{g}</SelectLabel>
                          {IMPORT_FIELDS.filter((f) => f.group === g).map((f) => <SelectItem key={f.field} value={f.field}>{f.label}{f.required ? " *" : ""}</SelectItem>)}</SelectGroup>)}
                      </SelectContent>
                    </Select>
                  </div>))}
              </div>
            </div>
          )}

          {step === "review" && review && counts && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[{ l: "New records", v: counts.create, I: PlusCircle, c: "text-green-700" }, { l: "Matched & updated", v: counts.update, I: RefreshCw, c: "text-blue-700" },
                  { l: "Skipped", v: counts.skip, I: XCircle, c: "text-destructive" }, { l: "With warnings", v: counts.warn, I: AlertTriangle, c: "text-amber-700" }].map(({ l, v, I, c }) => (
                  <div key={l} className="rounded-lg border p-3"><I className={`h-4 w-4 ${c}`} /><div className="text-xl font-bold tabular-nums">{v.toLocaleString()}</div><div className="text-xs text-muted-foreground">{l}</div></div>))}
              </div>
              <ExcelGpsReview rows={gpsRows} disabled={saving} onApplied={setGps} onBusy={setGpsBusy} />
              <div className="rounded-lg border divide-y text-xs max-h-[45dvh] overflow-auto">
                {review.slice(0, 300).map((r) => (
                  <div key={r.rowNumber} className="p-2 flex gap-2 items-start">
                    <span className="text-muted-foreground w-12 shrink-0">Row {r.rowNumber}</span>
                    <Badge variant="outline" className={r.action === "create" ? "text-green-700" : r.action === "update" ? "text-blue-700" : "text-destructive"}>{r.action === "create" ? "New" : r.action === "update" ? `Match ${Math.round(r.score * 100)}%` : "Skip"}</Badge>
                    <div className="min-w-0"><div className="truncate">{[r.data.lga, r.data.ward, r.data.flhf_name, r.data.community_name, r.data.settlement_name].filter(Boolean).join(" › ") || "—"}</div>
                      {[...r.errors, ...r.warnings].map((m, k) => <div key={k} className={r.errors.includes(m) ? "text-destructive" : "text-amber-700"}>{m}</div>)}</div>
                  </div>))}
                {review.length > 300 && <div className="p-2 text-muted-foreground">…and {review.length - 300} more rows</div>}
              </div>
              {saving && <Progress value={progress} />}
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 shrink-0">
          {step !== "pick" && <Button variant="outline" disabled={saving || gpsBusy} onClick={() => { setGps(null); setStep(step === "review" ? "map" : "pick"); }}>Back</Button>}
          {step === "map" && <Button disabled={missingRequired.length > 0} onClick={() => setStep("review")}>Check rows</Button>}
          {step === "review" && gpsPending > 0 && <span className="text-xs text-status-warning self-center">Resolve and apply GPS for {gpsPending} locations</span>}
          {step === "review" && <Button disabled={saving || gpsBusy || gpsPending > 0 || !counts || counts.create + counts.update === 0 || !projectId} onClick={save}>
            <CheckCircle2 className="h-4 w-4 mr-1" />{saving ? "Importing…" : `Import ${((counts?.create || 0) + (counts?.update || 0)).toLocaleString()} rows`}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
