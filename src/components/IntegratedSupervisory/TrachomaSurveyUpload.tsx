import type { Database } from "@/integrations/supabase/types";
import { useMemo, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FileSpreadsheet, Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { areaKey, TF_THRESHOLD, TT_THRESHOLD, type TrachomaSurvey } from "@/lib/isc/trachomaAnalysis";
import { parseSurveyWorkbook, ROLE_LABEL, type Cell, type Scale, type SurveyImport } from "@/lib/isc/trachomaSurveyImport";

const TYPE_LABEL: Record<string, string> = { baseline: "Baseline", impact: "Impact", surveillance: "Surveillance", other: "Other" };
const MAX_BYTES = 15 * 1024 * 1024;
const PREVIEW_LIMIT = 300;
type Loaded = { name: string; sheets: { name: string; grid: Cell[][] }[]; states: string[]; lgasForState: (s: string) => string[] };
const surveyKey = (s: TrachomaSurvey) => `${areaKey(s.state, s.lga)}|${s.survey_year}|${s.survey_type}`;

export default function TrachomaSurveyUpload({ open, onClose, existing }: { open: boolean; onClose: () => void; existing: TrachomaSurvey[] }) {
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [scale, setScale] = useState<Scale | "auto">("auto");
  const [defaultState, setDefaultState] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const readFile = async (file: File) => {
    setErr(null); setLoaded(null); setScale("auto");
    if (file.size > MAX_BYTES) { setErr("This file is larger than 15 MB. Upload only the results sheet."); return; }
    setBusy(true);
    try {
      const [XLSX, admin, buf] = await Promise.all([import("xlsx"), import("@/lib/nigeriaAdminData"), file.arrayBuffer()]);
      const wb = XLSX.read(buf, { cellDates: true });
      const sheets = wb.SheetNames.map((name) => ({ name, grid: XLSX.utils.sheet_to_json(wb.Sheets[name]!, { header: 1, raw: true, defval: null, blankrows: true }) as Cell[][] }));
      setLoaded({ name: file.name, sheets, states: admin.getAllStates(), lgasForState: admin.getLGAsForState });
    } catch {
      setErr("This file could not be read. Upload an Excel (.xlsx, .xls) or CSV file.");
    } finally { setBusy(false); }
  };

  const parsed: (SurveyImport & { sheet: string | null }) | null = useMemo(() => loaded && parseSurveyWorkbook(loaded.sheets, {
    scale: scale === "auto" ? undefined : scale, defaultState, fileLabel: loaded.name, states: loaded.states, lgasForState: loaded.lgasForState,
  }), [loaded, scale, defaultState]);

  const existingByKey = useMemo(() => new Map(existing.map((s) => [surveyKey(s), s])), [existing]);
  const rows = useMemo(() => (parsed?.rows ?? []).map((r) => {
    const old = existingByKey.get(surveyKey(r));
    const same = old && old.tf_prevalence === r.tf_prevalence && old.tt_prevalence === r.tt_prevalence;
    return { r, old, status: !old ? "New" : same ? "Already recorded" : "Updates existing" };
  }), [parsed, existingByKey]);
  const needsState = !!parsed?.rows.some((r) => !r.state);
  const has = (role: string) => !!parsed?.columns.some((c) => c.role === role);
  const toSave = rows.filter((x) => x.status !== "Already recorded");

  const save = useMutation({
    mutationFn: async () => {
      if (needsState) throw new Error("Enter the State these LGAs belong to.");
      const now = new Date().toISOString();
      const payload = toSave.map(({ r, old }) => ({
        // Keep the spelling already on record so the same survey is updated, never duplicated.
        state: old?.state ?? r.state, lga: old?.lga ?? r.lga, survey_year: r.survey_year, survey_type: r.survey_type,
        tf_prevalence: r.tf_prevalence, tt_prevalence: r.tt_prevalence, source: r.source, notes: r.notes, updated_at: now,
        ...(has("tfLow") || has("tfHigh") ? { tf_ci_low: r.tf_ci_low ?? null, tf_ci_high: r.tf_ci_high ?? null } : {}),
        ...(has("rounds") ? { mda_rounds_since: r.mda_rounds_since ?? null } : {}),
      }));
      let saved = 0;
      for (let i = 0; i < payload.length; i += 200) {
        const chunk = payload.slice(i, i + 200);
        const { data, error } = await supabase.from("trachoma_lga_surveys").upsert(chunk as Database["public"]["Tables"]["trachoma_lga_surveys"]["Insert"][], { onConflict: "state,lga,survey_year,survey_type" }).select("id");
        if (error) throw new Error(error.code === "42501" ? "Only administrators can upload prevalence data." : error.message);
        if ((data?.length ?? 0) < chunk.length) throw new Error("Some surveys were not saved. Only administrators can upload prevalence data.");
        saved += chunk.length;
      }
      return saved;
    },
    onSuccess: (n) => { qc.invalidateQueries({ queryKey: ["trachoma-lga-surveys"] }); toast.success(`${n} prevalence survey${n === 1 ? "" : "s"} saved`); onClose(); },
    onError: (e: Error) => { qc.invalidateQueries({ queryKey: ["trachoma-lga-surveys"] }); setErr(e.message); },
  });

  const lgaCount = new Set(rows.map((x) => areaKey(x.r.state, x.r.lga))).size;
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Upload TF / TT prevalence results</DialogTitle>
          <DialogDescription>Choose an Excel or CSV file of survey results, such as a Tropical Data “Key Results” workbook. The State, LGA, survey type, date, TF and TT columns are recognised automatically; review them before saving.</DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2">
          <input ref={input} type="file" accept=".xlsx,.xls,.csv" className="sr-only" aria-label="Prevalence results file" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void readFile(f); }} />
          <Button type="button" variant="outline" onClick={() => input.current?.click()} disabled={busy}><Upload className="mr-1 h-4 w-4" /> {busy ? "Reading…" : loaded ? "Choose another file" : "Choose file"}</Button>
          {loaded && <span className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground"><FileSpreadsheet className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{loaded.name}</span></span>}
        </div>

        {parsed && !parsed.rows.length && <p role="alert" className="rounded-md border border-amber-500/40 bg-amber-50 p-2 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">No prevalence results were recognised in this file. It needs a column for the LGA and one for TF or TT prevalence, with a survey date or year. You can still record surveys one at a time.</p>}

        {parsed && parsed.rows.length > 0 && (
          <div className="space-y-3">
            <div className="rounded-lg border bg-muted/30 p-3 text-xs">
              <p className="font-semibold text-foreground">Recognised {rows.length} survey{rows.length === 1 ? "" : "s"} for {lgaCount} LGA{lgaCount === 1 ? "" : "s"} — sheet “{parsed.sheet}”, headings on row {parsed.headerRow}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {parsed.columns.map((c) => <Badge key={`${c.role}-${c.col}`} variant="secondary" className="max-w-full font-normal" title={c.header}><span className="font-semibold">{ROLE_LABEL[c.role]}</span><span className="ml-1 truncate text-muted-foreground">← {c.header.length > 38 ? `${c.header.slice(0, 38)}…` : c.header}</span></Badge>)}
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div className="space-y-1"><Label>Values in the file are</Label>
                  <Select value={scale} onValueChange={(v) => setScale(v as Scale | "auto")}>
                    <SelectTrigger aria-label="Values in the file are"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="auto">{scale === "auto" ? `Detected: ${parsed.scale === "proportion" ? "proportions (0.05 = 5%)" : "percentages (5 = 5%)"}` : "Detect automatically"}</SelectItem>
                      <SelectItem value="proportion">Proportions (0.05 = 5%)</SelectItem>
                      <SelectItem value="percent">Percentages (5 = 5%)</SelectItem>
                    </SelectContent>
                  </Select></div>
                {(!has("state") || needsState) && <div className="space-y-1"><Label htmlFor="tr-up-state">State for these LGAs</Label><Input id="tr-up-state" value={defaultState} onChange={(e) => setDefaultState(e.target.value)} placeholder="e.g. Yobe" /></div>}
              </div>
              {parsed.warnings.map((w) => <p key={w} className="mt-2 text-amber-700 dark:text-amber-300">{w}</p>)}
            </div>

            <div className="max-h-72 overflow-auto rounded-lg border">
              <table className="w-full min-w-[640px] text-xs">
                <thead className="sticky top-0 bg-card"><tr><th className="p-2 text-left">Row</th><th className="p-2 text-left">LGA · State</th><th className="p-2 text-left">Year · type</th><th className="p-2 text-right">TF 1–9</th><th className="p-2 text-right">TT 15+</th><th className="p-2 text-left">Status</th></tr></thead>
                <tbody>{rows.slice(0, PREVIEW_LIMIT).map(({ r, status }) => (
                  <tr key={r.rowNumber} className="border-t">
                    <td className="p-2 tabular-nums text-muted-foreground">{r.rowNumber}</td>
                    <td className="p-2">{r.lga}{r.lga !== r.rawLga && <span className="text-muted-foreground"> (file: {r.rawLga})</span>} <span className="text-muted-foreground">· {r.state || "State?"}</span></td>
                    <td className="p-2">{r.survey_year} · {TYPE_LABEL[r.survey_type]}</td>
                    <td className={`p-2 text-right tabular-nums ${r.tf_prevalence != null && r.tf_prevalence >= TF_THRESHOLD ? "font-semibold text-rose-700 dark:text-rose-400" : ""}`}>{r.tf_prevalence != null ? `${r.tf_prevalence}%` : "—"}</td>
                    <td className={`p-2 text-right tabular-nums ${r.tt_prevalence != null && r.tt_prevalence >= TT_THRESHOLD ? "font-semibold text-rose-700 dark:text-rose-400" : ""}`}>{r.tt_prevalence != null ? `${r.tt_prevalence}%` : "—"}</td>
                    <td className="p-2">{status}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            {rows.length > PREVIEW_LIMIT && <p className="text-[11px] text-muted-foreground">Showing the first {PREVIEW_LIMIT} of {rows.length}; all will be saved.</p>}
            <p className="text-[11px] text-muted-foreground">Values at or above the WHO thresholds (TF {TF_THRESHOLD}%, TT {TT_THRESHOLD}%) are highlighted. {toSave.length} to save, {rows.length - toSave.length} already recorded.</p>
            {parsed.skipped.length > 0 && (
              <details className="rounded-lg border p-2 text-[11px] text-muted-foreground">
                <summary className="cursor-pointer font-medium text-foreground">{parsed.skipped.length} line{parsed.skipped.length === 1 ? "" : "s"} left out</summary>
                <ul className="mt-1 list-disc pl-4">{parsed.skipped.slice(0, 50).map((s, i) => <li key={i}>Row {s.rowNumber}: {s.reason}</li>)}</ul>
              </details>
            )}
          </div>
        )}

        {err && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-2 text-xs text-destructive">{err}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => { setErr(null); save.mutate(); }} disabled={!toSave.length || save.isPending}>{save.isPending ? "Saving…" : `Save ${toSave.length || ""} survey${toSave.length === 1 ? "" : "s"}`}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
