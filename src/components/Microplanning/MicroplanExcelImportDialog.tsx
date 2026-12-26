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
import { IMPORT_FIELDS, buildImportReview, findHeaderRow, suggestColumnMapping } from "@/lib/microplanning/excelImportMatch";
import ExcelGpsReview, { type AppliedExcelGps } from "./ExcelGpsReview";
import { applyGpsChoices, gpsTargets } from "@/lib/microplanning/excelGpsMatch";
import { Checkbox } from "@/components/ui/checkbox";

interface Props { open: boolean; onOpenChange: (v: boolean) => void; projectId: string | null; projectName?: string | undefined; userId?: string | undefined; existing: any[]; existingReady?: boolean | undefined; onImported: () => void }

const NONE = "__none";
const groups = Array.from(new Set(IMPORT_FIELDS.map((f) => f.group)));

export default function MicroplanExcelImportDialog({ open, onOpenChange, projectId, projectName, userId, existing, existingReady = true, onImported }: Props) {
  // Rows are checked against a frozen copy of the project's records taken when
  // "Check rows" is pressed, so live dashboard refreshes (realtime events,
  // streamed pages, the import's own inserts) never re-run matching, reset GPS
  // choices or regenerate import references mid-import.
  const [snapshot, setSnapshot] = useState<any[] | null>(null);
  const [allowMissingGps, setAllowMissingGps] = useState(false);
  const [savedRows, setSavedRows] = useState(0);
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

  const reset = () => { setSnapshot(null); setAllowMissingGps(false); setSavedRows(0); setStep("pick"); setFileName(""); setSheets({}); setMapping({}); setProgress(0); setGps(null); setGpsBusy(false); };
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
      for (const n of wb.SheetNames) all[n] = XLSX.utils.sheet_to_json(wb.Sheets[n]!, { header: 1, defval: "" }) as unknown[][];
      const best = wb.SheetNames.reduce((a, b) => ((all[b]?.length || 0) > (all[a!]?.length || 0) ? b : a), wb.SheetNames[0]);
      setFileName(file.name); setSheets(all); applySheet(best!, all); setStep("map");
    } catch (e: any) { toast({ title: "Could not read file", description: e?.message, variant: "destructive" }); }
  };

  const mapped = Object.values(mapping).filter(Boolean) as string[];
  const missingRequired = IMPORT_FIELDS.filter((f) => f.required && !mapped.includes(f.field));

  const review = useMemo(() => {
    if (step !== "review" || !snapshot) return null;
    return buildImportReview(rows, headerRow, mapping, snapshot);
  }, [step, rows, headerRow, mapping, snapshot]);

  const counts = review ? { create: review.filter((r) => r.action === "create").length, update: review.filter((r) => r.action === "update").length, skip: review.filter((r) => r.action === "skip").length, warn: review.filter((r) => r.warnings.length).length } : null;
  const gpsRows = useMemo(() => review?.filter(r => r.action !== "skip").map(r => ({ rowNumber: r.rowNumber, data: r.data })) ?? [], [review]);
  const gpsPending = gps?.review.targets.filter(t => t.status !== "existing" && !gps.choices[t.key]).length ?? 0;
  // Locations that will be saved without GPS, whether or not GRID3 was searched.
  const missingGps = useMemo(() => gps ? gpsPending : gpsTargets(gpsRows).filter(t => t.status !== "existing").length, [gps, gpsPending, gpsRows]);
  useEffect(() => { setAllowMissingGps(false); }, [missingGps]);
  const importable = (counts?.create || 0) + (counts?.update || 0);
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
    if (!review || !projectId || !userId || gpsBusy || (missingGps > 0 && !allowMissingGps)) return;
    setSaving(true);
    let made = 0, changed = 0;
    try {
      const batches = buildImportBatches(review.filter((r) => r.action !== "skip").map((r) => ({
        action: r.action as "create" | "update", matchId: r.matchId, key: rowKeys.get(r.rowNumber) ?? "", data: importData(r),
      })));
      setProgress(Math.round((savedBatches / (batches.length || 1)) * 100));
      setSavedRows(batches.slice(0, savedBatches).reduce((n, b) => n + b.length, 0));
      for (let i = savedBatches; i < batches.length; i++) {
        let res: any = null, lastErr: any = null;
        for (let attempt = 0; attempt < 3 && !res; attempt++) {
          const { data, error } = await supabase.rpc("import_microplan_excel" as any, { _project_id: projectId, _rows: batches[i] } as any);
          if (!error) res = data; else { lastErr = error; if (!/fetch|network|timeout|50\d/i.test(`${error.message} ${(error as any).code ?? ""}`)) break; await new Promise((r) => setTimeout(r, 800 * (attempt + 1))); }
        }
        if (!res) throw lastErr ?? new Error("The import batch did not save.");
        made += Number(res.created ?? 0); changed += Number(res.updated ?? 0);
        setSavedRows((n) => n + batches[i]!.length);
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
                    {mapping[i] ? <Badge variant="outline" className={scores[i]! >= 0.9 ? "text-green-700 border-green-300" : "text-amber-700 border-amber-300"}>{scores[i] ? `${Math.round(scores[i] * 100)}%` : "set"}</Badge> : <span className="text-xs text-muted-foreground">→</span>}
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
                    <div className="min-w-0"><div className="truncate">{[r.data["lga"], r.data["ward"], r.data["flhf_name"], r.data["community_name"], r.data["settlement_name"]].filter(Boolean).join(" › ") || "—"}</div>
                      {[...r.errors, ...r.warnings].map((m, k) => <div key={k} className={r.errors.includes(m) ? "text-destructive" : "text-amber-700"}>{m}</div>)}</div>
                  </div>))}
                {review.length > 300 && <div className="p-2 text-muted-foreground">…and {review.length - 300} more rows</div>}
              </div>
              {missingGps > 0 && (
                <label className="flex items-start gap-3 rounded-lg border border-status-warning/40 bg-status-warning/10 p-3 text-sm cursor-pointer">
                  <Checkbox className="mt-0.5" checked={allowMissingGps} disabled={saving} onCheckedChange={(v) => setAllowMissingGps(v === true)} aria-label="Import locations without GPS" />
                  <span><b>{missingGps.toLocaleString()} locations still have no GPS.</b> Import them now without coordinates and geotag them later from the dashboard. No coordinates are guessed.</span>
                </label>)}
              {(saving || savedBatches > 0) && (
                <div className="space-y-1" aria-live="polite">
                  <Progress value={progress} />
                  <div className="text-xs text-muted-foreground tabular-nums">{saving ? "Saving" : "Saved"} {savedRows.toLocaleString()} of {importable.toLocaleString()} rows{!saving && savedBatches > 0 ? " — tap Import to continue" : ""}</div>
                </div>)}
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 shrink-0">
          {step !== "pick" && <Button variant="outline" disabled={saving || gpsBusy} onClick={() => { setGps(null); setSnapshot(null); setSavedBatches(0); setSavedRows(0); setStep(step === "review" ? "map" : "pick"); }}>Back</Button>}
          {step === "map" && !existingReady && <span className="text-xs text-muted-foreground self-center">Loading all project records so matches are complete ({existing.length.toLocaleString()} so far)…</span>}
          {step === "map" && <Button disabled={missingRequired.length > 0 || !existingReady} onClick={() => { setSnapshot(existing); setStep("review"); }}>Check rows</Button>}
          {step === "review" && missingGps > 0 && !allowMissingGps && <span className="text-xs text-status-warning self-center">Apply GPS or tick the box above to import {missingGps.toLocaleString()} locations without GPS</span>}
          {step === "review" && <Button disabled={saving || gpsBusy || (missingGps > 0 && !allowMissingGps) || importable === 0 || !projectId} onClick={save}>
            <CheckCircle2 className="h-4 w-4 mr-1" />{saving ? `Importing ${progress}%…` : `Import ${importable.toLocaleString()} rows`}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
