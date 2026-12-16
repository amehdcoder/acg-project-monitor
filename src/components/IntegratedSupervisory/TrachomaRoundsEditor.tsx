import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { surveyIntervals, type TrachomaSurvey } from "@/lib/isc/trachomaAnalysis";
import { TablePagination, usePagedRows } from "./tablePagination";

const TYPE: Record<string, string> = { baseline: "baseline", impact: "impact", surveillance: "surveillance", other: "other" };

/** One line per pair of consecutive TF surveys in an LGA; the rounds are stored on the later survey. */
export default function TrachomaRoundsEditor({ open, onClose, surveys }: { open: boolean; onClose: () => void; surveys: TrachomaSurvey[] }) {
  const qc = useQueryClient();
  const intervals = useMemo(() => surveyIntervals(surveys).filter((p) => p.to.id), [surveys]);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const valueOf = (id: string, recorded: number | null) => draft[id] ?? (recorded == null ? "" : String(recorded));
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return intervals.filter((p) => (!q || `${p.lga} ${p.state}`.toLowerCase().includes(q)) && (!onlyMissing || valueOf(p.to.id!, p.recorded) === ""));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intervals, search, onlyMissing, onlyMissing ? draft : null]);
  const pager = usePagedRows(shown, 25);

  const changes = intervals.flatMap((p) => {
    const raw = valueOf(p.to.id!, p.recorded).trim();
    const next = raw === "" ? null : Number(raw);
    return next === p.recorded ? [] : [{ p, next }];
  });
  const invalid = changes.find((c) => c.next != null && (!Number.isInteger(c.next) || c.next < 0 || c.next > 30));
  const missing = intervals.filter((p) => valueOf(p.to.id!, p.recorded) === "").length;

  const save = useMutation({
    mutationFn: async () => {
      if (invalid) throw new Error(`${invalid.p.lga} ${invalid.p.to.survey_year}: rounds must be a whole number from 0 to 30.`);
      const now = new Date().toISOString();
      let saved = 0;
      for (let i = 0; i < changes.length; i += 8) {
        const results = await Promise.all(changes.slice(i, i + 8).map((c) => supabase.from("trachoma_lga_surveys").update({ mda_rounds_since: c.next, updated_at: now }).eq("id", c.p.to.id!).select("id")));
        for (const r of results) {
          if (r.error) throw new Error(r.error.message);
          if (!r.data?.length) throw new Error("The rounds were not saved. Only administrators can change prevalence data.");
          saved++;
        }
      }
      return saved;
    },
    onSuccess: (n) => { qc.invalidateQueries({ queryKey: ["trachoma-lga-surveys"] }); toast.success(`MDA rounds saved for ${n} survey interval${n === 1 ? "" : "s"}`); onClose(); },
    onError: (e: Error) => { qc.invalidateQueries({ queryKey: ["trachoma-lga-surveys"] }); setErr(e.message); },
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>MDA rounds between TF surveys</DialogTitle>
          <DialogDescription>For each LGA, enter the actual number of azithromycin MDA rounds delivered between one TF survey and the next. Enter 0 when none were delivered. Leave the box empty when the count is unknown: it remains explicitly marked “Unknown” and is never replaced with the WHO-recommended number.</DialogDescription>
        </DialogHeader>

        {!intervals.length ? (
          <p className="rounded-md border bg-muted/30 p-3 text-xs text-muted-foreground">No LGA has two TF surveys in different years yet. Record or upload at least two surveys for an LGA to enter the rounds between them.</p>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-[160px] flex-1 space-y-1"><Label htmlFor="tr-rounds-search">Find LGA or State</Label><Input id="tr-rounds-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="e.g. Machina" /></div>
              <Button type="button" variant={onlyMissing ? "default" : "outline"} size="sm" aria-pressed={onlyMissing} onClick={() => setOnlyMissing((v) => !v)}>Unknown ({missing})</Button>
            </div>
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full min-w-[620px] text-xs">
                <thead className="bg-muted/40"><tr><th className="p-2 text-left">LGA · State</th><th className="p-2 text-left">Earlier survey</th><th className="p-2 text-left">Later survey</th><th className="p-2 text-right">TF change</th><th className="p-2 text-left">Actual rounds between</th></tr></thead>
                <tbody>{pager.pageRows.map((p) => {
                  const id = p.to.id!, change = p.from.tf_prevalence! > 0 ? ((p.to.tf_prevalence! / p.from.tf_prevalence!) - 1) * 100 : null;
                  return (
                    <tr key={id} className="border-t">
                      <td className="p-2 font-medium">{p.lga} <span className="font-normal text-muted-foreground">· {p.state}</span></td>
                      <td className="p-2 tabular-nums">{p.from.survey_year} {TYPE[p.from.survey_type] ?? ""} · {p.from.tf_prevalence}%</td>
                      <td className="p-2 tabular-nums">{p.to.survey_year} {TYPE[p.to.survey_type] ?? ""} · {p.to.tf_prevalence}%</td>
                      <td className={`p-2 text-right tabular-nums ${change == null ? "text-muted-foreground" : change <= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"}`}>{change == null ? "—" : `${change > 0 ? "+" : ""}${change.toFixed(0)}%`}</td>
                      <td className="p-2">
                        <div className="flex items-center gap-2">
                          <Input type="number" inputMode="numeric" min={0} max={30} step={1} className="h-8 w-24" aria-label={`Rounds for ${p.lga} ${p.from.survey_year} to ${p.to.survey_year}`} placeholder="Unknown" value={valueOf(id, p.recorded)} onChange={(e) => setDraft((d) => ({ ...d, [id]: e.target.value }))} />
                          <span className="text-[10px] leading-tight text-muted-foreground">{valueOf(id, p.recorded) === "" ? <strong className="text-amber-700 dark:text-amber-400">Unknown</strong> : "Recorded"}<br />WHO reference: {p.whoReference} over {p.years} yr</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </div>
            {!shown.length && <p className="text-xs text-muted-foreground">No survey intervals match.</p>}
            <TablePagination page={pager.page} pageSize={pager.pageSize} total={shown.length} onPage={pager.setPage} />
            <p className="text-[11px] leading-relaxed text-muted-foreground">“WHO reference” is contextual only: rounds recommended for the earlier TF level (5–9.9% → 1, 10–29.9% → 3, 30–49.9% → 5, ≥ 50% → 7), limited to one per year. It is not saved or used as the delivered count. Only a number you enter is treated as actual; blank remains Unknown.</p>
          </div>
        )}

        {err && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-2 text-xs text-destructive">{err}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => { setErr(null); save.mutate(); }} disabled={!changes.length || save.isPending}>{save.isPending ? "Saving…" : `Save ${changes.length || ""} change${changes.length === 1 ? "" : "s"}`}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
