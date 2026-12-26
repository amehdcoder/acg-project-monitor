import { useMemo, useState } from "react";
import { Info, Layers3, RotateCcw } from "lucide-react";
import type { Association, RiskHousehold } from "@/lib/isc/trachomaAnalysis";
import { simulateJointRisk, usableJointRiskFactors } from "@/lib/isc/trachomaJointRisk";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Slider } from "@/components/ui/slider";

const number = (v: number, digits = 1) => v.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });

function ResultTile({ label, value, sub, testId }: { label: string; value: string; sub: string; testId?: string | undefined }) {
  return (
    <div className="rounded-lg border bg-background/80 p-3">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-xl font-bold tabular-nums text-foreground" data-testid={testId}>{value}</p>
      <p className="mt-1 text-[10px] leading-snug text-muted-foreground">{sub}</p>
    </div>
  );
}

export default function TrachomaJointRiskSimulation({ associations, riskHouseholds }: { associations: Association[]; riskHouseholds: RiskHousehold[] }) {
  const available = useMemo(() => usableJointRiskFactors(associations), [associations]);
  const [chosen, setChosen] = useState<string[] | null>(null);
  const [reach, setReach] = useState(100);
  const defaultIds = useMemo(() => available.slice(0, 2).map((a) => a.id), [available]);
  const selectedIds = (chosen ?? defaultIds).filter((id) => available.some((a) => a.id === id));
  const result = useMemo(() => simulateJointRisk(associations, riskHouseholds, selectedIds, reach), [associations, riskHouseholds, selectedIds.join("|"), reach]);
  const maxPaf = Math.max(result?.jointPaf ?? 0, ...(result?.selected.map((a) => (a.paf ?? 0) * reach / 100) ?? [0]), 1);

  const toggle = (id: string) => {
    const next = selectedIds.includes(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id];
    setChosen(next);
  };

  return (
    <section aria-labelledby="joint-risk-title" className="mt-4 space-y-4 rounded-xl border border-primary/20 bg-gradient-to-br from-primary/5 via-background to-emerald-500/5 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h5 id="joint-risk-title" className="flex items-center gap-2 text-sm font-semibold text-foreground"><Layers3 className="h-4 w-4 text-primary" /> Combined risk-factor intervention simulation</h5>
          <p className="mt-1 max-w-3xl text-[11px] leading-relaxed text-muted-foreground">Select two or more risk factors to estimate their combined prevalence ratio (PR) and joint population attributable fraction (PAF) for unclean faces. The calculation uses the observed overlap between exposures, rather than adding single-factor PAFs.</p>
        </div>
        <Badge variant="outline" className="bg-background/80 text-[10px]">Interactive scenario</Badge>
      </div>

      {available.length < 2 ? (
        <div className="rounded-lg border border-dashed bg-background/70 p-4 text-xs leading-relaxed text-muted-foreground">
          A combined simulation needs at least two risk factors with a PR above 1 and sufficient facial-cleanliness observations. Record child observations together with WASH, flies and medicine-uptake answers to enable it.
        </div>
      ) : (
        <>
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(280px,0.85fr)]">
            <div className="space-y-3 rounded-lg border bg-background/70 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold">Risk factors addressed by the package</p>
                <div className="flex gap-1">
                  <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-[10px]" onClick={() => setChosen(available.map((a) => a.id))}>Select all</Button>
                  <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-[10px]" onClick={() => { setChosen(null); setReach(100); }}><RotateCcw className="mr-1 h-3 w-3" />Reset</Button>
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {available.map((a) => {
                  const checked = selectedIds.includes(a.id);
                  return (
                    <label key={a.id} className={`flex min-h-[52px] cursor-pointer items-start gap-2 rounded-lg border p-2.5 transition-colors ${checked ? "border-primary/50 bg-primary/10" : "bg-background hover:bg-muted/50"}`}>
                      <Checkbox aria-label={`Address ${a.factor}`} checked={checked} onCheckedChange={() => toggle(a.id)} className="mt-0.5 !h-5 !min-h-5 !w-5 !min-w-5" />
                      <span className="min-w-0">
                        <span className="block text-[11px] font-medium leading-snug text-foreground">{a.factor}</span>
                        <span className="mt-1 block text-[10px] tabular-nums text-muted-foreground">PR {a.prevalenceRatio!.toFixed(2)} · single PAF {a.paf!.toFixed(1)}%</span>
                      </span>
                    </label>
                  );
                })}
              </div>
              {selectedIds.length === 1 && <p className="rounded-md bg-amber-500/10 p-2 text-[10px] text-amber-800 dark:text-amber-300">Select at least one more risk factor for a combined-package estimate. The single-factor result remains visible for comparison.</p>}
              <div className="border-t pt-3">
                <div className="mb-2 flex items-center justify-between gap-3">
                  <label htmlFor="joint-risk-reach" className="text-xs font-medium">Combined-package reach among exposed households</label>
                  <output htmlFor="joint-risk-reach" className="rounded-md bg-primary/10 px-2 py-0.5 text-xs font-bold tabular-nums text-primary">{reach}%</output>
                </div>
                <Slider id="joint-risk-reach" aria-label="Combined intervention reach" min={0} max={100} step={5} value={[reach]} onValueChange={([v]) => setReach(v!)} />
                <div className="mt-1 flex justify-between text-[9px] text-muted-foreground"><span>No households reached</span><span>All exposed households reached</span></div>
              </div>
            </div>

            <div className="rounded-lg border bg-background/70 p-3">
              <p className="text-xs font-semibold">How to read the scenario</p>
              <dl className="mt-2 space-y-2 text-[11px] leading-relaxed">
                <div><dt className="font-medium">Combined PR</dt><dd className="text-muted-foreground">Unclean-face prevalence with all selected exposures present relative to none, under a multiplicative no-interaction model.</dd></div>
                <div><dt className="font-medium">Joint PAF</dt><dd className="text-muted-foreground">Share of current unclean-face prevalence potentially avoided if the selected exposures are removed in the stated share of exposed households.</dd></div>
                <div><dt className="font-medium">Observed overlap</dt><dd className="text-muted-foreground">Children are weighted by their household's actual combination of selected exposures, so households with multiple risks are not counted repeatedly.</dd></div>
              </dl>
            </div>
          </div>

          {result && (
            <div className="space-y-4" aria-live="polite">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <ResultTile label="Combined PR" value={number(result.combinedPr, 2)} testId="joint-pr" sub={`95% simulation range ${number(result.combinedPrLow, 2)}–${number(result.combinedPrHigh, 2)}`} />
                <ResultTile label="Joint PAF" value={`${number(result.jointPaf)}%`} testId="joint-paf" sub={`95% simulation range ${number(result.jointPafLow)}–${number(result.jointPafHigh)}%`} />
                <ResultTile label="Projected unclean faces" value={`${number(result.projectedPct)}%`} testId="joint-projected" sub={`Observed baseline ${number(result.baselinePct)}% · ${number(result.preventedPctPoints)} percentage points lower`} />
                <ResultTile label="Potentially prevented" value={number(result.preventedPer1000, 0)} testId="joint-prevented" sub={`per 1,000 children 1–9 at the observed baseline`} />
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-lg border bg-background/70 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold">Unclean-face prevalence after the package</p>
                    <span className="text-[10px] tabular-nums text-muted-foreground">{result.households.toLocaleString()} households · {result.children.toLocaleString()} children</span>
                  </div>
                  <div className="mt-3 flex h-9 overflow-hidden rounded-md border bg-muted" role="img" aria-label={`${number(result.jointPaf)}% potentially preventable and ${number(100 - result.jointPaf)}% remaining`}>
                    <div className="flex items-center justify-center bg-sky-600 text-[10px] font-semibold text-white" style={{ width: `${100 - result.jointPaf}%` }}>{100 - result.jointPaf >= 18 ? `${number(100 - result.jointPaf)}% remaining` : ""}</div>
                    <div className="flex items-center justify-center bg-emerald-500 text-[10px] font-semibold text-white" style={{ width: `${result.jointPaf}%` }}>{result.jointPaf >= 18 ? `${number(result.jointPaf)}% preventable` : ""}</div>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-muted-foreground"><span><i className="mr-1 inline-block h-2 w-2 rounded-sm bg-sky-600" />Remaining prevalence</span><span><i className="mr-1 inline-block h-2 w-2 rounded-sm bg-emerald-500" />Potentially preventable</span></div>
                  <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground"><strong className="text-foreground">{result.overlapHouseholds.toLocaleString()} {result.overlapHouseholds === 1 ? "household" : "households"} ({number(result.overlapPct)}%)</strong> had two or more selected exposures. Their overlap is represented once in the joint estimate across {result.exposurePatterns} observed exposure patterns.</p>
                </div>

                <div className="rounded-lg border bg-background/70 p-3">
                  <p className="text-xs font-semibold">Single-factor PAFs versus the joint scenario</p>
                  <div className="mt-3 space-y-2">
                    {result.selected.map((a) => {
                      const value = (a.paf ?? 0) * reach / 100;
                      return <div key={a.id} className="grid grid-cols-[minmax(100px,1fr)_minmax(90px,1.3fr)_42px] items-center gap-2 text-[10px]"><span className="truncate" title={a.factor}>{a.factor}</span><div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-sky-500" style={{ width: `${value / maxPaf * 100}%` }} /></div><span className="text-right tabular-nums">{number(value)}%</span></div>;
                    })}
                    <div className="grid grid-cols-[minmax(100px,1fr)_minmax(90px,1.3fr)_42px] items-center gap-2 border-t pt-2 text-[10px] font-semibold"><span>Joint package</span><div className="h-2.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${result.jointPaf / maxPaf * 100}%` }} /></div><span className="text-right tabular-nums">{number(result.jointPaf)}%</span></div>
                  </div>
                  <p className="mt-3 text-[10px] leading-relaxed text-muted-foreground">The single-factor PAFs sum to {number(result.singlePafSum)}%, but that sum is not a joint estimate. The observed-overlap scenario gives {number(result.jointPaf)}%; an independent-exposure approximation would give {number(result.independentPaf)}%.</p>
                </div>
              </div>

              <details className="rounded-lg border bg-background/60 p-3 text-[11px] leading-relaxed text-muted-foreground">
                <summary className="cursor-pointer text-xs font-semibold text-foreground"><Info className="mr-1 inline h-3.5 w-3.5" />Calculation, assumptions and limitations</summary>
                <ul className="mt-2 list-disc space-y-1 pl-4">
                  <li>Combined PR = {result.selected.map((a) => a.prevalenceRatio!.toFixed(2)).join(" × ")} = {number(result.combinedPr, 2)}. This assumes multiplicative effects and no interaction between selected exposures.</li>
                  <li>Joint PAF compares the PR-weighted exposure distribution before and after removing the selected exposures. At {reach}% reach, the full-elimination attributable fraction is scaled by {reach / 100}.</li>
                  <li>{result.draws} reproducible lognormal PR draws propagate the reported single-factor intervals. The ranges describe parameter uncertainty only; they are not adjusted causal confidence intervals.</li>
                  <li>The PRs are crude, cross-sectional associations from a supervision sample. Confounding, household clustering and interactions can change the joint estimate. “Addressed” means the exposure is removed; it does not assume that an intervention automatically achieves that removal.</li>
                  <li>This scenario concerns ocular or nasal discharge (unclean faces), not measured TF or TT. It must not be interpreted as an equivalent reduction in Trachoma prevalence.</li>
                </ul>
              </details>
            </div>
          )}
        </>
      )}
    </section>
  );
}
