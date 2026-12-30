import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import {
  Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle,
} from "@/components/ui/sheet";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import TablePagination from "@/components/ui/table-pagination";
import { useTablePagination } from "@/hooks/useTablePagination";
import {
  ArrowLeft, Users, TrendingUp, TrendingDown, BarChart3, Award, CheckCircle, XCircle,
  BookOpen, Target, Percent, Activity, Brain, Lightbulb, AlertTriangle, Radio,
  FileSpreadsheet, FileText, Sigma, Download,
} from "lucide-react";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import PetalDonutChart from "@/components/charts/PetalDonutChart";
import { InfoDonut, InfoBarH } from "@/components/IntegratedSupervisory/charts/InfographicCharts";
import { useQuizKobo } from "@/hooks/useQuizKobo";
import {
  bandBreakdown, filterByGroup, improvementSummary,
  pairedTTest as koboPairedTTest, pairParticipants,
} from "@/lib/quizKobo/analytics";
import { groupsOf } from "@/lib/quizKobo/scoring";
import { koboItemStats, uniqueParticipantCount } from "@/lib/quizKobo/itemAnalysis";
import { fullSyncKobo } from "@/lib/quizKobo/fullSync";
import { pairingConsistency } from "@/lib/quizKobo/pairingCheck";
import { needsIdentityRepair, repairKoboIdentity } from "@/lib/quizKobo/identityRepair";
import { exportKoboCSV, exportKoboPDF, fmtP } from "@/lib/quizKobo/exports";
import { supabase } from "@/integrations/supabase/client";
import { sanitizeHtml } from "@/lib/sanitizeHtml";
import TrainingInsightsPanel from "./TrainingInsightsPanel";
import { trainingInsights, type TrainingObservation } from "@/lib/quizAssessments/trainingInsights";
import { meanConfidenceInterval } from "@/lib/statisticalInference";

import { toast } from "@/hooks/use-toast";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  LineChart, Line, PieChart, Pie, Cell, RadarChart, PolarGrid, PolarAngleAxis,
  PolarRadiusAxis, Radar, AreaChart, Area, ScatterChart, Scatter, ZAxis,
} from "recharts";


interface QuizAnalyticsProps {
  quiz: {
    id: string;
    title: string;
    passing_score: number;
  };
  onBack: () => void;
}

interface Attempt {
  id: string;
  user_id: string;
  attempt_type: string;
  score: number;
  total_points: number;
  percentage: number;
  completed_at: string;
  answers: Record<string, string>;
  /** Set when a phone that joined the project by code took the test: which phone, and the collector name it gave. */
  device_key?: string | null;
  participant_name?: string | null;
}

interface QuestionRow {
  id: string;
  question_text: string;
  correct_answer: string;
  options: { label: string; value: string }[];
  sort_order: number;
}


// ───── Statistical helpers ─────
function mean(arr: number[]) { return arr.reduce((s, v) => s + v, 0) / arr.length; }
function variance(arr: number[]) { const m = mean(arr); return arr.reduce((s, v) => s + (v - m) ** 2, 0) / (arr.length - 1); }
function stdDev(arr: number[]) { return Math.sqrt(variance(arr)); }
function median(arr: number[]) {
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1]! + s[mid]!) / 2;
}

function pairedTTest(pre: number[], post: number[]) {
  const n = pre.length;
  if (n < 2) return { t: 0, p: 1, df: 0, significant: false, method: "paired t-test" };
  const diffs = pre.map((v, i) => post[i]! - v);
  const dMean = mean(diffs);
  const dStd = stdDev(diffs);
  const se = dStd / Math.sqrt(n);
  const t = se === 0 ? 0 : dMean / se;
  const df = n - 1;
  const p = tDistPValue(Math.abs(t), df);
  return { t: Math.round(t * 1000) / 1000, p: Math.round(p * 10000) / 10000, df, significant: p < 0.05, method: "paired t-test" };
}

function zTest(pre: number[], post: number[]) {
  const n1 = pre.length, n2 = post.length;
  const m1 = mean(pre), m2 = mean(post);
  const v1 = variance(pre), v2 = variance(post);
  const se = Math.sqrt(v1 / n1 + v2 / n2);
  const z = se === 0 ? 0 : (m2 - m1) / se;
  const p = 2 * (1 - normalCDF(Math.abs(z)));
  return { z: Math.round(z * 1000) / 1000, p: Math.round(p * 10000) / 10000, significant: p < 0.05, method: "z-test" };
}

function normalCDF(x: number) {
  const a1 = 0.254829592, a2 = -0.284496736, a3 = 1.421413741, a4 = -1.453152027, a5 = 1.061405429;
  const p = 0.3275911;
  const sign = x < 0 ? -1 : 1;
  x = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + p * x);
  const y = 1 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
  return 0.5 * (1 + sign * y);
}

function tDistPValue(t: number, df: number): number {
  if (df >= 30) return 2 * (1 - normalCDF(t));
  const x = df / (df + t * t);
  const a = df / 2;
  const b = 0.5;
  let result = Math.pow(x, a) * Math.pow(1 - x, b) / (a * beta(a, b));
  let sum = 1, term = 1;
  for (let i = 0; i < 200; i++) {
    term *= (a + i) * x / (a + b + i);
    sum += term;
    if (Math.abs(term) < 1e-10) break;
  }
  result *= sum;
  return Math.min(1, Math.max(0, result));
}

function beta(a: number, b: number) {
  return Math.exp(lgamma(a) + lgamma(b) - lgamma(a + b));
}

function lgamma(x: number): number {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.001208650973866179, -0.000005395239384953];
  let y = x, tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (let j = 0; j < 6; j++) ser += c[j]! / ++y;
  return -tmp + Math.log(2.5066282746310005 * ser / x);
}

function cohensD(pre: number[], post: number[]) {
  const pooledStd = Math.sqrt((variance(pre) + variance(post)) / 2);
  if (pooledStd === 0) return 0;
  return Math.round(((mean(post) - mean(pre)) / pooledStd) * 1000) / 1000;
}

function confidenceInterval95(arr: number[]) {
  if (arr.length < 2) return { lower: 0, upper: 0 };
  const m = mean(arr);
  const se = stdDev(arr) / Math.sqrt(arr.length);
  const z = 1.96;
  return { lower: Math.round((m - z * se) * 100) / 100, upper: Math.round((m + z * se) * 100) / 100 };
}

const COLORS = {
  pre: "hsl(220, 70%, 55%)",
  post: "hsl(150, 60%, 45%)",
  preLight: "hsl(220, 70%, 80%)",
  postLight: "hsl(150, 60%, 75%)",
  accent: "hsl(35, 90%, 55%)",
  danger: "hsl(0, 70%, 55%)",
  purple: "hsl(270, 60%, 55%)",
};

const PIE_COLORS = ["#059669", "#DC2626"];

