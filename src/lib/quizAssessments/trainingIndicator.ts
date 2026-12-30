// How a training activity's logframe indicator is reported from the results of the quizzes linked to it.
// Pure rules shared by the web dashboard, the Programme Report and the phone's end-of-test summary, so one
// activity never shows two different values.

export const TRAINING_MEASURES = ["trained", "improved", "improved_pct", "passed_pct", "gain", "narrative"] as const;
export type TrainingMeasure = (typeof TRAINING_MEASURES)[number];

export const MEASURE_LABELS: Record<TrainingMeasure, string> = {
  trained: "People trained and assessed",
  improved: "People whose knowledge improved",
  improved_pct: "Share of people whose knowledge improved",
  passed_pct: "Share reaching the pass mark after training",
  gain: "Average knowledge gain (percentage points)",
  narrative: "Narrative result (no number)",
};

/** The parts of a logframe activity this module reads; the stored activity may carry more. */
export interface TrainingActivity {
  code: string;
  title: string;
  indicator: string;
  targets?: (string | null)[] | undefined;
  totalTarget?: string | null | undefined;
  isPercent?: boolean | undefined;
}

export interface TrainingFigures {
  /** People with any result for the activity, each counted once. */
  participants: number;
  preCount: number;
  postCount: number;
  /** People with both a Pre-test and a Post-test. */
  paired: number;
  improved: number;
  /** People whose Post-test reached the pass mark. */
  passed: number;
  meanPre: number | null;
  meanPost: number | null;
  meanGain: number | null;
  quizCount: number;
  lastAt: string | null;
}

export const NO_FIGURES: TrainingFigures = {
  participants: 0, preCount: 0, postCount: 0, paired: 0, improved: 0, passed: 0,
  meanPre: null, meanPost: null, meanGain: null, quizCount: 0, lastAt: null,
};

const num = (value: unknown): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};
const maybe = (value: unknown): number | null => (value === null || value === undefined || value === "" || !Number.isFinite(Number(value)) ? null : Number(value));

/** A row of `programme_training_metrics` as figures. */
export function figuresFromRow(row: Record<string, unknown> | null | undefined): TrainingFigures {
  if (!row) return NO_FIGURES;
  return {
    participants: num(row["participants"]),
    preCount: num(row["pre_count"]),
    postCount: num(row["post_count"]),
    paired: num(row["paired"]),
    improved: num(row["improved"]),
    passed: num(row["passed"]),
    meanPre: maybe(row["mean_pre"]),
    meanPost: maybe(row["mean_post"]),
    meanGain: maybe(row["mean_gain"]),
    quizCount: num(row["quiz_count"]),
    lastAt: typeof row["last_at"] === "string" ? row["last_at"] : null,
  };
}

export const isMeasure = (value: unknown): value is TrainingMeasure => typeof value === "string" && (TRAINING_MEASURES as readonly string[]).includes(value);

const numeric = (raw: string | null | undefined): number | null => {
  if (raw === null || raw === undefined) return null;
  const cleaned = String(raw).replace(/[,٪%\s]/g, "");
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
};

