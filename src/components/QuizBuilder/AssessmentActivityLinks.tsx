import { useEffect, useMemo, useState } from "react";
import { GraduationCap, Link2, Save, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { loadProjectLogframe, saveProjectLogframe } from "@/lib/programmeModule/logframeStore";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { detectMeasure, isMeasure, MEASURE_LABELS, TRAINING_MEASURES, type TrainingActivity } from "@/lib/quizAssessments/trainingIndicator";

interface LinkedQuiz { id: string; title: string; logframe_activity_code: string | null; logframe_measure: string | null }
interface Choice extends TrainingActivity { result: string; training: boolean }

const TRAINING_WORDS = /train|orient|workshop|capacity|knowledge|course|sensiti[sz]|mentor|coach|learning|refresher|induction|skills?/i;
const NONE = "none";
const AUTO = "auto";

/**
 * Links each assessment to one activity of the project's logframe. From then on the activity's indicator is
 * reported from the assessment's Pre- and Post-test results: on the records dashboard as tests arrive, in the
 * Programme Report for each month, and to each participant at the end of their test on the phone.
 */
export default function AssessmentActivityLinks({ projectId, onSaved }: { projectId: string; onSaved: () => void }) {
  const { toast } = useToast();
  const [quizzes, setQuizzes] = useState<LinkedQuiz[]>([]);
  const [activities, setActivities] = useState<Choice[]>([]);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [measures, setMeasures] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setQuizzes([]);
    setError("");
    void Promise.all([
      loadProjectLogframe(projectId),
      supabase.from("quizzes").select("id,title,logframe_activity_code,logframe_measure").eq("project_id", projectId).order("title"),
    ]).then(([lf, result]) => {
      if (cancelled) return;
      if (result.error) { setError(result.error.message); return; }
      setActivities(lf.objectives.flatMap((o) => o.results.flatMap((r) => r.activities.map((a) => ({
        code: a.code, title: a.title, indicator: a.indicator, targets: a.targets, totalTarget: a.totalTarget, isPercent: a.isPercent,
        result: r.title, training: TRAINING_WORDS.test(`${a.title} ${a.indicator}`),
      })))));
      setQuizzes(result.data || []);
      setLinks(Object.fromEntries((result.data || []).map((q) => [q.id, q.logframe_activity_code || NONE])));
      setMeasures(Object.fromEntries((result.data || []).map((q) => [q.id, isMeasure(q.logframe_measure) ? q.logframe_measure : AUTO])));
    }).catch((e) => { if (!cancelled) setError(String(e)); });
    return () => { cancelled = true; };
  }, [projectId]);

  const byCode = useMemo(() => new Map(activities.map((a) => [a.code, a])), [activities]);
  const training = activities.filter((a) => a.training);
  const others = activities.filter((a) => !a.training);

  const save = async (quiz: LinkedQuiz) => {
    setBusy(quiz.id);
    setError("");
    try {
      const code = links[quiz.id] === NONE ? null : (links[quiz.id] ?? null);
      const measure = code && measures[quiz.id] !== AUTO && isMeasure(measures[quiz.id]) ? measures[quiz.id]! : null;
      // Totals are matched to the stored logframe, so a project still on the starter logframe saves its own copy first.
      const { data, error: readError } = await supabase.from("programme_logframes").select("project_id").eq("project_id", projectId).maybeSingle();
      if (readError) throw readError;
      if (!data) await saveProjectLogframe(projectId, await loadProjectLogframe(projectId));
      const { error: saveError } = await supabase.from("quizzes").update({ logframe_activity_code: code, logframe_measure: measure }).eq("id", quiz.id).eq("project_id", projectId);
      if (saveError) throw saveError;
      setQuizzes((list) => list.map((q) => (q.id === quiz.id ? { ...q, logframe_activity_code: code, logframe_measure: measure } : q)));
      toast({ title: code ? "Training activity linked" : "Link removed", description: code ? "Its indicator now updates from this assessment's results." : "This assessment no longer reports to the logframe." });
      onSaved();
      window.dispatchEvent(new Event("quiz-assessment-updated"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the activity link");
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="space-y-4 border-t border-border pt-5">
      <div>
        <h3 className="flex items-center gap-2 font-semibold"><Link2 className="h-4 w-4 text-health-teal" />Link assessments to logframe training activities</h3>
        <p className="mt-1 text-sm text-muted-foreground">Choose the training each assessment belongs to. Its indicator then updates by itself on the Beneficiary Records dashboard as tests are sent, fills the Programme Report each month, and is shown to participants at the end of their test in the mobile app.</p>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {quizzes.length === 0 ? <p className="text-sm text-muted-foreground">This project has no assessments yet. Create one above, then link it here.</p> : !activities.length ? <p className="text-sm text-muted-foreground">This project's logframe has no activities yet. Add them under Programme Report → Build logframe, then link an assessment here.</p> : quizzes.map((quiz) => {
        const code = links[quiz.id] || NONE;
        const activity = byCode.get(code);
        const chosen = measures[quiz.id] || AUTO;
        const detected = activity ? detectMeasure(activity) : null;
        const dirty = (quiz.logframe_activity_code || NONE) !== code || (code !== NONE && (isMeasure(quiz.logframe_measure) ? quiz.logframe_measure : AUTO) !== chosen);
        return (
          <div key={quiz.id} className="space-y-3 rounded-md border border-border bg-card p-4">
            <p className="flex items-center gap-2 text-sm font-semibold"><GraduationCap className="h-4 w-4 shrink-0 text-health-teal" />{quiz.title}</p>
            <div className="grid items-start gap-3 lg:grid-cols-[2fr_1fr_auto]">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-muted-foreground">Training activity</p>
                <Select value={code} onValueChange={(v) => setLinks((s) => ({ ...s, [quiz.id]: v }))}>
                  <SelectTrigger aria-label={`Training activity for ${quiz.title}`} className="h-auto min-h-12 [&>span]:whitespace-normal [&>span]:text-left"><SelectValue /></SelectTrigger>
                  <SelectContent className="max-w-[min(700px,90vw)]">
                    <SelectItem value={NONE}>Not linked — does not report to the logframe</SelectItem>
                    {code !== NONE && !activity && <SelectItem value={code}>{code} · no longer in the logframe</SelectItem>}
                    {training.length > 0 && <SelectGroup><SelectLabel>Training activities</SelectLabel>{training.map((a) => <SelectItem key={a.code} value={a.code} className="whitespace-normal">{a.code} · {a.title}</SelectItem>)}</SelectGroup>}
                    {others.length > 0 && <SelectGroup><SelectLabel>Other activities</SelectLabel>{others.map((a) => <SelectItem key={a.code} value={a.code} className="whitespace-normal">{a.code} · {a.title}</SelectItem>)}</SelectGroup>}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <p className="text-xs font-semibold text-muted-foreground">How the indicator is counted</p>
                <Select value={chosen} disabled={code === NONE} onValueChange={(v) => setMeasures((s) => ({ ...s, [quiz.id]: v }))}>
                  <SelectTrigger aria-label={`How the indicator is counted for ${quiz.title}`} className="h-auto min-h-12 [&>span]:whitespace-normal [&>span]:text-left"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={AUTO}>Automatic{detected ? ` — ${MEASURE_LABELS[detected].toLowerCase()}` : ""}</SelectItem>
                    {TRAINING_MEASURES.map((m) => <SelectItem key={m} value={m}>{MEASURE_LABELS[m]}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <Button className="gap-2 lg:mt-5" variant={dirty ? "default" : "outline"} aria-label={`Save activity link for ${quiz.title}`} disabled={busy === quiz.id} onClick={() => void save(quiz)}><Save className="h-4 w-4" />Save</Button>
            </div>
            {activity && (
              <p className="flex items-start gap-2 rounded-md bg-health-surface px-3 py-2 text-sm text-health-ink">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-health-teal" />
                <span><span className="font-semibold">Indicator: {activity.indicator || "not written yet"}.</span> Reported as {MEASURE_LABELS[chosen !== AUTO && isMeasure(chosen) ? chosen : detected!].toLowerCase()}{(chosen !== AUTO && isMeasure(chosen) ? chosen : detected) === "narrative" ? ": a written summary of the results, with no number." : "."}</span>
              </p>
            )}
          </div>
        );
      })}
      <p className="text-sm text-muted-foreground">Each assessment reports only to its selected activity, and each person counts once per activity. Assessments linked to the same activity share one way of counting.</p>
    </div>
  );
}