const QuizAnalytics = ({ quiz, onBack }: QuizAnalyticsProps) => {
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [questions, setQuestions] = useState<QuestionRow[]>([]);
  const [profiles, setProfiles] = useState<Record<string, { first_name: string; last_name: string }>>({});
  const [loading, setLoading] = useState(true);
  const [externalRows, setExternalRows] = useState<TrainingObservation[]>([]);
  const [loadError, setLoadError] = useState("");

  // ───── KoboToolbox realtime ingestion (embedded across every tab) ─────
  const { config: koboConfig, submissions: koboSubmissions, live: koboLive, lastEventAt: koboLastEvent, loading: koboLoading, reload: koboReload } =
    useQuizKobo(quiz.id);
  const [koboGroup, setKoboGroup] = useState("all");
  const [repairing, setRepairing] = useState(false);
  const [repairTried, setRepairTried] = useState(false);

  // Self-heal legacy configurations that never stored the participant-name
  // field, so synced rows stop showing raw codes ("Option 2") as names.
  useEffect(() => {
    if (!koboConfig || repairTried || !needsIdentityRepair(koboConfig)) return;
    setRepairTried(true);
    setRepairing(true);
    repairKoboIdentity(koboConfig)
      .then((res) => {
        if (res.repaired) {
          toast({
            title: "Kobo identity mapping repaired",
            description: `Participant names resolved from “${res.nameField}”. ${res.rescored} submission(s) re-scored.`,
          });
          void koboReload();
        }
      })
      .catch((e) => console.warn("Kobo identity repair failed:", (e as Error).message))
      .finally(() => setRepairing(false));
  }, [koboConfig, repairTried, koboReload]);

  const forceResync = async () => {
    if (!koboConfig) return;
    setRepairing(true);
    try {
      await repairKoboIdentity(koboConfig).catch(() => null);
      const res = await fullSyncKobo(koboConfig);
      toast({
        title: "Synced with KoboToolbox",
        description: `${res.saved} of ${res.fetched} submission(s) re-scored${res.deleted ? `, ${res.deleted} removed (deleted on Kobo)` : ""}.`,
      });
      void koboReload();
    } catch (e) {
      toast({ title: "Sync failed", description: (e as Error).message, variant: "destructive" });
    } finally {
      setRepairing(false);
    }
  };

  /**
   * Continuous reconciliation with KoboToolbox: re-scores edited submissions
   * and removes rows deleted on Kobo. Realtime pushes both to the UI.
   */
  const syncing = useRef(false);
  const runReconcile = useCallback(async () => {
    if (!koboConfig || syncing.current) return;
    syncing.current = true;
    try {
      await fullSyncKobo(koboConfig);
    } catch (e) {
      console.warn("Kobo reconcile failed:", (e as Error).message);
    } finally {
      syncing.current = false;
    }
  }, [koboConfig]);

  useEffect(() => {
    if (!koboConfig) return;
    void runReconcile();
    // Near-realtime: KoboToolbox REST Services only push new/edited rows, so a
    // tight reconciliation loop is what surfaces edits and deletions instantly.
    const id = setInterval(() => {
      if (document.visibilityState === "visible") void runReconcile();
    }, 15_000);
    const onFocus = () => { if (document.visibilityState === "visible") void runReconcile(); };
    document.addEventListener("visibilitychange", onFocus);
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onFocus);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onFocus);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onFocus);
    };
  }, [koboConfig, runReconcile]);




  const koboGroups = useMemo(() => {
    const fromConfig = groupsOf(koboConfig?.question_config ?? []);
    if (fromConfig.length) return fromConfig;
    const codes = new Map<string, number>();
    koboSubmissions.forEach((s) => {
      if (s.intervention_group) codes.set(s.intervention_group, (codes.get(s.intervention_group) ?? 0) + 1);
    });
    return [...codes.entries()].map(([code, count]) => ({ code, label: code, count }));
  }, [koboConfig, koboSubmissions]);

  const koboRows = useMemo(() => filterByGroup(koboSubmissions, koboGroup), [koboSubmissions, koboGroup]);
  const koboIdentity = koboConfig?.identity_fields ?? null;
  const koboPairs = useMemo(() => pairParticipants(koboRows, koboIdentity), [koboRows, koboIdentity]);
  const koboPairing = useMemo(() => pairingConsistency(koboPairs), [koboPairs]);
  const koboStats = useMemo(() => koboPairedTTest(koboPairs), [koboPairs]);
  const koboSummary = useMemo(
    () => improvementSummary(koboPairs, koboRows, quiz.passing_score),
    [koboPairs, koboRows, quiz.passing_score],
  );
  const koboBands = useMemo(() => bandBreakdown(koboRows), [koboRows]);
  const koboPreBands = useMemo(() => bandBreakdown(koboRows.filter((r) => r.assessment_type === "pre")), [koboRows]);
  const koboPostBands = useMemo(() => bandBreakdown(koboRows.filter((r) => r.assessment_type === "post")), [koboRows]);
  const koboItems = useMemo(
    () => koboItemStats(koboRows, koboConfig?.question_config ?? null, koboIdentity),
    [koboRows, koboConfig, koboIdentity],
  );
  const koboMaxScore = useMemo(
    () => koboRows.reduce((m, r) => Math.max(m, Number(r.max_score) || 0), 0),
    [koboRows],
  );
  const koboGroupLabel = koboGroup === "all"
    ? "All Questions"
    : `${koboGroups.find((g) => g.code === koboGroup)?.label ?? koboGroup} MDA`;



  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const fetchResults = async () => {
      setLoading(true); setLoadError("");
      try {
        const data: any[] = [], imported: TrainingObservation[] = [];
        for (let offset = 0; ; offset += 500) {
          const { data: page, error } = await supabase.from("quiz_attempts").select("*").eq("quiz_id", quiz.id).not("completed_at", "is", null).order("id").range(offset, offset + 499);
          if (error) throw error;
          data.push(...(page ?? [])); if (!page || page.length < 500) break;
        }
        for (let offset = 0; ; offset += 500) {
          const { data: page, error } = await supabase.from("quiz_external_results").select("*").eq("quiz_id", quiz.id).order("id").range(offset, offset + 499);
          if (error) throw error;
          imported.push(...(page ?? []).map((r) => ({ ...r, participant_key: `external:${r.participant_key}`, percentage: Number(r.percentage) }))); if (!page || page.length < 500) break;
        }
        const { data: qData, error: qError } = await supabase.from("quiz_questions").select("id,question_text,correct_answer,options,sort_order").eq("quiz_id", quiz.id).order("sort_order");
        if (qError) throw qError;
        const map: Record<string, { first_name: string; last_name: string }> = {};
        const userIds = [...new Set(data.map((a) => a.user_id))];
        for (let i = 0; i < userIds.length; i += 100) {
          const { data: profs, error } = await supabase.from("profiles").select("user_id,first_name,last_name").in("user_id", userIds.slice(i, i + 100));
          if (error) throw error;
          for (const p of profs ?? []) map[p.user_id] = { first_name: p.first_name ?? "", last_name: p.last_name ?? "" };
        }
        if (!active) return;
        setProfiles(map); setExternalRows(imported);
        setQuestions((qData ?? []).map((q) => ({ ...q, options: (q.options as any) ?? [], sort_order: q.sort_order ?? 0 })));
        setAttempts(data.filter((a) => Number(a.total_points) > 0).map((a) => ({ ...a, score: Number(a.score), total_points: Number(a.total_points), percentage: Number(a.percentage), answers: a.answers && typeof a.answers === "object" && !Array.isArray(a.answers) ? a.answers : {} })));
      } catch (e) { if (active) setLoadError(e instanceof Error ? e.message : "Some quiz results could not be loaded. Refresh before making training decisions."); }
      finally { if (active) setLoading(false); }
    };
    void fetchResults();
    const refresh = () => { clearTimeout(timer); timer = setTimeout(() => void fetchResults(), 500); };
    const channel = supabase.channel(`quiz-training-${quiz.id}`).on("postgres_changes", { event: "*", schema: "public", table: "quiz_attempts", filter: `quiz_id=eq.${quiz.id}` }, refresh).on("postgres_changes", { event: "*", schema: "public", table: "quiz_external_results", filter: `quiz_id=eq.${quiz.id}` }, refresh).subscribe();
    window.addEventListener("quiz-assessment-updated", refresh);
    window.addEventListener("online", refresh);
    return () => { active = false; clearTimeout(timer); window.removeEventListener("quiz-assessment-updated", refresh); window.removeEventListener("online", refresh); void supabase.removeChannel(channel); };
  }, [quiz.id]);

  const trainingRows = useMemo<TrainingObservation[]>(() => [
    ...attempts.map((a) => ({ id: a.id, quiz_id: quiz.id, participant_key: a.device_key ? `app:${a.user_id}:${a.device_key}` : `app:${a.user_id}`, participant_name: a.participant_name?.trim() || [profiles[a.user_id]?.first_name, profiles[a.user_id]?.last_name].filter(Boolean).join(" ") || "Unnamed participant", assessment_type: a.attempt_type, percentage: a.percentage, submitted_at: a.completed_at, items: questions.filter((q) => q.correct_answer !== null && q.correct_answer !== "").map((q) => { const given = a.answers[q.id]; return { key: q.id, label: q.question_text, correct: given == null || given === "" ? false : String(given) === String(q.correct_answer), answer: q.options.find((o) => String(o.value) === String(given))?.label ?? String(given ?? "") }; }) })),
    ...koboRows.filter((r) => Number(r.max_score) > 0).map((r) => ({ id: r.id, quiz_id: quiz.id, participant_key: `kobo:${r.participant_key}`, participant_name: r.participant_name, assessment_type: r.assessment_type, percentage: Number(r.percentage), submitted_at: r.submitted_at, cohort: r.intervention_group, items: (r.per_question ?? []).filter((q) => q.points > 0 && !!q.correct?.trim()).map((q) => ({ key: `${q.group}/${q.name}`, label: q.label || q.name, correct: q.isCorrect, answer: q.answer })) })),
    ...externalRows,
  ], [attempts, profiles, questions, koboRows, externalRows, quiz.id]);
  const training = useMemo(() => trainingInsights(trainingRows, [quiz]), [trainingRows, quiz]);

  const analysis = useMemo(() => {
    const native = training.participants.filter((p) => p.source === "app");
    const preIds = new Set(native.flatMap((p) => p.pre?.id ? [p.pre.id] : []));
    const postIds = new Set(native.flatMap((p) => p.post?.id ? [p.post.id] : []));
    const preAttempts = attempts.filter((a) => preIds.has(a.id));
    const postAttempts = attempts.filter((a) => postIds.has(a.id));
    const pairedUsers = native.flatMap((p) => p.pre && p.post ? [{ userId: p.pre.participant_key.slice(4), pre: p.pre.percentage, post: p.post.percentage, diff: p.post.percentage - p.pre.percentage }] : []);

    const preScores = pairedUsers.map(p => p.pre);
    const postScores = pairedUsers.map(p => p.post);
    const allPreScores = preAttempts.map(a => a.percentage);
    const allPostScores = postAttempts.map(a => a.percentage);

    const n = pairedUsers.length;
    let testResult: any = null;
    if (n >= 2) {
      const ci = meanConfidenceInterval(pairedUsers.map((p) => p.diff));
      testResult = { t: ci && ci.se > 0 ? ci.mean / ci.se : 0, p: ci?.pValue ?? 1, df: n - 1, significant: ci?.significant ?? false, method: "paired t-test" };
      testResult.effectSize = ci && ci.sd > 0 ? ci.mean / ci.sd : 0;
      testResult.n = n;
      testResult.preMean = Math.round(mean(preScores) * 100) / 100;
      testResult.postMean = Math.round(mean(postScores) * 100) / 100;
      testResult.improvement = Math.round((mean(postScores) - mean(preScores)) * 100) / 100;
      testResult.preCI = confidenceInterval95(preScores);
      testResult.postCI = confidenceInterval95(postScores);
    }

    return {
      totalParticipants: new Set(attempts.map(a => a.user_id)).size,
      preCount: preAttempts.length,
      postCount: postAttempts.length,
      hasPre: allPreScores.length > 0,
      hasPost: allPostScores.length > 0,
      pairedCount: n,
      preMean: allPreScores.length > 0 ? Math.round(mean(allPreScores) * 100) / 100 : 0,
      postMean: allPostScores.length > 0 ? Math.round(mean(allPostScores) * 100) / 100 : 0,
      preMedian: allPreScores.length > 0 ? Math.round(median(allPreScores)! * 100) / 100 : 0,
      postMedian: allPostScores.length > 0 ? Math.round(median(allPostScores)! * 100) / 100 : 0,
      preStd: allPreScores.length > 1 ? Math.round(stdDev(allPreScores) * 100) / 100 : 0,
      postStd: allPostScores.length > 1 ? Math.round(stdDev(allPostScores) * 100) / 100 : 0,
      prePassRate: allPreScores.length > 0 ? Math.round((allPreScores.filter(s => s >= quiz.passing_score).length / allPreScores.length) * 100) : 0,
      postPassRate: allPostScores.length > 0 ? Math.round((allPostScores.filter(s => s >= quiz.passing_score).length / allPostScores.length) * 100) : 0,
      testResult,
      pairedData: pairedUsers,
      preAttempts,
      postAttempts,
      improvedCount: pairedUsers.filter(p => p.post > p.pre).length,
      declinedCount: pairedUsers.filter(p => p.post < p.pre).length,
      noChangeCount: pairedUsers.filter(p => p.post === p.pre).length,
    };
  }, [attempts, quiz.passing_score, training]);

  // ───── Unified dataset: in-app attempts + KoboToolbox ingested submissions ─────
  const unifiedPairs = useMemo(() => training.participants.map((p) => ({ key: p.key, name: p.name, group: p.cohort, pre: p.pre?.percentage ?? null, post: p.post?.percentage ?? null, diff: p.gain, source: p.source === "kobo" ? "Kobo" : p.source === "app" ? "In-app" : "Imported" })), [training]);
  // Supplemental scores include imported results; no unmatched result becomes zero.
  const koboPre = useMemo(() => training.participants.filter((p) => p.source !== "app").flatMap((p) => p.pre ? [p.pre.percentage] : []), [training]);
  const koboPost = useMemo(() => training.participants.filter((p) => p.source !== "app").flatMap((p) => p.post ? [p.post.percentage] : []), [training]);
  const kpi = useMemo(() => {
    const allPre = training.participants.flatMap((p) => p.pre ? [p.pre.percentage] : []);
    const allPost = training.participants.flatMap((p) => p.post ? [p.post.percentage] : []);
    return { participants: training.participants.length, paired: training.pairs.length, preCount: allPre.length, postCount: allPost.length, preMean: allPre.length ? Math.round(mean(allPre) * 10) / 10 : 0, postMean: allPost.length ? Math.round(mean(allPost) * 10) / 10 : 0, prePassRate: allPre.length ? Math.round(100 * allPre.filter((n) => n >= quiz.passing_score).length / allPre.length) : 0, postPassRate: allPost.length ? Math.round(100 * allPost.filter((n) => n >= quiz.passing_score).length / allPost.length) : 0, hasPre: !!allPre.length, hasPost: !!allPost.length, improved: training.improved, declined: training.declined, unchanged: training.unchanged };
  }, [training, quiz.passing_score]);

  // Chart data
  const comparisonChartData = useMemo(() =>
    unifiedPairs
      .filter(p => p.pre != null || p.post != null)
      .map(p => ({
        name: p.name.length > 20 ? `${p.name.slice(0, 19)}…` : p.name,
        "Pre-test": p.pre != null ? Math.round(p.pre) : null,
        "Post-test": p.post != null ? Math.round(p.post) : null,
        Change: p.diff != null ? Math.round(p.diff) : null,
      })),
  [unifiedPairs]);

  const distributionData = useMemo(() => {
    const bins = ["0–<20%", "20–<40%", "40–<60%", "60–<80%", "80–100%"];
    const ranges = [[0, 20], [20, 40], [40, 60], [60, 80], [80, 100]];
    const pre = [...analysis.preAttempts.map(a => a.percentage), ...koboPre];
    const post = [...analysis.postAttempts.map(a => a.percentage), ...koboPost];
    const inBin = (arr: number[], i: number) =>
      arr.filter(v => v >= ranges[i]![0]! && (i === 4 ? v <= ranges[i]![1]! : v < ranges[i]![1]!)).length;
    return bins.map((label, i) => ({
      range: label,
      "Pre-test": inBin(pre, i),
      "Post-test": inBin(post, i),
    }));
  }, [analysis, koboPre, koboPost]);


  // ───── Per-question difficulty analysis ─────
  // For each question, count how many attempts answered it correctly vs incorrectly.
  // Post-test answers are used when available, otherwise all attempts.
  const questionStats = useMemo(() => training.questionGaps.flatMap((q, index) => {
    const answered = q.postN || q.preN;
    if (!answered) return [];
    const correct = q.postN ? q.postCorrect : q.preCorrect;
    return [{ id: q.key, number: index + 1, text: q.label, correctLabel: "See reviewed quiz answer key", answered, correct, incorrect: answered - correct, correctRate: Math.round(100 * correct / answered), failRate: Math.round(100 * (answered - correct) / answered) }];
  }), [training]);

  const questionSource = "latest scored post-test per participant (baseline only where no post item exists)";
  const mostPassed = useMemo(
    () => [...questionStats].sort((a, b) => b.correctRate - a.correctRate).slice(0, 5),
    [questionStats],
  );
  const mostFailed = useMemo(
    () => [...questionStats].sort((a, b) => a.correctRate - b.correctRate).slice(0, 5),
    [questionStats],
  );

  const improvementPie = useMemo(() => [
    { name: "Improved", value: kpi.improved, color: COLORS.post },
    { name: "Declined", value: kpi.declined, color: COLORS.danger },
    { name: "No Change", value: kpi.unchanged, color: COLORS.accent },
  ].filter(d => d.value > 0), [kpi]);

  const passRateComparison = useMemo(() => {
    const rows: any[] = [];
    if (kpi.hasPre) rows.push({ name: "Pre-test", Passed: kpi.prePassRate, Failed: 100 - kpi.prePassRate });
    if (kpi.hasPost) rows.push({ name: "Post-test", Passed: kpi.postPassRate, Failed: 100 - kpi.postPassRate });
    return rows;
  }, [kpi]);

  const scatterData = useMemo(() =>
    unifiedPairs
      .filter(p => p.pre != null && p.post != null)
      .map(p => ({ pre: Math.round(p.pre as number), post: Math.round(p.post as number), name: p.name })),
  [unifiedPairs]);

  const descriptiveStats = useMemo(() => {
    const preAll = [...analysis.preAttempts.map(a => a.percentage), ...koboPre];
    const postAll = [...analysis.postAttempts.map(a => a.percentage), ...koboPost];
    const fmt = (arr: number[], f: (a: number[]) => number, suffix = "%") =>
      arr.length ? `${Math.round(f(arr) * 10) / 10}${suffix}` : "—";
    return [
      { metric: "Mean", pre: fmt(preAll, mean), post: fmt(postAll, mean) },
      { metric: "Median", pre: fmt(preAll, (a) => median(a)!), post: fmt(postAll, (a) => median(a)!) },
      { metric: "Std Dev", pre: preAll.length > 1 ? `${Math.round(stdDev(preAll) * 10) / 10}` : "—", post: postAll.length > 1 ? `${Math.round(stdDev(postAll) * 10) / 10}` : "—" },
      { metric: "Pass Rate", pre: kpi.hasPre ? `${kpi.prePassRate}%` : "—", post: kpi.hasPost ? `${kpi.postPassRate}%` : "—" },
      { metric: "Sample Size", pre: `${kpi.preCount}`, post: `${kpi.postCount}` },
    ];
  }, [analysis, koboPre, koboPost, kpi]);


  // ───── Monitor drill-down ─────
  const [drillKey, setDrillKey] = useState<string | null>(null);
  const drill = useMemo(() => {
    if (!drillKey) return null;
    const pair = unifiedPairs.find((p) => p.key === drillKey) ?? null;
    const person = training.participants.find((p) => p.key === drillKey);
    const rows = koboRows
      .filter((r) => person?.source === "kobo" && `kobo:${r.participant_key}` === (person.post ?? person.pre)?.participant_key)
      .sort((a, b) => +new Date(a.submitted_at) - +new Date(b.submitted_at));
    const first = (type: "pre" | "post") => rows.find((r) => r.id === (type === "pre" ? person?.pre?.id : person?.post?.id)) ?? null;
    const build = (row: typeof rows[number] | null) => {
      if (!row) return null;
      const items = (row.per_question ?? []).filter((q) => !!q.name);
      return {
        row,
        submittedAt: new Date(row.submitted_at),
        missed: items.filter((q) => !q.isCorrect),
        unanswered: items.filter((q) => !String((q as { answer?: string | undefined }).answer ?? "").trim()),
        answered: items.length,
      };
    };
    return {
      pair,
      name: pair?.name ?? rows[0]?.participant_name ?? "Unknown",
      pre: build(first("pre")),
      post: build(first("post")),
      duplicates: rows.length - (first("pre") ? 1 : 0) - (first("post") ? 1 : 0),
      submissions: rows,
    };
  }, [drillKey, unifiedPairs, koboRows, training]);

  // Pagination for individual results (Kobo + in-app)
  const pagination = useTablePagination(unifiedPairs, 10);
  const pagedPairedData = pagination.paginatedData;


  // Generate interpretation text
  const interpretation = useMemo(() => {
    const lines: string[] = [];
    const t = analysis.testResult;

    if (t) {
      lines.push(`📊 **Test Used:** ${t.method.toUpperCase()} — ${t.n >= 30 ? "Paired score differences are analysed with a t-distribution." : `Selected because sample size n = ${t.n} < 30, using the t-distribution for paired score differences.`}`);
      lines.push(`\n🔬 **Hypotheses:**\n• H₀: There is no significant difference between Pre-test and Post-test scores (μ_diff = 0)\n• H₁: There is a significant difference between Pre-test and Post-test scores (μ_diff ≠ 0)`);
      const statLabel = t.method === "z-test" ? `z = ${t.z}` : `t(${t.df}) = ${t.t}`;
      lines.push(`\n📈 **Results:** ${statLabel}, p = ${t.p < 0.0001 ? "< 0.0001" : t.p} (two-tailed, α = 0.05)`);
      if (t.significant) {
        lines.push(`\n✅ **Decision:** REJECT H₀. The improvement from Pre-test (M = ${t.preMean}%) to Post-test (M = ${t.postMean}%) is statistically significant as an observed change, not necessarily improvement.`);
      } else {
        lines.push(`\n⚠️ **Decision:** FAIL TO REJECT H₀. The difference between Pre-test and Post-test scores is not statistically significant at α = 0.05.`);
      }
      const absD = Math.abs(t.effectSize);
      const effectLabel = absD < 0.2 ? "negligible" : absD < 0.5 ? "small" : absD < 0.8 ? "medium" : "large";
      lines.push(`\n📐 **Effect Size:** Cohen's d = ${t.effectSize} (${effectLabel}). ${absD >= 0.8 ? "This is a large standardized observed difference, not proof of causation." : absD >= 0.5 ? "This suggests a moderate practical significance." : absD >= 0.2 ? "While statistically detectable, the practical impact is small." : "The difference, even if significant, may not be practically meaningful."}`);
      if (t.preCI && t.postCI) {
        lines.push(`\n📏 **95% Confidence Intervals:**\n• Pre-test: [${t.preCI.lower}%, ${t.preCI.upper}%]\n• Post-test: [${t.postCI.lower}%, ${t.postCI.upper}%]`);
      }
    }

    // ───── KoboToolbox ingested submissions ─────
    if (koboRows.length) {
      lines.push(`\n📡 **KoboToolbox ingestion (${koboGroupLabel}):** ${koboRows.length} submissions scored — ${koboSummary.preCount} Pre-test, ${koboSummary.postCount} Post-test, ${koboStats?.n ?? 0} matched participant pairs.`);
      if (koboStats) {
        lines.push(`\n🧮 **Paired t-test on Kobo data:** t = ${koboStats.t.toFixed(3)}, df = ${koboStats.df}, ${fmtP(koboStats.p)}, Cohen's d = ${koboStats.cohensD.toFixed(3)}. Mean score moved ${koboStats.meanPre.toFixed(1)}% → ${koboStats.meanPost.toFixed(1)}% (${koboStats.meanGain > 0 ? "+" : ""}${koboStats.meanGain.toFixed(1)} pp). ${koboStats.significant ? "This change is statistically significant." : "This change is not statistically significant at α = 0.05."}`);
      }
      lines.push(`\n🎯 **Pass rate (≥ ${quiz.passing_score}%):** pre ${koboSummary.prePassRate.toFixed(1)}% → post ${koboSummary.postPassRate.toFixed(1)}%. Improved: ${koboSummary.improved}, declined: ${koboSummary.declined}, unchanged: ${koboSummary.unchanged}, awaiting a pair: ${koboSummary.incomplete}.`);
      const weakest = [...koboItems].sort((a, b) => a.correctRate - b.correctRate).slice(0, 3);
      if (weakest.length) {
        lines.push(`\n🧠 **Retraining priorities:** ${weakest.map(w => `“${w.label}” (${w.correctRate}% correct)`).join("; ")}.`);
      }
      const needTraining = koboBands.find(b => b.key === "needs_training")?.value ?? 0;
      if (needTraining) {
        lines.push(`\n⚠️ **Score bands:** ${needTraining} submission(s) fall below 60% and require additional training.`);
      }
    }

    if (!lines.length) return null;

    const pairedTotal = kpi.paired;
    const pctImproved = pairedTotal > 0 ? Math.round((kpi.improved / pairedTotal) * 100) : 0;
    lines.push(`\n💡 **Practical Conclusion:** ${pctImproved}% of paired participants improved. Matched mean moved ${training.pairedPre?.toFixed(1) ?? "—"}% → ${training.pairedPost?.toFixed(1) ?? "—"}%. Review matched learning evidence and incomplete follow-up before changing training; pre/post association does not establish causation.`);

    return lines.join("\n");
  }, [analysis, koboRows, koboStats, koboSummary, koboItems, koboBands, koboGroupLabel, kpi, quiz.passing_score, training]);


  if (loading) {
    return <div className="flex justify-center py-20"><div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div>;
  }

  const exportCtx = {
    formTitle: koboConfig?.form_title || quiz.title,
    groupLabel: koboGroupLabel,
    passingScore: quiz.passing_score,
    pairs: koboPairs,
    stats: koboStats,
    summary: koboSummary,
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center gap-3">
        <Button variant="outline" size="sm" onClick={onBack} className="gap-1">
          <ArrowLeft className="h-4 w-4" /> Back
        </Button>
        <div>
          <h2 className="text-lg font-bold text-foreground">{quiz.title} — Analytics</h2>
          <p className="text-xs text-muted-foreground">Comprehensive Pre-test vs Post-test statistical analysis</p>
        </div>
      </div>

      {loadError && <p role="alert" className="text-sm text-destructive">{loadError}</p>}
      <TrainingInsightsPanel rows={trainingRows} quizzes={[quiz]} loading={loading || koboLoading} />
      {/* Persistent Kobo ingestion / export header */}
      <Card className="form-card border-0 shadow-xs">
        <CardContent className="py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="flex items-center gap-1.5 text-xs font-semibold">
            <Radio className={`h-3.5 w-3.5 ${koboLive ? "text-emerald-500 animate-pulse" : "text-muted-foreground"}`} />
            {koboConfig ? (koboLive ? "Live — Kobo sync active" : "Kobo connected") : "Kobo not connected"}
          </span>
          {koboConfig?.form_title && (
            <Badge variant="secondary" className="text-[10px]">{koboConfig.form_title}</Badge>
          )}
          <Badge variant="outline" className="text-[10px]">{koboSubmissions.length} submissions</Badge>
          {koboMaxScore > 0 && <Badge variant="outline" className="text-[10px]">Max score: {koboMaxScore} pts</Badge>}
          <Badge variant="outline" className="text-[10px]">Pass mark: {quiz.passing_score}%</Badge>
          {koboLastEvent && (
            <span className="text-[10px] text-muted-foreground">Last event {koboLastEvent.toLocaleTimeString()}</span>
          )}
          {koboGroups.length > 0 && (
            <select
              value={koboGroup}
              onChange={(e) => setKoboGroup(e.target.value)}
              className="h-8 rounded-md border border-input bg-background px-2 text-xs"
              aria-label="MDA intervention filter"
            >
              <option value="all">All MDA interventions</option>
              {koboGroups.map((g) => (
                <option key={g.code} value={g.code}>{g.label}</option>
              ))}
            </select>
          )}
          <div className="ml-auto flex items-center gap-2">
            {koboConfig && (
              <Button variant="outline" size="sm" className="gap-1 h-8" disabled={repairing}
                onClick={forceResync}>
                <Radio className={`h-3.5 w-3.5 ${repairing ? "animate-spin" : ""}`} />
                {repairing ? "Re-scoring…" : "Re-score from Kobo"}
              </Button>
            )}
            <Button variant="outline" size="sm" className="gap-1 h-8" disabled={!koboRows.length}
              onClick={() => exportKoboCSV(exportCtx)}>
              <Download className="h-3.5 w-3.5" /> CSV
            </Button>
            <Button variant="outline" size="sm" className="gap-1 h-8" disabled={!koboRows.length}
              onClick={() => exportKoboPDF(exportCtx)}>
              <FileText className="h-3.5 w-3.5" /> PDF Report
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Pairing consistency — participants missing one of the two assessments */}
      {koboPairing.total > 0 && (
        <Card className={`form-card border-l-4 ${koboPairing.hasGaps ? "border-l-amber-500" : "border-l-emerald-500"}`}>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2">
              {koboPairing.hasGaps
                ? <AlertTriangle className="h-4 w-4 text-amber-500" />
                : <CheckCircle className="h-4 w-4 text-emerald-500" />}
              Pairing consistency check
            </CardTitle>
            <CardDescription className="text-xs">
              {koboPairing.complete} of {koboPairing.total} participants have both a Pre-Test and a Post-Test
              ({koboPairing.completionRate}% complete).
              {koboPairing.hasGaps
                ? ` ${koboPairing.missingPost.length} missing Post-Test, ${koboPairing.missingPre.length} missing Pre-Test — excluded from paired statistics.`
                : " No data gaps detected."}
            </CardDescription>
          </CardHeader>
          {koboPairing.hasGaps && (
            <CardContent className="pt-0">
              <div className="max-h-56 overflow-y-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-xs">Participant</TableHead>
                      <TableHead className="text-xs">MDA group</TableHead>
                      <TableHead className="text-xs">Missing</TableHead>
                      <TableHead className="text-xs text-right">Recorded score</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {koboPairing.gaps.map((g) => (
                      <TableRow key={g.key}>
                        <TableCell className="text-xs font-medium">{g.name}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{g.group ?? "—"}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px] border-amber-500 text-amber-600">
                            {g.missing === "post" ? "Post-Test" : "Pre-Test"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-right">{Math.round(g.have)}%</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          )}
        </Card>
      )}

      {/* KPI Cards — computed across all ingested Kobo records + in-app attempts */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { icon: Users, label: "Participants", value: kpi.participants, color: "text-primary", bg: "bg-primary/10" },
          { icon: BarChart3, label: "Pre-test Mean", value: kpi.hasPre ? `${kpi.preMean}%` : "—", color: "text-blue-600", bg: "bg-blue-100 dark:bg-blue-900/30" },
          { icon: TrendingUp, label: "Post-test Mean", value: kpi.hasPost ? `${kpi.postMean}%` : "—", color: "text-emerald-600", bg: "bg-emerald-100 dark:bg-emerald-900/30" },
          { icon: Target, label: "Paired Tests", value: kpi.paired, color: "text-amber-600", bg: "bg-amber-100 dark:bg-amber-900/30" },
          { icon: Percent, label: "Pre Pass Rate", value: kpi.hasPre ? `${kpi.prePassRate}%` : "—", color: "text-violet-600", bg: "bg-violet-100 dark:bg-violet-900/30" },
          { icon: Award, label: "Post Pass Rate", value: kpi.hasPost ? `${kpi.postPassRate}%` : "—", color: "text-rose-600", bg: "bg-rose-100 dark:bg-rose-900/30" },
        ].map((card, i) => (
          <Card key={i} className="form-card border-0 shadow-xs hover:shadow-md transition-shadow">
            <CardContent className="py-4 text-center">
              <div className={`mx-auto flex h-10 w-10 items-center justify-center rounded-xl ${card.bg} mb-2`}>
                <card.icon className={`h-5 w-5 ${card.color}`} />
              </div>
              <div className="text-2xl font-bold text-foreground">{card.value}</div>
              <p className="text-[11px] text-muted-foreground mt-0.5">{card.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>


      {/* Statistical Test Result */}
      {analysis.testResult && (
        <Card className={`form-card border-l-4 ${analysis.testResult.significant ? "border-l-emerald-500" : "border-l-amber-400"}`}>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2">
              {analysis.testResult.significant ? (
                <CheckCircle className="h-5 w-5 text-emerald-600" />
              ) : (
                <AlertTriangle className="h-5 w-5 text-amber-500" />
              )}
              Statistical Test Result
              <Badge variant="secondary" className="text-[10px] font-mono">{analysis.testResult.method.toUpperCase()}</Badge>
              <Badge variant={analysis.testResult.significant ? "default" : "secondary"} className="text-[10px]">
                {analysis.testResult.significant ? "Significant" : "Not Significant"}
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 text-sm">
              <div className="p-3 rounded-xl bg-muted/40 text-center">
                <p className="text-muted-foreground text-[10px] uppercase tracking-wider font-semibold">Test Statistic</p>
                <p className="font-mono font-bold text-lg mt-1">
                  {analysis.testResult.method === "z-test" ? analysis.testResult.z : analysis.testResult.t}
                </p>
                <p className="text-[10px] text-muted-foreground">{analysis.testResult.method === "z-test" ? "z-score" : `df = ${analysis.testResult.df}`}</p>
              </div>
              <div className="p-3 rounded-xl bg-muted/40 text-center">
                <p className="text-muted-foreground text-[10px] uppercase tracking-wider font-semibold">P-value</p>
                <p className={`font-mono font-bold text-lg mt-1 ${analysis.testResult.p < 0.05 ? "text-emerald-600" : "text-amber-600"}`}>
                  {analysis.testResult.p < 0.0001 ? "< .0001" : analysis.testResult.p}
                </p>
                <p className="text-[10px] text-muted-foreground">α = 0.05</p>
              </div>
              <div className="p-3 rounded-xl bg-muted/40 text-center">
                <p className="text-muted-foreground text-[10px] uppercase tracking-wider font-semibold">Cohen's d</p>
                <p className="font-mono font-bold text-lg mt-1">{analysis.testResult.effectSize}</p>
                <p className="text-[10px] text-muted-foreground">
                  {Math.abs(analysis.testResult.effectSize) < 0.2 ? "Negligible" :
                   Math.abs(analysis.testResult.effectSize) < 0.5 ? "Small" :
                   Math.abs(analysis.testResult.effectSize) < 0.8 ? "Medium" : "Large"}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-muted/40 text-center">
                <p className="text-muted-foreground text-[10px] uppercase tracking-wider font-semibold">Improvement</p>
                <p className={`font-mono font-bold text-lg mt-1 flex items-center justify-center gap-1 ${analysis.testResult.improvement > 0 ? "text-emerald-600" : "text-red-500"}`}>
                  {analysis.testResult.improvement > 0 ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}
                  {analysis.testResult.improvement > 0 ? "+" : ""}{analysis.testResult.improvement} pp
                </p>
                <p className="text-[10px] text-muted-foreground">Mean Δ</p>
              </div>
              <div className="p-3 rounded-xl bg-muted/40 text-center">
                <p className="text-muted-foreground text-[10px] uppercase tracking-wider font-semibold">Sample</p>
                <p className="font-mono font-bold text-lg mt-1">{analysis.testResult.n}</p>
                <p className="text-[10px] text-muted-foreground">Paired</p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {analysis.pairedCount < 2 && (
        <Card className="form-card bg-muted/30 border-dashed">
          <CardContent className="py-6 text-center">
            <Brain className="h-8 w-8 mx-auto text-muted-foreground/40 mb-2" />
            <p className="text-muted-foreground text-sm font-medium">Insufficient Data for Statistical Testing</p>
            <p className="text-xs text-muted-foreground mt-1">
              Need at least 2 paired participants (both Pre & Post-test). Currently: {analysis.preCount} pre-tests, {analysis.postCount} post-tests, {analysis.pairedCount} paired.
            </p>
          </CardContent>
        </Card>
      )}

      <Tabs defaultValue="comparison">
        <TabsList className="flex-wrap h-auto gap-1">
          <TabsTrigger value="comparison" className="gap-1"><BarChart3 className="h-3 w-3" /> Comparison</TabsTrigger>
          <TabsTrigger value="distribution" className="gap-1"><Activity className="h-3 w-3" /> Distribution</TabsTrigger>
          <TabsTrigger value="scatter" className="gap-1"><Target className="h-3 w-3" /> Scatter</TabsTrigger>
          <TabsTrigger value="individual" className="gap-1"><Users className="h-3 w-3" /> Individual</TabsTrigger>
          <TabsTrigger value="questions" className="gap-1"><BookOpen className="h-3 w-3" /> Questions</TabsTrigger>
          <TabsTrigger value="insights" className="gap-1"><Lightbulb className="h-3 w-3" /> Insights</TabsTrigger>
        </TabsList>



        {/* Comparison Tab */}
        <TabsContent value="comparison" className="mt-4 space-y-4">
          {koboStats && (
            <Card className={`form-card border-l-4 ${koboStats.significant ? "border-l-emerald-500" : "border-l-amber-400"}`}>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2">
                  <Sigma className="h-4 w-4 text-primary" />
                  Paired t-test — KoboToolbox ({koboGroupLabel})
                  <Badge variant={koboStats.significant ? "default" : "secondary"} className="text-[10px]">
                    {koboStats.significant ? "Significant" : "Not significant"}
                  </Badge>
                </CardTitle>
                <CardDescription className="text-xs">
                  Paired on Name of Independent Monitor across ingested Pre/Post submissions.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 text-sm">
                  {[
                    { l: "Pairs (n)", v: koboStats.n },
                    { l: "Mean pre", v: `${koboStats.meanPre.toFixed(1)}%` },
                    { l: "Mean post", v: `${koboStats.meanPost.toFixed(1)}%` },
                    { l: "Mean gain", v: `${koboStats.meanGain > 0 ? "+" : ""}${koboStats.meanGain.toFixed(1)} pp` },
                    { l: `t(${koboStats.df})`, v: koboStats.t.toFixed(3) },
                    { l: fmtP(koboStats.p), v: `d = ${koboStats.cohensD.toFixed(2)}` },
                  ].map((s, i) => (
                    <div key={i} className="p-3 rounded-xl bg-muted/40 text-center">
                      <p className="text-muted-foreground text-[10px] uppercase tracking-wider font-semibold">{s.l}</p>
                      <p className="font-mono font-bold text-lg mt-1">{s.v}</p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

            <Card className="form-card">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-primary" />
                  Pre vs Post-test Scores by Participant
                </CardTitle>
              </CardHeader>
              <CardContent>
                {comparisonChartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={comparisonChartData} barGap={2}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.5} />
                      <XAxis dataKey="name" tick={{ fontSize: 10 }} angle={-30} textAnchor="end" height={60} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                      <Tooltip
                        contentStyle={{ borderRadius: "12px", border: "1px solid hsl(var(--border))", boxShadow: "0 4px 12px rgba(0,0,0,0.1)" }}
                        formatter={(value: number, name: string) => [`${value}%`, name]}
                      />
                      <Legend />
                      <Bar dataKey="Pre-test" fill={COLORS.pre} radius={[6, 6, 0, 0]} />
                      <Bar dataKey="Post-test" fill={COLORS.post} radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="py-12 text-center text-muted-foreground text-sm">No paired data yet.</div>
                )}
              </CardContent>
            </Card>

            <Card className="form-card">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2">
                  <Award className="h-4 w-4 text-amber-500" />
                  Improvement Breakdown
                </CardTitle>
              </CardHeader>
              <CardContent>
                {improvementPie.length > 0 ? (
                  <InfoDonut
                    data={improvementPie.map((d) => ({ name: d.name, value: d.value }))}
                    height={300}
                    centerLabel="participants"
                  />
                ) : (
                  <div className="py-12 text-center text-muted-foreground text-sm">No paired data yet.</div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Pass Rate Stacked Bar */}
          <Card className="form-card">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2">
                <Percent className="h-4 w-4 text-violet-500" />
                Pass / Fail Rate Comparison
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={passRateComparison} layout="vertical" barSize={30}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.5} />
                  <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11 }} />
                  <YAxis type="category" dataKey="name" tick={{ fontSize: 12 }} width={80} />
                  <Tooltip formatter={(v: number) => [`${v}%`]} />
                  <Legend />
                  <Bar dataKey="Passed" stackId="a" fill={COLORS.post} radius={[0, 6, 6, 0]} />
                  <Bar dataKey="Failed" stackId="a" fill={COLORS.danger} radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Distribution Tab */}
        <TabsContent value="distribution" className="mt-4 space-y-4">
          {koboRows.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {[
                { title: "All submissions", data: koboBands },
                { title: "Pre-tests", data: koboPreBands },
                { title: "Post-tests", data: koboPostBands },
              ].map((b) => (
                <Card key={b.title} className="form-card">
                  <CardHeader className="pb-1">
                    <CardTitle>{b.title}</CardTitle>
                    <CardDescription className="text-[11px]">
                      Excellent ≥80% · Good ≥70% · Moderate ≥60% · below 60% needs additional training
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <InfoDonut data={b.data.map((d: any) => ({ name: d.name, value: d.value }))} height={280} centerLabel="submissions" />
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          <Card className="form-card">

            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-primary" />
                Score Distribution (Area Chart)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <AreaChart data={distributionData}>
                  <defs>
                    <linearGradient id="preGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={COLORS.pre} stopOpacity={0.3} />
                      <stop offset="95%" stopColor={COLORS.pre} stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="postGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={COLORS.post} stopOpacity={0.3} />
                      <stop offset="95%" stopColor={COLORS.post} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.5} />
                  <XAxis dataKey="range" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip contentStyle={{ borderRadius: "12px", border: "1px solid hsl(var(--border))" }} />
                  <Legend />
                  <Area type="monotone" dataKey="Pre-test" stroke={COLORS.pre} fillOpacity={1} fill="url(#preGrad)" strokeWidth={2} />
                  <Area type="monotone" dataKey="Post-test" stroke={COLORS.post} fillOpacity={1} fill="url(#postGrad)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Descriptive statistics table */}
          <Card className="form-card">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-primary" />
                Descriptive Statistics
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="rounded-xl border border-border overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/50">
                      <TableHead className="font-bold text-xs">Metric</TableHead>
                      <TableHead className="font-bold text-xs text-center" style={{ color: COLORS.pre }}>Pre-test</TableHead>
                      <TableHead className="font-bold text-xs text-center" style={{ color: COLORS.post }}>Post-test</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {descriptiveStats.map((row, i) => (
                      <TableRow key={i} className={i % 2 === 0 ? "bg-muted/20" : ""}>
                        <TableCell className="font-medium text-sm">{row.metric}</TableCell>
                        <TableCell className="text-center font-mono text-sm">{row.pre}</TableCell>
                        <TableCell className="text-center font-mono text-sm">{row.post}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Scatter Tab */}
        <TabsContent value="scatter" className="mt-4">
          <Card className="form-card">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2">
                <Target className="h-4 w-4 text-primary" />
                Pre vs Post-test Score Scatter
              </CardTitle>
              <CardDescription className="text-xs">Points above the diagonal line indicate improvement</CardDescription>
            </CardHeader>
            <CardContent>
              {scatterData.length > 0 ? (
                <ResponsiveContainer width="100%" height={350}>
                  <ScatterChart>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.5} />
                    <XAxis type="number" dataKey="pre" name="Pre-test" domain={[0, 100]} tick={{ fontSize: 11 }} label={{ value: "Pre-test %", position: "bottom", offset: -5, fontSize: 12 }} />
                    <YAxis type="number" dataKey="post" name="Post-test" domain={[0, 100]} tick={{ fontSize: 11 }} label={{ value: "Post-test %", angle: -90, position: "insideLeft", fontSize: 12 }} />
                    <ZAxis range={[80, 200]} />
                    <Tooltip
                      cursor={{ strokeDasharray: "3 3" }}
                      formatter={(value: number, name: string) => [`${value}%`, name]}
                      contentStyle={{ borderRadius: "12px", border: "1px solid hsl(var(--border))" }}
                    />
                    <Scatter data={scatterData} fill={COLORS.purple} strokeWidth={1} stroke="hsl(var(--background))" />
                  </ScatterChart>
                </ResponsiveContainer>
              ) : (
                <div className="py-12 text-center text-muted-foreground text-sm">No paired data yet.</div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Individual Scores Tab */}
        <TabsContent value="individual" className="mt-4">
          <Card className="form-card">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2">
                <Users className="h-4 w-4 text-primary" />
                Individual Results — {koboGroupLabel}
              </CardTitle>
              <CardDescription className="text-xs">
                Name of Independent Monitor, MDA group, Pre %, Post %, Δ and status — live from KoboToolbox and in-app attempts.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="rounded-xl border border-border overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/50">
                      <TableHead className="font-bold text-xs">#</TableHead>
                      <TableHead className="font-bold text-xs">Name of Independent Monitor</TableHead>
                      <TableHead className="font-bold text-xs">MDA group</TableHead>
                      <TableHead className="font-bold text-xs text-center">Pre %</TableHead>
                      <TableHead className="font-bold text-xs text-center">Post %</TableHead>
                      <TableHead className="font-bold text-xs text-center">Δ</TableHead>
                      <TableHead className="font-bold text-xs text-center">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pagedPairedData.map((p, i) => {
                      const complete = p.pre != null && p.post != null;
                      const improved = complete && (p.diff ?? 0) > 0;
                      const declined = complete && (p.diff ?? 0) < 0;
                      const initials = p.name.split(/\s+/).filter(Boolean).slice(0, 2).map(s => s[0]?.toUpperCase()).join("") || "?";
                      return (
                        <TableRow
                          key={p.key}
                          onClick={() => setDrillKey(p.key)}
                          className={`cursor-pointer hover:bg-primary/5 ${i % 2 === 0 ? "bg-muted/20" : ""}`}
                        >
                          <TableCell className="font-mono text-xs text-muted-foreground">{pagination.startIndex + i + 1}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-[10px] font-bold text-primary shrink-0">
                                {initials}
                              </div>
                              <span className="text-sm font-medium truncate">{p.name}</span>
                            </div>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">{p.group}</TableCell>
                          <TableCell className="text-center font-mono text-sm">{p.pre != null ? `${Math.round(p.pre)}%` : "—"}</TableCell>
                          <TableCell className="text-center font-mono text-sm">{p.post != null ? `${Math.round(p.post)}%` : "—"}</TableCell>
                          <TableCell className="text-center">
                            <span className={`font-mono font-bold text-sm ${improved ? "text-emerald-600" : declined ? "text-red-500" : "text-muted-foreground"}`}>
                              {complete ? `${(p.diff ?? 0) > 0 ? "+" : ""}${Math.round(p.diff ?? 0)} pp` : "—"}
                            </span>
                          </TableCell>
                          <TableCell className="text-center">
                            <Badge variant={improved ? "default" : declined ? "destructive" : "secondary"} className="text-[10px] gap-0.5">
                              {improved ? <TrendingUp className="h-3 w-3" /> : declined ? <TrendingDown className="h-3 w-3" /> : null}
                              {!complete ? "Awaiting pair" : improved ? "Improved" : declined ? "Declined" : "Unchanged"}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                    {unifiedPairs.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center text-muted-foreground py-8">No results yet.</TableCell>
                      </TableRow>
                    )}

                  </TableBody>
                </Table>
              </div>
              <TablePagination {...pagination} onPrev={pagination.prevPage} onNext={pagination.nextPage} />
            </CardContent>
          </Card>
        </TabsContent>

        {/* Questions Tab — most passed & most failed */}
        <TabsContent value="questions" className="mt-4 space-y-4">
          {questionStats.length === 0 ? (
            <Card className="form-card bg-muted/30 border-dashed">
              <CardContent className="py-10 text-center">
                <BookOpen className="h-8 w-8 mx-auto text-muted-foreground/40 mb-2" />
                <p className="text-muted-foreground text-sm font-medium">No question-level data yet</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Once participants submit their answers, the most passed and most failed questions will appear here.
                </p>
              </CardContent>
            </Card>
          ) : (
            <>
              <p className="text-[11px] text-muted-foreground -mb-1">
                Based on <span className="font-semibold text-foreground">{questionSource}</span> responses with a per-item denominator shown below; only scored responses are included.
              </p>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Most Passed */}
                <Card className="form-card border-l-4 border-l-emerald-500 overflow-hidden">
                  <CardHeader className="pb-3 bg-gradient-to-r from-emerald-50 to-transparent dark:from-emerald-950/30">
                    <CardTitle className="flex items-center gap-2">
                      <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 dark:bg-emerald-900/40">
                        <CheckCircle className="h-4 w-4 text-emerald-600" />
                      </div>
                      Most Passed Questions
                      <Badge className="ml-auto bg-emerald-600 hover:bg-emerald-600 text-white text-[10px]">Top {mostPassed.length}</Badge>
                    </CardTitle>
                    <CardDescription className="text-xs">Highest correct-answer rates — concepts learners grasped well.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3 pt-4">
                    {mostPassed.map((q, i) => (
                      <div key={q.id} className="space-y-1.5">
                        <div className="flex items-start gap-2">
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 mt-0.5">
                            {i + 1}
                          </span>
                          <p className="text-xs font-medium text-foreground leading-snug flex-1">
                            <span className="text-muted-foreground">Q{q.number}.</span> {q.text}
                          </p>
                          <span className="font-mono text-sm font-bold text-emerald-600 shrink-0">{q.correctRate}%</span>
                        </div>
                        <div className="ml-7">
                          <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                            <div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-emerald-600 transition-all" style={{ width: `${q.correctRate}%` }} />
                          </div>
                          <p className="text-[10px] text-muted-foreground mt-1">
                            {q.correct}/{q.answered} correct · Answer: <span className="font-medium text-foreground">{q.correctLabel}</span>
                          </p>
                        </div>
                      </div>
                    ))}
                  </CardContent>
                </Card>

                {/* Most Failed */}
                <Card className="form-card border-l-4 border-l-rose-500 overflow-hidden">
                  <CardHeader className="pb-3 bg-gradient-to-r from-rose-50 to-transparent dark:from-rose-950/30">
                    <CardTitle className="flex items-center gap-2">
                      <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-100 dark:bg-rose-900/40">
                        <XCircle className="h-4 w-4 text-rose-600" />
                      </div>
                      Most Failed Questions
                      <Badge className="ml-auto bg-rose-600 hover:bg-rose-600 text-white text-[10px]">Top {mostFailed.length}</Badge>
                    </CardTitle>
                    <CardDescription className="text-xs">Lowest correct-answer rates — priority topics for retraining.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3 pt-4">
                    {mostFailed.map((q, i) => (
                      <div key={q.id} className="space-y-1.5">
                        <div className="flex items-start gap-2">
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-rose-100 dark:bg-rose-900/40 text-[10px] font-bold text-rose-700 dark:text-rose-300 mt-0.5">
                            {i + 1}
                          </span>
                          <p className="text-xs font-medium text-foreground leading-snug flex-1">
                            <span className="text-muted-foreground">Q{q.number}.</span> {q.text}
                          </p>
                          <span className="font-mono text-sm font-bold text-rose-600 shrink-0">{q.failRate}%</span>
                        </div>
                        <div className="ml-7">
                          <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                            <div className="h-full rounded-full bg-gradient-to-r from-rose-400 to-rose-600 transition-all" style={{ width: `${q.failRate}%` }} />
                          </div>
                          <p className="text-[10px] text-muted-foreground mt-1">
                            {q.incorrect}/{q.answered} missed · Correct: <span className="font-medium text-foreground">{q.correctLabel}</span>
                          </p>
                        </div>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              </div>

              {/* Full ranking chart */}
              <Card className="form-card">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-primary" />
                    Correct-Answer Rate by Question
                  </CardTitle>
                  <CardDescription className="text-xs">Every question ranked by how many participants answered correctly.</CardDescription>
                </CardHeader>
                <CardContent>
                  <InfoBarH
                    data={[...questionStats]
                      .sort((a, b) => b.correctRate - a.correctRate)
                      .map((q) => ({ name: `Q${q.number}`, value: q.correctRate }))}
                    axisLabel="Correct answers (%)"
                    colorByName
                  />
                </CardContent>
              </Card>
            </>
          )}
        </TabsContent>



        {/* Insights Tab */}
        <TabsContent value="insights" className="mt-4 space-y-4">
          {interpretation ? (
            <Card className="form-card">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2">
                  <Brain className="h-4 w-4 text-primary" />
                  Inferential Analysis & Interpretation
                </CardTitle>
                <CardDescription className="text-xs">Automated statistical interpretation of Pre/Post-test results</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="prose prose-sm dark:prose-invert max-w-none">
                  {interpretation.split("\n").map((line, i) => {
                    if (!line.trim()) return <br key={i} />;
                    // Bold markdown-style
                    const formatted = sanitizeHtml(
                      line.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>'),
                    );
                    return (
                      <p

                        key={i}
                        className="text-sm leading-relaxed my-1"
                        dangerouslySetInnerHTML={{ __html: formatted }}
                      />
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card className="form-card bg-muted/30 border-dashed">
              <CardContent className="py-8 text-center">
                <Lightbulb className="h-8 w-8 mx-auto text-muted-foreground/40 mb-2" />
                <p className="text-muted-foreground text-sm">Statistical insights will appear when at least 2 participants complete both Pre and Post-tests.</p>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>

      {/* ───── Monitor drill-down drawer ───── */}
      <Sheet open={!!drillKey} onOpenChange={(o) => !o && setDrillKey(null)}>
        <SheetContent side="right" className="w-full sm:max-w-lg overflow-y-auto">
          {drill && (
            <>
              <SheetHeader className="text-left">
                <SheetTitle className="text-base">{drill.name}</SheetTitle>
                <SheetDescription className="text-xs">
                  {drill.pair?.group ? `${drill.pair.group} · ` : ""}
                  {drill.submissions.length} KoboToolbox submission(s) on record
                  {drill.duplicates > 0 ? ` (${drill.duplicates} later duplicate(s) ignored)` : ""}
                </SheetDescription>
              </SheetHeader>

              <div className="mt-4 space-y-4">
                {(["pre", "post"] as const).map((type) => {
                  const d = type === "pre" ? drill.pre : drill.post;
                  const title = type === "pre" ? "Pre-Test" : "Post-Test";
                  return (
                    <Card key={type} className="form-card">
                      <CardHeader className="pb-2">
                        <CardTitle className="flex items-center justify-between">
                          <span>{title}</span>
                          {d ? (
                            <Badge variant="secondary" className="font-mono text-[10px]">
                              {Math.round(Number(d.row.percentage))}% · {d.row.score}/{d.row.max_score}
                            </Badge>
                          ) : (
                            <Badge variant="destructive" className="text-[10px]">Missing</Badge>
                          )}
                        </CardTitle>
                        <CardDescription className="text-[11px]">
                          {d ? `Submitted ${d.submittedAt.toLocaleString()}` : "No submission received from KoboToolbox yet."}
                        </CardDescription>
                      </CardHeader>
                      {d && (
                        <CardContent className="space-y-2 pt-0">
                          <div className="text-[11px] text-muted-foreground">
                            {d.missed.length} incorrect · {d.unanswered.length} unanswered · {d.answered} items
                          </div>
                          {d.missed.length > 0 && (
                            <ul className="space-y-1">
                              {d.missed.slice(0, 20).map((q) => (
                                <li key={q.name} className="flex items-start gap-2 rounded-md bg-destructive/5 px-2 py-1.5">
                                  <XCircle className="h-3.5 w-3.5 text-destructive shrink-0 mt-0.5" />
                                  <div className="min-w-0">
                                    <p className="text-xs font-medium leading-snug">{q.label || q.name}</p>
                                    <p className="text-[10px] text-muted-foreground">
                                      Answered: {String((q as { answer?: string | undefined }).answer ?? "") || "—"} · Correct: {String((q as { correct?: string | undefined }).correct ?? "") || "—"}
                                    </p>
                                  </div>
                                </li>
                              ))}
                            </ul>
                          )}
                          {d.missed.length === 0 && (
                            <p className="flex items-center gap-1.5 text-xs text-emerald-600">
                              <CheckCircle className="h-3.5 w-3.5" /> All items correct.
                            </p>
                          )}
                        </CardContent>
                      )}
                    </Card>
                  );
                })}

                <Card className="form-card">
                  <CardHeader className="pb-2">
                    <CardTitle>Submission timeline</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-1.5 pt-0">
                    {drill.submissions.map((s) => (
                      <div key={s.id} className="flex items-center justify-between rounded-md bg-muted/40 px-2 py-1.5">
                        <span className="text-[11px] font-medium capitalize">{s.assessment_type}-Test</span>
                        <span className="text-[11px] font-mono text-muted-foreground">
                          {new Date(s.submitted_at).toLocaleString()} · {Math.round(Number(s.percentage))}%
                        </span>
                      </div>
                    ))}
                    {drill.submissions.length === 0 && (
                      <p className="text-xs text-muted-foreground">No KoboToolbox submissions for this participant.</p>
                    )}
                  </CardContent>
                </Card>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
};

export default QuizAnalytics;