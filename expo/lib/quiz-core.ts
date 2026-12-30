// Rules for taking a quiz on the phone: what is asked, how far along the person is, and how long is left.
// Scoring is never done here: the server holds the answers.

export type QuizTest = "pre_test" | "post_test";

export interface QuizQuestionLike {
  id: string;
  section: string | null;
}

/** An attempt in progress, kept on the phone so closing the app never loses an answer. */
export interface QuizProgress {
  /** Made when the quiz is started; sending it again never counts twice. */
  attemptId: string;
  startedAt: string;
  test: QuizTest;
  answers: Record<string, string>;
  /** The question on screen. */
  at: number;
  participant: string | null;
  section: string | null;
}

export const progressKey = (quizId: string, test: QuizTest): string => `quiz:progress:${quizId}:${test}`;

/** Only the currently open test can resume; earlier tests keep their own saved copy. */
export function matchingProgress(saved: QuizProgress | null, test: QuizTest, section?: string): QuizProgress | null {
  if (!saved || saved.test !== test) return null;
  if (section !== undefined && (saved.section ?? "") !== section) return null;
  return saved;
}

/** A test as the server names it; a name this version does not know is read as the pre-test. */
export const asTest = (value: string | null | undefined): QuizTest => (value === "post_test" ? "post_test" : "pre_test");

export const testName = (test: string): string => (asTest(test) === "pre_test" ? "Pre-test" : "Post-test");

/** The questions one person is asked: those of their part of the quiz, and those asked of everyone. */
export function questionsFor<Q extends QuizQuestionLike>(questions: Q[], section: string | null): Q[] {
  return questions.filter((question) => !question.section || question.section === section);
}

const answered = (value: string | undefined): boolean => (value ?? "").trim() !== "";

export function answeredCount(questions: QuizQuestionLike[], answers: Record<string, string>): number {
  return questions.filter((question) => answered(answers[question.id])).length;
}

/** The first question still waiting for an answer, or -1 when every one is answered. */
export function firstUnanswered(questions: QuizQuestionLike[], answers: Record<string, string>): number {
  return questions.findIndex((question) => !answered(answers[question.id]));
}

/** Only the answers to the questions asked, so a changed section never sends answers from another. */
export function answersToSend(questions: QuizQuestionLike[], answers: Record<string, string>): Record<string, string> {
  const kept: Record<string, string> = {};
  for (const question of questions) {
    const value = (answers[question.id] ?? "").trim();
    if (value) kept[question.id] = value;
  }
  return kept;
}

/** Adds or removes one choice of a question that takes several; kept as Kobo keeps them, separated by spaces. */
export function toggleChoice(current: string | undefined, value: string): string {
  const chosen = (current ?? "").split(/\s+/).filter(Boolean);
  return (chosen.includes(value) ? chosen.filter((item) => item !== value) : [...chosen, value]).join(" ");
}

/** Whole seconds left on a timed quiz, never below zero; null when the quiz has no time limit. */
export function secondsLeft(startedAt: string, limitMinutes: number | null, now: number): number | null {
  if (!limitMinutes || limitMinutes <= 0) return null;
  const started = new Date(startedAt).getTime();
  if (!Number.isFinite(started)) return null;
  return Math.max(0, Math.ceil((started + limitMinutes * 60_000 - now) / 1000));
}

/** 754 seconds as "12:34". */
export function clock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/** Percentage points gained from the pre-test to the post-test; null unless both were taken and the score rose. */
export function gain(pre: { percentage: number } | null, post: { percentage: number } | null): number | null {
  if (!pre || !post) return null;
  const points = Math.round(post.percentage) - Math.round(pre.percentage);
  return points > 0 ? points : null;
}

/** The score on its way up: where the count stands a share of the way through, slowing as it arrives. */
export function countUp(target: number, share: number): number {
  const t = Math.min(1, Math.max(0, share));
  return Math.round(target * (1 - Math.pow(1 - t, 3)));
}

export type QuizStateName = "open" | "done" | "closed" | "unavailable";

/** The word beside a quiz in the list, and how it is tinted. */
export function standing(quiz: { state: string; test: string; kind: string; pre: { percentage: number } | null; post: { percentage: number } | null }): { label: string; tone: string } {
  if (quiz.state === "open") return { label: `${testName(quiz.test)} open`, tone: "active" };
  if (quiz.state === "done") {
    const attempt = asTest(quiz.test) === "pre_test" ? quiz.pre : quiz.post;
    return { label: attempt ? `${testName(quiz.test)} done: ${Math.round(attempt.percentage)}%` : `${testName(quiz.test)} done`, tone: "done" };
  }
  if (quiz.state === "unavailable") return { label: quiz.kind === "kobo" ? "In KoboToolbox only" : "Not ready", tone: "none" };
  return { label: "Closed", tone: "none" };
}

/** Colours of the result: green for a pass, amber for not yet, each for light and dark. */
export const RESULT_TONES = {
  passed: {
    light: { ground: "#e7f6ee", tile: "#cdeedb", ink: "#0f5132", accent: "#1a8f55", confetti: ["#1a8f55", "#f2b632", "#0b6bbf", "#e8652f"] },
    dark: { ground: "#0f2a1f", tile: "#1a4331", ink: "#d3f1e1", accent: "#4fd08f", confetti: ["#4fd08f", "#f2c14e", "#5cb8f2", "#f2906a"] },
  },
  notYet: {
    light: { ground: "#fdf1dc", tile: "#f8e0b0", ink: "#6b4708", accent: "#c98a0f", confetti: ["#c98a0f"] },
    dark: { ground: "#33270a", tile: "#4d3b10", ink: "#fbecc4", accent: "#f2c14e", confetti: ["#f2c14e"] },
  },
} as const;

/** The indicator's value while it counts up to where it stands: whole numbers climb, anything else waits for the end. */
export function trainingValue(
  training: { kind: string; value: number | null; valueText: string },
  share: number,
  climb: (target: number, share: number) => number,
): string {
  const { kind, value, valueText } = training;
  if (kind === "narrative") return "";
  // Only plain counts and whole percentages climb; a kind this version does not know shows the server's own text.
  if (value === null || share >= 1 || (kind !== "count" && kind !== "percent") || !Number.isInteger(value) || value < 0) return valueText;
  const now = climb(value, share);
  return kind === "percent" ? `${now}%` : now.toLocaleString("en");
}

/** The line under a training's indicator: how many people it rests on and when it last changed. */
export function trainingFooter(people: number, when: string | null): string {
  const base = people === 1 ? "Based on 1 person so far" : `Based on ${people.toLocaleString("en")} people so far`;
  return when ? `${base} · Last result ${when}` : base;
}