const PERCENT_WORDS = /%|\bpercent|\bproportion|\bshare of|\brate\b/i;
const COUNT_WORDS = /^\s*(number|no\.?|#|total|count)\b/i;
const KNOWLEDGE_WORDS = /knowledge|improv|increase|gain|change in/i;
const PASS_WORDS = /pass|competen|certif|proficien|score[sd]? (at least|above|of)|scoring/i;
const PEOPLE_SHARE = /(%|percent(age)?|proportion|share) of (the )?(people|persons|participants|trainees|staff|workers|teachers|nurses|health|cdds?|volunteers|learners)/i;

/**
 * The target an activity is working towards over the whole project, as the number to compare with: the total
 * target when it is a number, otherwise the yearly targets added up. Percentages written as fractions (0.9) are
 * read as 90. Null when the logframe sets no number, which is what makes an indicator qualitative.
 */
export function cumulativeTarget(activity: TrainingActivity, percent: boolean): number | null {
  const yearly = (activity.targets ?? []).map(numeric).filter((value): value is number => value !== null);
  const total = numeric(activity.totalTarget);
  let target: number | null = total;
  if (target === null && yearly.length) target = percent ? Math.max(...yearly) : yearly.reduce((sum, value) => sum + value, 0);
  if (target === null || target <= 0) return null;
  return percent && target <= 1 ? target * 100 : target;
}

/** How the indicator is counted when the administrator has not chosen: read from its own wording and targets. */
export function detectMeasure(activity: TrainingActivity): TrainingMeasure {
  const text = `${activity.indicator ?? ""}`.trim();
  const percent = activity.isPercent === true || PERCENT_WORDS.test(text);
  const hasTarget = cumulativeTarget(activity, percent) !== null;
  // No number to reach and no counting words: the logframe expects a described result.
  if (!hasTarget && !percent && !COUNT_WORDS.test(text)) return "narrative";
  if (percent) {
    if (PASS_WORDS.test(text)) return "passed_pct";
    if (PEOPLE_SHARE.test(text) && KNOWLEDGE_WORDS.test(text)) return "improved_pct";
    if (PEOPLE_SHARE.test(text)) return "passed_pct";
    return "gain";
  }
  return KNOWLEDGE_WORDS.test(text) ? "improved" : "trained";
}

export type TrainingKind = "count" | "percent" | "points" | "narrative";

const KIND: Record<TrainingMeasure, TrainingKind> = {
  trained: "count", improved: "count", improved_pct: "percent", passed_pct: "percent", gain: "points", narrative: "narrative",
};

const round1 = (value: number): number => Math.round(value * 10) / 10;
const share = (part: number, whole: number): number | null => (whole > 0 ? round1((part / whole) * 100) : null);

/** The indicator's current value under one way of counting; null while there is nothing to count from yet. */
export function measureValue(measure: TrainingMeasure, f: TrainingFigures): number | null {
  switch (measure) {
    case "trained": return f.participants;
    case "improved": return f.improved;
    case "improved_pct": return share(f.improved, f.paired);
    case "passed_pct": return share(f.passed, f.postCount);
    case "gain": return f.meanGain === null ? null : round1(f.meanGain);
    case "narrative": return null;
  }
}

const people = (count: number, one = "person", many = "people"): string => `${count.toLocaleString("en")} ${count === 1 ? one : many}`;
const pct = (value: number): string => `${Math.round(value)}%`;
const signed = (value: number): string => `${value > 0 ? "+" : ""}${Number.isInteger(value) ? value : value.toFixed(1)}`;

/** The result so far in sentences: the whole output for a qualitative indicator, the supporting text for the rest. */
export function trainingNarrative(f: TrainingFigures): string {
  if (!f.participants) return "No one has completed an assessment for this training yet. Results appear here as soon as the first test is sent.";
  const parts: string[] = [];
  parts.push(
    f.postCount
      ? `${people(f.participants)} ${f.participants === 1 ? "has" : "have"} taken part so far: ${f.preCount.toLocaleString("en")} sat the Pre-test and ${f.postCount.toLocaleString("en")} the Post-test.`
      : `${people(f.participants)} ${f.participants === 1 ? "has" : "have"} sat the Pre-test so far${f.meanPre !== null ? `, with an average score of ${pct(f.meanPre)}` : ""}. The Post-test will show what the training changed.`,
  );
  if (f.paired && f.meanGain !== null) {
    const direction = f.meanGain > 0 ? "rose" : f.meanGain < 0 ? "fell" : "stayed level";
    const move = f.meanPre !== null && f.meanPost !== null && f.meanGain !== 0 ? ` from ${pct(f.meanPre)} to ${pct(f.meanPost)}` : "";
    parts.push(`Of the ${people(f.paired)} who took both tests, ${f.improved.toLocaleString("en")} improved, and the average score ${direction}${move}${f.meanGain !== 0 ? ` (${signed(round1(f.meanGain))} points)` : ""}.`);
  } else if (f.postCount && f.meanPost !== null) {
    parts.push(`The average Post-test score is ${pct(f.meanPost)}.`);
  }
  if (f.postCount) parts.push(`${f.passed.toLocaleString("en")} of ${f.postCount.toLocaleString("en")} reached the pass mark after the training.`);
  return parts.join(" ");
}

export interface TrainingStatus {
  measure: TrainingMeasure;
  kind: TrainingKind;
  /** What the value counts, in words. */
  label: string;
  value: number | null;
  /** The value as shown: "42", "86%", "+24 pts", or "" for a qualitative indicator. */
  valueText: string;
  target: number | null;
  targetText: string | null;
  /** 0..1 towards the target; null when there is no target or no value. */
  progress: number | null;
  reached: boolean;
  narrative: string;
}

const VALUE_LABEL: Record<TrainingMeasure, string> = {
  trained: "people trained and assessed",
  improved: "people whose knowledge improved",
  improved_pct: "of people who took both tests improved",
  passed_pct: "reached the pass mark after training",
  gain: "average knowledge gain",
  narrative: "Result so far",
};

/** Everything a screen needs to show an activity's indicator: its value, its target and the story behind it. */
export function trainingStatus(activity: TrainingActivity, f: TrainingFigures, chosen?: string | null): TrainingStatus {
  const measure = isMeasure(chosen) ? chosen : detectMeasure(activity);
  const kind = KIND[measure];
  const value = measureValue(measure, f);
  const target = kind === "narrative" ? null : cumulativeTarget(activity, kind !== "count");
  const valueText =
    kind === "narrative" ? "" : value === null ? "—" : kind === "count" ? value.toLocaleString("en") : kind === "percent" ? `${Number.isInteger(value) ? value : value.toFixed(1)}%` : `${signed(value)} pts`;
  const targetText = target === null ? null : kind === "count" ? target.toLocaleString("en") : kind === "percent" ? `${round1(target)}%` : `${signed(round1(target))} pts`;
  const progress = target === null || value === null ? null : Math.max(0, Math.min(1, value / target));
  return {
    measure, kind, label: VALUE_LABEL[measure], value, valueText, target, targetText, progress,
    reached: target !== null && value !== null && value >= target,
    narrative: trainingNarrative(f),
  };
}

/** The value a Programme Report entry takes for the period; null leaves a qualitative indicator to its narrative. */
export const reportValue = (activity: TrainingActivity, f: TrainingFigures, chosen?: string | null): number | null =>
  measureValue(isMeasure(chosen) ? chosen : detectMeasure(activity), f);

/** What the person who just sent a test is told about their own part in the indicator. */
export function ownContribution(test: "pre_test" | "post_test", percentage: number, pre: number | null): string {
  const score = pct(percentage);
  if (test === "pre_test") return `Your Pre-test score of ${score} is recorded as your starting point. Take the Post-test after the training to show what you gained.`;
  if (pre === null) return `Your Post-test score of ${score} is now counted in this result.`;
  const change = round1(percentage - pre);
  return change > 0
    ? `Your Post-test score of ${score} is now counted in this result: up ${change} points from your Pre-test.`
    : `Your Post-test score of ${score} is now counted in this result, beside your Pre-test score of ${pct(pre)}.`;
}

export interface TrainingIndicator {
  code: string;
  activity: TrainingActivity;
  /** False when the linked activity is no longer in the logframe. */
  inLogframe: boolean;
  result: string | null;
  objective: string | null;
  figures: TrainingFigures;
  chosen: TrainingMeasure | null;
  quizzes: { id: string; title: string; open: string | null; published: boolean }[];
  status: TrainingStatus;
}

const text = (value: unknown): string => (typeof value === "string" ? value : "");
const record = (value: unknown): Record<string, unknown> => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {});

