// Quizzes on the phone: what is listed, which questions are sent (never their answers), and how an attempt on a
// KoboToolbox-linked quiz becomes the same scored result the Kobo webhook stores.
import { z } from "zod/v4";
import { ownContribution, type TrainingIndicator } from "@/lib/quizAssessments/trainingIndicator";

import { interpolateTokens } from "@/lib/quizTokens";
import {
  isIdentityQuestion,
  normalizeKey,
  questionGroupKey,
  type QuizKoboIdentityFields,
  type QuizKoboQuestion,
} from "@/lib/quizKobo/scoring";

export const QuizTest = z.enum(["pre_test", "post_test"]);
export type QuizTest = z.infer<typeof QuizTest>;

export const QuizAttempt = z.object({
  score: z.number(),
  total: z.number(),
  percentage: z.number(),
  completedAt: z.string().nullable(),
});
export type QuizAttempt = z.infer<typeof QuizAttempt>;

/** open: can be taken now; done: the open test is already taken; closed: no test is open; unavailable: cannot be taken in the app. */
export const QuizState = z.enum(["open", "done", "closed", "unavailable"]);
export type QuizState = z.infer<typeof QuizState>;

export const QuizSummary = z.object({
  id: z.uuid(),
  title: z.string(),
  description: z.string().nullable(),
  projectId: z.uuid().nullable(),
  projectName: z.string(),
  /** app: written in Amehnities; kobo: its questions come from a KoboToolbox form. */
  kind: z.enum(["app", "kobo"]),
  questionCount: z.number(),
  timeLimitMinutes: z.number().nullable(),
  passingScore: z.number(),
  /** The test this account would take now. */
  test: QuizTest,
  state: QuizState,
  /** Why it cannot be taken, in the person's words. */
  note: z.string().nullable(),
  pre: QuizAttempt.nullable(),
  post: QuizAttempt.nullable(),
});
export type QuizSummary = z.infer<typeof QuizSummary>;

export const QuizQuestion = z.object({
  id: z.string(),
  text: z.string(),
  /** The part of a Kobo quiz the question belongs to; null when it is asked of everyone. */
  section: z.string().nullable(),
  kind: z.enum(["one", "many", "number"]),
  options: z.array(z.object({ value: z.string(), label: z.string() })),
});
export type QuizQuestion = z.infer<typeof QuizQuestion>;

/**
 * The training a quiz belongs to in the project's logframe and where its indicator stands now, shown to the person
 * at the end of their test. Totals only: never another person's score.
 */
export const QuizTraining = z.object({
  code: z.string(),
  /** The training activity, as the logframe names it. */
  title: z.string(),
  indicator: z.string(),
  /** The logframe result the activity sits under. */
  result: z.string().nullable(),
  /** "narrative" is a qualitative indicator: it has a story and no number. */
  kind: z.enum(["count", "percent", "points", "narrative"]),
  value: z.number().nullable(),
  valueText: z.string(),
  /** What the value counts, in words. */
  label: z.string(),
  targetText: z.string().nullable(),
  /** 0..1 towards the target; null without a target or a value. */
  progress: z.number().nullable(),
  reached: z.boolean(),
  /** The result so far, in sentences. */
  story: z.string(),
  /** The person's own part in it: their score and what it did. */
  yours: z.string(),
  people: z.number(),
  updatedAt: z.string().nullable(),
});
export type QuizTraining = z.infer<typeof QuizTraining>;

/** One linked activity, as the database returns it, in the words the phone shows. */
export function toQuizTraining(indicator: TrainingIndicator, test: QuizTest, percentage: number, pre: number | null): QuizTraining {
  const { status, activity, figures } = indicator;
  return {
    code: indicator.code,
    title: activity.title,
    indicator: activity.indicator,
    result: indicator.result,
    kind: status.kind,
    value: status.value,
    valueText: status.valueText,
    label: status.label,
    targetText: status.targetText,
    progress: status.progress,
    reached: status.reached,
    story: status.narrative,
    yours: ownContribution(test, percentage, test === "post_test" ? pre : null),
    people: figures.participants,
    updatedAt: figures.lastAt,
  };
}

