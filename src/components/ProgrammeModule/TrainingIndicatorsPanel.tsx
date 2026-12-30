import { useCallback, useEffect, useRef, useState } from "react";
import { BookOpenCheck, GraduationCap, Quote, Sparkles, Target, TrendingUp, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { loadTrainingIndicators, type TrainingIndicator } from "@/lib/quizAssessments/trainingData";
import { MEASURE_LABELS } from "@/lib/quizAssessments/trainingIndicator";
import { cn } from "@/lib/utils";

const REFRESH_MS = 30_000;
const TONES = ["teal", "blue", "purple", "green", "amber"] as const;

/** A number that counts to its new value whenever a submission changes it. */
function Counting({ value, render }: { value: number; render: (shown: number) => string }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    if (start === value) return;
    if (typeof window === "undefined" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) { from.current = value; setShown(value); return; }
    const began = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const share = Math.min(1, (now - began) / 900);
      const eased = 1 - (1 - share) ** 3;
      const next = start + (value - start) * eased;
      setShown(share >= 1 ? value : next);
      if (share < 1) frame = requestAnimationFrame(step); else from.current = value;
    };
    frame = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(frame); from.current = value; };
  }, [value]);
  return <>{render(shown)}</>;
}

const ago = (iso: string | null): string => {
  if (!iso) return "No submissions yet";
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return "Last submission just now";
  if (minutes < 60) return `Last submission ${minutes} min ago`;
  if (minutes < 60 * 24) return `Last submission ${Math.round(minutes / 60)} h ago`;
  return `Last submission ${new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}`;
};