export function toTrainingIndicators(raw: unknown): TrainingIndicator[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => {
    const row = record(item);
    const stored = record(row["activity"]);
    const metrics = record(row["metrics"]);
    const code = text(row["code"]);
    const activity: TrainingActivity = {
      code,
      title: text(stored["title"]) || `Activity ${code}`,
      indicator: text(stored["indicator"]),
      targets: Array.isArray(stored["targets"]) ? stored["targets"].map((t) => (t === null || t === undefined ? null : String(t))) : [],
      totalTarget: stored["totalTarget"] === undefined || stored["totalTarget"] === null ? undefined : String(stored["totalTarget"]),
      isPercent: stored["isPercent"] === true,
    };
    const figures = figuresFromRow(metrics);
    const chosen = isMeasure(metrics["measure"]) ? metrics["measure"] : null;
    return {
      code,
      activity,
      inLogframe: Object.keys(stored).length > 0,
      result: text(row["result"]) || null,
      objective: text(row["objective"]) || null,
      figures,
      chosen,
      quizzes: (Array.isArray(row["quizzes"]) ? row["quizzes"] : []).map((q) => {
        const quiz = record(q);
        return { id: text(quiz["id"]), title: text(quiz["title"]), open: text(quiz["open"]) || null, published: quiz["published"] === true };
      }),
      status: trainingStatus(activity, figures, chosen),
    };
  });
}