export const QuizResult = z.object({
  attemptId: z.string(),
  test: QuizTest,
  score: z.number(),
  total: z.number(),
  percentage: z.number(),
  passed: z.boolean(),
  passingScore: z.number(),
  /** The pass or fail message the administrator wrote for this test, with the person's name and score filled in. */
  message: z.string(),
  completedAt: z.string().nullable(),
  /** True when this test had already been taken and the result held is shown instead of a new one. */
  already: z.boolean(),
  pre: QuizAttempt.nullable(),
  post: QuizAttempt.nullable(),
  /** For a Kobo quiz: whether the attempt has reached the Kobo form too. */
  kobo: z.enum(["sent", "waiting"]).nullable(),
  /** Why the copy for KoboToolbox is still waiting, in plain words; null when it is sent or the reason is not known. */
  koboNote: z.string().nullable().default(null),
  /** The logframe training this quiz is linked to and its indicator now; null for a quiz with no link. */
  training: QuizTraining.nullable().default(null),
});
export type QuizResult = z.infer<typeof QuizResult>;

export const QuizDetail = QuizSummary.extend({
  questions: z.array(QuizQuestion),
  sections: z.array(z.object({ code: z.string(), label: z.string(), count: z.number() })),
  /** A Kobo quiz's list of participant names to pick from; empty when the account's own name is used. */
  participants: z.array(z.string()),
  /** The name on the list that matches the account, when there is one. */
  participant: z.string().nullable(),
  /** The names on the list that have already taken the test open now: each person takes it once. */
  taken: z.array(z.string()).default([]),
  /** Delivery of the account's first attempt for each test, independently of which test is open. */
  delivery: z.object({
    pre_test: z.object({ kobo: z.enum(["sent", "waiting"]), note: z.string().nullable() }).nullable(),
    post_test: z.object({ kobo: z.enum(["sent", "waiting"]), note: z.string().nullable() }).nullable(),
  }).default({ pre_test: null, post_test: null }),
  result: QuizResult.nullable(),
});
export type QuizDetail = z.infer<typeof QuizDetail>;

export const QuizSubmission = z.object({
  /** Made on the phone when the quiz is started, so sending again never counts twice. */
  attemptId: z.uuid(),
  quizId: z.uuid(),
  test: QuizTest,
  answers: z.record(z.string().max(120), z.string().max(2000)),
  startedAt: z.iso.datetime(),
  participant: z.string().trim().max(200).nullable().optional(),
  section: z.string().trim().max(120).nullable().optional(),
  /** A phone that joined a project by code names itself with its device token; signed-in accounts send none. */
  device: z.string().min(32).max(200).optional(),
});
export type QuizSubmission = z.infer<typeof QuizSubmission>;

export interface QuizMessages {
  passing_score: number;
  pass_message?: string | null;
  fail_message?: string | null;
  pre_pass_message?: string | null;
  pre_fail_message?: string | null;
  post_pass_message?: string | null;
  post_fail_message?: string | null;
}

export const testLabel = (test: QuizTest): string => (test === "pre_test" ? "Pre-test" : "Post-test");

/** The message shown with a score: the one written for this test, else the general one, else the web's own default. */
export function resultMessage(quiz: QuizMessages, test: QuizTest, attempt: Pick<QuizAttempt, "score" | "total" | "percentage">, name: string): string {
  const passed = attempt.percentage >= quiz.passing_score;
  const own = test === "pre_test" ? (passed ? quiz.pre_pass_message : quiz.pre_fail_message) : passed ? quiz.post_pass_message : quiz.post_fail_message;
  const general = passed ? quiz.pass_message : quiz.fail_message;
  const who = name.trim();
  const fallback = passed ? `Congratulations${who ? `, ${who}` : ""}, you passed!` : `You need ${quiz.passing_score}% to pass. Keep going${who ? `, ${who}` : ""}!`;
  return interpolateTokens(own?.trim() || general?.trim() || fallback, {
    name: who || "there",
    score: attempt.score,
    percentage: Math.round(attempt.percentage),
    total: attempt.total,
    passing: quiz.passing_score,
    test: testLabel(test),
  });
}

/** What a person is told when their name has already taken a test. */
export const takenMessage = (name: string, test: QuizTest): string =>
  `${name.trim() || "This person"} has already taken the ${testLabel(test)} of this quiz. Each person takes it once.`;

/**
 * Which test an account takes now, and whether it can. Members follow what the administrator opened; an
 * administrator may also take a closed quiz. Everyone takes each test once.
 */
export function quizStanding(input: { admin: boolean; open: QuizTest | null; pre: QuizAttempt | null; post: QuizAttempt | null; note: string | null }): { test: QuizTest; state: QuizState } {
  const test = input.open ?? "pre_test";
  if (input.note) return { test, state: "unavailable" };
  if (input.admin) {
    // With nothing opened, an administrator goes on to the post-test once the pre-test is taken.
    const own = input.open ?? (input.pre ? "post_test" : "pre_test");
    return { test: own, state: (own === "pre_test" ? input.pre : input.post) ? "done" : "open" };
  }
  if (!input.open) return { test: input.post ? "post_test" : "pre_test", state: "closed" };
  return { test, state: (test === "pre_test" ? input.pre : input.post) ? "done" : "open" };
}