function IndicatorCard({ item, tone, fresh }: { item: TrainingIndicator; tone: string; fresh: boolean }) {
  const { status, figures, activity } = item;
  const shownValue = (n: number) =>
    status.kind === "count" ? Math.round(n).toLocaleString() : status.kind === "percent" ? `${Math.round(n * 10) / 10}%` : `${n > 0 ? "+" : ""}${Math.round(n * 10) / 10} pts`;
  return (
    <article className={cn("relative overflow-hidden rounded-md border bg-card p-4 shadow-soft transition-shadow", `records-kpi-${tone}`, fresh && "ring-2 ring-health-teal/40")}>
      <div className="flex items-start gap-3">
        <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-primary-foreground shadow-card", `records-stage-${tone}`)}>
          {status.kind === "narrative" ? <Quote className="h-5 w-5" /> : <GraduationCap className="h-5 w-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">{item.code}{item.result ? ` · ${item.result}` : ""}</p>
          <h4 className="font-report-display text-sm font-bold leading-snug text-health-ink">{activity.title}</h4>
          {activity.indicator && <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">Indicator: {activity.indicator}</p>}
        </div>
      </div>

      {status.kind === "narrative" ? (
        <div className="mt-4 rounded-md border-l-4 border-health-teal bg-health-surface px-3 py-3">
          <p className="text-[11px] font-bold uppercase tracking-wide text-health-teal">Narrative result so far</p>
          <p className="mt-1 text-sm leading-relaxed text-health-ink">{status.narrative}</p>
        </div>
      ) : (
        <div className="mt-4">
          <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
            <p className="font-report-display text-4xl font-bold tabular-nums leading-none text-health-ink" aria-label={`${status.valueText} ${status.label}`}>
              {status.value === null ? "—" : <Counting value={status.value} render={shownValue} />}
            </p>
            {status.targetText && (
              <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"><Target className="h-3.5 w-3.5" />Target {status.targetText}{status.reached && <span className="rounded-full bg-health-teal/15 px-2 py-0.5 text-health-teal">Reached</span>}</p>
            )}
          </div>
          <p className="mt-1 text-xs font-semibold text-health-ink">{status.label}</p>
          {status.progress !== null && (
            <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(status.progress * 100)} aria-label={`Progress towards the target for ${activity.title}`}>
              <div className={cn("h-full rounded-full transition-[width] duration-700 ease-out", `records-stage-${tone}`)} style={{ width: `${Math.max(status.progress * 100, status.progress > 0 ? 3 : 0)}%` }} />
            </div>
          )}
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{status.narrative}</p>
        </div>
      )}

      <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-border/70 pt-3 text-center">
        <div><dt className="flex items-center justify-center gap-1 text-[10px] font-semibold uppercase text-muted-foreground"><Users className="h-3 w-3" />People</dt><dd className="text-sm font-bold tabular-nums text-health-ink">{figures.participants.toLocaleString()}</dd></div>
        <div><dt className="flex items-center justify-center gap-1 text-[10px] font-semibold uppercase text-muted-foreground"><BookOpenCheck className="h-3 w-3" />Pre · Post</dt><dd className="text-sm font-bold tabular-nums text-health-ink">{figures.preCount.toLocaleString()} · {figures.postCount.toLocaleString()}</dd></div>
        <div><dt className="flex items-center justify-center gap-1 text-[10px] font-semibold uppercase text-muted-foreground"><TrendingUp className="h-3 w-3" />Average</dt><dd className="text-sm font-bold tabular-nums text-health-ink">{figures.meanPre === null ? "—" : `${Math.round(figures.meanPre)}%`} → {figures.meanPost === null ? "—" : `${Math.round(figures.meanPost)}%`}</dd></div>
      </dl>
      <p className="mt-3 text-[11px] text-muted-foreground">
        {item.quizzes.length === 1 ? `From “${item.quizzes[0]!.title}”` : `From ${item.quizzes.length} linked assessments`} · {ago(figures.lastAt)}
        {item.chosen ? ` · Counted as: ${MEASURE_LABELS[item.chosen].toLowerCase()}` : ""}
        {!item.inLogframe ? " · This activity is no longer in the logframe" : ""}
      </p>
    </article>
  );
}

/**
 * Training activities of the logframe that have an assessment linked, each with its indicator's value as it stands
 * now. It refreshes by itself as tests are sent, and stays out of the way for projects with nothing linked.
 */
export default function TrainingIndicatorsPanel({ projectId }: { projectId: string }) {
  const [items, setItems] = useState<TrainingIndicator[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const previous = useRef<Map<string, string>>(new Map());

  const load = useCallback(async () => {
    try {
      const next = await loadTrainingIndicators(projectId);
      const changed = new Set<string>();
      for (const item of next) {
        const mark = `${item.figures.participants}|${item.figures.postCount}|${item.figures.lastAt}`;
        const before = previous.current.get(item.code);
        if (before !== undefined && before !== mark) changed.add(item.code);
        previous.current.set(item.code, mark);
      }
      setItems(next);
      setFailed(false);
      if (changed.size) { setFresh(changed); window.setTimeout(() => setFresh(new Set()), 2500); }
    } catch {
      setFailed(true);
    }
  }, [projectId]);

  useEffect(() => {
    previous.current = new Map();
    setItems(null);
    void load();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => { clearTimeout(timer); timer = setTimeout(() => void load(), 700); };
    const whenVisible = () => { if (document.visibilityState === "visible") soon(); };
    // Rows the viewer may read arrive at once; the regular check covers everyone else, since only totals are shared.
    const channel = supabase
      .channel(`training-indicators-${projectId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "quiz_attempts" }, soon)
      .on("postgres_changes", { event: "*", schema: "public", table: "quiz_kobo_submissions" }, soon)
      .on("postgres_changes", { event: "*", schema: "public", table: "quiz_external_results" }, soon)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "quizzes", filter: `project_id=eq.${projectId}` }, soon)
      .subscribe();
    const poll = setInterval(whenVisible, REFRESH_MS);
    window.addEventListener("quiz-assessment-updated", soon);
    window.addEventListener("online", soon);
    document.addEventListener("visibilitychange", whenVisible);
    return () => {
      clearTimeout(timer);
      clearInterval(poll);
      window.removeEventListener("quiz-assessment-updated", soon);
      window.removeEventListener("online", soon);
      document.removeEventListener("visibilitychange", whenVisible);
      void supabase.removeChannel(channel);
    };
  }, [projectId, load]);

  if (!items?.length) return null;
  return (
    <section className="rounded-md border border-health-blue/15 bg-card shadow-soft" aria-label="Training and learning indicators">
      <header className="flex min-h-12 flex-wrap items-center justify-between gap-3 border-b border-health-blue/10 px-3 py-2">
        <div className="flex items-center gap-2.5">
          <span className="records-stage-purple flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-primary-foreground shadow-soft"><Sparkles className="h-3.5 w-3.5" /></span>
          <div>
            <h3 className="font-report-display text-sm font-bold text-health-ink">Training &amp; learning indicators</h3>
            <p className="text-[10px] text-muted-foreground">Logframe training activities, reported from their linked Pre- and Post-tests</p>
          </div>
        </div>
        <p className="flex items-center gap-2 text-[11px] font-semibold text-health-teal" aria-live="polite">
          <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-health-teal/60 motion-reduce:animate-none" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-health-teal" /></span>
          {failed ? "Showing the last saved totals" : "Live · updates as tests are sent"}
        </p>
      </header>
      <div className="grid gap-2 p-2 md:grid-cols-2 2xl:grid-cols-3">
        {items.map((item, index) => <IndicatorCard key={item.code} item={item} tone={TONES[index % TONES.length]!} fresh={fresh.has(item.code)} />)}
      </div>
    </section>
  );
}