// ---- KoboToolbox-linked quizzes ----

export interface KoboQuizConfig {
  id: string;
  server_url: string;
  form_uid: string;
  question_config: QuizKoboQuestion[];
  identity_fields: QuizKoboIdentityFields;
}

const KINDS = { select_one: "one", select_multiple: "many", integer: "number" } as const;

/** The scored questions of a Kobo quiz: switched on, of a kind the phone can ask, and not a name or classification field. */
export function koboQuestions(config: Pick<KoboQuizConfig, "question_config" | "identity_fields">): QuizKoboQuestion[] {
  return (config.question_config ?? []).filter((q) => q.enabled !== false && q.type in KINDS && !isIdentityQuestion(q, config.identity_fields));
}

const keyed = (q: QuizKoboQuestion) => (q.correct?.length ?? 0) > 0;

/** The questions one person answers: those of their intervention, and those asked of everyone. */
export function koboQuestionsFor(questions: QuizKoboQuestion[], section: string | null): QuizKoboQuestion[] {
  return questions.filter((q) => !q.interventionCode || q.interventionCode === section);
}

/**
 * The interventions a Kobo quiz can be taken for in the app. One is offered only when the answer key held here can
 * score at least one of its questions: a key kept inside the Kobo form is never guessed.
 */
export function koboSections(questions: QuizKoboQuestion[]): { code: string; label: string; count: number }[] {
  const codes = [...new Set(questions.map((q) => q.interventionCode).filter((code): code is string => !!code))];
  return codes
    .map((code) => {
      const own = koboQuestionsFor(questions, code);
      const label = questions.find((q) => q.interventionCode === code && q.groupLabel)?.groupLabel ?? code;
      return { code, label, count: own.length, scored: own.some(keyed) };
    })
    .filter((section) => section.scored)
    .map(({ code, label, count }) => ({ code, label, count }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

/** Why a Kobo quiz cannot be taken in the app, or null when it can. */
export function koboProblem(questions: QuizKoboQuestion[]): string | null {
  if (!questions.length) return "This quiz has no questions yet.";
  const sectioned = questions.some((q) => q.interventionCode);
  const scoreable = sectioned ? koboSections(questions).length > 0 : questions.some(keyed);
  return scoreable ? null : "The answers to this quiz are kept in KoboToolbox, so it cannot be scored in the app. Take it in KoboToolbox.";
}

export function toQuizQuestion(q: QuizKoboQuestion): QuizQuestion {
  return {
    id: q.name,
    text: q.label || q.name,
    section: q.interventionCode ?? null,
    kind: KINDS[q.type],
    options: (q.choices ?? []).map((choice) => ({ value: String(choice.name), label: choice.label || String(choice.name) })),
  };
}

/** The names a participant picks from, and the one that matches the account. */
export function koboParticipants(identity: QuizKoboIdentityFields, accountName: string): { names: string[]; own: string | null } {
  const names = [...new Set((identity.nameChoices ?? []).map((choice) => (choice.label || choice.name).trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const mine = normalizeKey(accountName);
  return { names, own: names.find((name) => normalizeKey(name) === mine) ?? null };
}

const cleanAnswer = (q: QuizKoboQuestion, raw: string | undefined): string | null => {
  const value = (raw ?? "").trim();
  if (!value) return null;
  const allowed = new Set((q.choices ?? []).map((choice) => String(choice.name)));
  if (q.type === "integer") return /^-?\d{1,9}$/.test(value) ? value : null;
  if (q.type === "select_multiple") {
    const picked = value.split(/\s+/).filter((item) => allowed.has(item));
    return picked.length ? picked.join(" ") : null;
  }
  return allowed.has(value) ? value : null;
};

export interface KoboAttemptInput {
  attemptId: string;
  test: QuizTest;
  section: string | null;
  participant: string;
  answers: Record<string, string>;
  startedAt: string;
  now: string;
}

/**
 * The attempt as Kobo itself would deliver it: fields under their group path, the name as its choice, "pre" or
 * "post", the intervention code. The webhook's scorer reads it unchanged.
 */
export function koboPayload(config: Pick<KoboQuizConfig, "question_config" | "identity_fields">, input: KoboAttemptInput): Record<string, string> {
  const identity = config.identity_fields ?? {};
  const payload: Record<string, string> = {};
  const choice = (identity.nameChoices ?? []).find((item) => (item.label || item.name).trim() === input.participant.trim());
  payload[identity.nameField || "participant_name"] = choice ? String(choice.name) : input.participant.trim();
  if (identity.assessmentField) payload[identity.assessmentField] = input.test === "pre_test" ? "pre" : "post";
  if (identity.interventionField && input.section) payload[identity.interventionField] = input.section;
  for (const q of koboQuestionsFor(koboQuestions(config), input.section)) {
    const answer = cleanAnswer(q, input.answers[q.name]);
    // An unanswered question is sent empty, so the scorer counts it as asked and missed.
    payload[q.group ? `${q.group}/${q.name}` : q.name] = answer ?? "";
  }
  payload["start"] = input.startedAt;
  payload["end"] = input.now;
  payload["_submission_time"] = input.now;
  payload["_uuid"] = input.attemptId;
  payload["meta/instanceID"] = `uuid:${input.attemptId}`;
  return payload;
}

const XML_NAME = /^[A-Za-z_][\w.-]*$/;
/** Text as XML allows it: characters XML forbids are dropped, and the three that mean something are escaped. */
const xmlText = (value: string): string =>
  [...value]
    .filter((char) => {
      const code = char.codePointAt(0) ?? 0;
      return code === 9 || code === 10 || code === 13 || (code >= 32 && code <= 0xd7ff) || (code >= 0xe000 && code <= 0xfffd) || code >= 0x10000;
    })
    .join("")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

/**
 * The payload as the XML record Kobo's submission address takes (the one KoboCollect itself sends): answers nested
 * under their groups, the instance id under meta. Fields Kobo makes itself and unanswered questions are left out.
 */
export function koboSubmissionXml(formUid: string, payload: Record<string, string>): string | null {
  if (!XML_NAME.test(formUid)) return null;
  type Node = { [name: string]: Node | string };
  const tree: Node = {};
  for (const [key, value] of Object.entries(payload)) {
    if (key.startsWith("_") || value === "") continue;
    const parts = key.split("/").filter(Boolean);
    if (!parts.length || parts.some((part) => !XML_NAME.test(part))) continue;
    let at = tree;
    for (const part of parts.slice(0, -1)) {
      const next = at[part];
      if (!next || typeof next === "string") at[part] = {};
      at = at[part] as Node;
    }
    at[parts[parts.length - 1] as string] = value;
  }
  const write = (node: Node): string =>
    Object.entries(node)
      .map(([name, value]) => `<${name}>${typeof value === "string" ? xmlText(value) : write(value)}</${name}>`)
      .join("");
  return `<?xml version="1.0" encoding="UTF-8"?><${formUid} id="${formUid}">${write(tree)}</${formUid}>`;
}

/** A stored Kobo address as a public https host, or null: a stored address can never point the server at an internal one. */
function koboHost(server: string): string | null {
  let url: URL;
  try {
    url = new URL(server);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  if (url.protocol !== "https:" || !host.includes(".") || host.includes(":") || /^[\d.]+$/.test(host) || /(^|\.)(localhost|local|internal|lan)$/.test(host)) return null;
  return host;
}

/** Where a Kobo server takes submissions: its collection host's OpenRosa address (the JSON one was withdrawn by Kobo). */
export function koboSubmissionUrl(server: string): string | null {
  const host = koboHost(server);
  if (!host) return null;
  const collect =
    host === "eu.kobotoolbox.org" ? "kc-eu.kobotoolbox.org" : host === "kobo.humanitarianresponse.info" ? "kc.humanitarianresponse.info" : host.startsWith("kf.") ? `kc.${host.slice(3)}` : host;
  return `https://${collect}/submission`;
}

/** Where a Kobo server describes a form, read to learn why it is not taking submissions. */
export function koboAssetUrl(server: string, formUid: string): string | null {
  const host = koboHost(server);
  return host && XML_NAME.test(formUid) ? `https://${host}/api/v2/assets/${formUid}/?format=json` : null;
}

/** Why Kobo did not take a submission, in the person's words; null when the answer does not say. */
export function koboRefusal(status: number, archived: boolean | null): string | null {
  if (status === 402) return "The KoboToolbox account that owns this form has reached its submission limit, so KoboToolbox is not taking new entries for now.";
  if (status === 401 || status === 403) return "KoboToolbox refused the access saved for this quiz. An administrator needs to save it again on the web.";
  if (archived) return "The KoboToolbox form for this quiz is archived, so KoboToolbox is not taking new entries for it.";
  if (status === 404) return "KoboToolbox could not find the form linked to this quiz.";
  return null;
}

/** The id an app attempt is kept under: one per account and test, administrators included. */
export const koboAttemptKey = (input: { userId: string; test: QuizTest }): string => `app:${input.userId}:${input.test}`;
