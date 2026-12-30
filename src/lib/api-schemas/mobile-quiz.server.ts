// Server-only: which quizzes an account may take on the phone, what it has already taken, and sending an attempt on
// a KoboToolbox-linked quiz to the Kobo form.
import type { SupabaseClient } from "@supabase/supabase-js";
import { toTrainingIndicators } from "@/lib/quizAssessments/trainingIndicator";

import type { Database } from "@/integrations/supabase/types";
import type { QuizKoboIdentityFields, QuizKoboQuestion } from "@/lib/quizKobo/scoring";

import { memberProjects } from "./mobile-access.server";
import {
  koboAssetUrl,
  koboProblem,
  koboQuestions,
  koboRefusal,
  koboSubmissionUrl,
  koboSubmissionXml,
  quizStanding,
  toQuizTraining,
  type KoboQuizConfig,
  type QuizAttempt,
  type QuizMessages,
  type QuizSummary,
  type QuizTest,
  type QuizTraining,
} from "./mobile-quiz";

type Client = SupabaseClient<Database>;

const QUIZ_COLUMNS =
  "id, title, description, project_id, logframe_activity_code, time_limit_minutes, passing_score, open_test_type, pass_message, fail_message, pre_pass_message, pre_fail_message, post_pass_message, post_fail_message";

export interface LoadedQuiz {
  row: QuizMessages & { id: string; title: string; description: string | null; project_id: string | null; logframe_activity_code: string | null; time_limit_minutes: number | null; open_test_type: string | null };
  projectName: string;
  admin: boolean;
  /** The Kobo form behind the quiz, with the access kept for it; null for a quiz written in Amehnities. */
  kobo: (KoboQuizConfig & { api_token: string | null }) | null;
  questionCount: number;
  pre: QuizAttempt | null;
  post: QuizAttempt | null;
  /** For a Kobo quiz: the stored rows of this account's own attempts, newest last. */
  koboRows: KoboRow[];
  summary: QuizSummary;
}

export interface KoboRow {
  id: string;
  quiz_id: string;
  kobo_submission_id: string;
  assessment_type: string;
  score: number;
  max_score: number;
  percentage: number;
  submitted_at: string;
  raw: Record<string, unknown>;
}

const openTest = (value: string | null): QuizTest | null => (value === "pre_test" || value === "post_test" ? value : null);
const KOBO_ROW = "id, quiz_id, kobo_submission_id, assessment_type, score, max_score, percentage, submitted_at, raw";

export const koboAttempt = (row: KoboRow): QuizAttempt => ({ score: Number(row.score), total: Number(row.max_score), percentage: Number(row.percentage), completedAt: row.submitted_at });

/**
 * The published quizzes of the projects the phone lists for this account, by the web's rule (project members see
 * their project's published quizzes), each with what the account has already taken.
 */
export async function loadQuizzes(supabase: Client, userId: string, only?: string, actor?: { key: string } | null): Promise<LoadedQuiz[]> {
  // A joined phone is its own taker: its results are kept apart from every other phone of the project.
  const who = actor?.key ?? userId;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const [admin, projects] = await Promise.all([supabase.rpc("is_admin", { _user_id: userId }), memberProjects(supabase, userId)]);
  if (admin.error) throw admin.error;
  if (!projects.length) return [];
  const projectName = new Map(projects.map((project) => [project.id, project.name]));

  // Read as the caller: row-level security is what decides the quizzes they may see.
  let query = supabase.from("quizzes").select(QUIZ_COLUMNS).eq("is_published", true).in("project_id", [...projectName.keys()]);
  if (only) query = query.eq("id", only);
  const quizzes = await query.order("created_at", { ascending: false }).limit(500);
  if (quizzes.error) throw quizzes.error;
  const ids = quizzes.data.map((quiz) => quiz.id);
  if (!ids.length) return [];

  // The Kobo set-up holds the answer key and the Kobo access, and members cannot read the questions table (it holds
  // the correct answers): both are read by the server and only what is safe leaves this module.
  const [configs, questions, attempts, koboRows] = await Promise.all([
    supabaseAdmin.from("quiz_kobo_configs").select("id, quiz_id, server_url, form_uid, api_token, question_config, identity_fields").in("quiz_id", ids),
    supabaseAdmin.from("quiz_questions").select("quiz_id").in("quiz_id", ids).limit(20000),
    (() => {
      const own = supabase.from("quiz_attempts").select("quiz_id, attempt_type, score, total_points, percentage, completed_at, created_at").eq("user_id", userId).in("quiz_id", ids);
      return (actor ? own.eq("device_key", actor.key) : own.is("device_key", null)).order("created_at", { ascending: true });
    })(),
    supabaseAdmin.from("quiz_kobo_submissions").select(KOBO_ROW).in("quiz_id", ids).eq("raw->>_app_user", who).order("submitted_at", { ascending: true }),
  ]);
  for (const read of [configs, questions, attempts, koboRows]) if (read.error) throw read.error;

  const counts = new Map<string, number>();
  for (const row of questions.data ?? []) counts.set(row.quiz_id, (counts.get(row.quiz_id) ?? 0) + 1);

  return quizzes.data.map((row) => {
    const native = counts.get(row.id) ?? 0;
    const config = native > 0 ? null : (configs.data ?? []).find((item) => item.quiz_id === row.id) ?? null;
    const kobo = config
      ? {
          id: config.id,
          server_url: config.server_url,
          form_uid: config.form_uid,
          api_token: config.api_token,
          question_config: (config.question_config ?? []) as unknown as QuizKoboQuestion[],
          identity_fields: (config.identity_fields ?? {}) as unknown as QuizKoboIdentityFields,
        }
      : null;
    const scored = kobo ? koboQuestions(kobo) : [];
    const mine = kobo ? ((koboRows.data ?? []).filter((item) => item.quiz_id === row.id) as unknown as KoboRow[]) : [];
    const latest = (test: QuizTest): QuizAttempt | null => {
      if (kobo) {
        // Each test is taken once: the first attempt is the one that stands.
        const found = mine.find((item) => item.assessment_type === (test === "pre_test" ? "pre" : "post"));
        return found ? koboAttempt(found) : null;
      }
      const found = (attempts.data ?? []).filter((item) => item.quiz_id === row.id && item.attempt_type === test).pop();
      return found ? { score: Number(found.score), total: Number(found.total_points), percentage: Number(found.percentage), completedAt: found.completed_at ?? found.created_at } : null;
    };
    const pre = latest("pre_test");
    const post = latest("post_test");
    const note = kobo ? koboProblem(scored) : native === 0 ? "This quiz has no questions yet." : null;
    // A joined phone is never an administrator: it takes the test that is open, once.
    const isAdmin = !actor && admin.data === true;
    const standing = quizStanding({ admin: isAdmin, open: openTest(row.open_test_type), pre, post, note });
    const passing = Number(row.passing_score);
    return {
      row: { ...row, passing_score: passing },
      projectName: (row.project_id && projectName.get(row.project_id)) || "",
      admin: isAdmin,
      kobo,
      questionCount: kobo ? scored.length : native,
      pre,
      post,
      koboRows: mine,
      summary: {
        id: row.id,
        title: row.title,
        description: row.description,
        projectId: row.project_id,
        projectName: (row.project_id && projectName.get(row.project_id)) || "",
        kind: kobo ? "kobo" : "app",
        questionCount: kobo ? scored.length : native,
        timeLimitMinutes: row.time_limit_minutes && row.time_limit_minutes > 0 ? row.time_limit_minutes : null,
        passingScore: passing,
        test: standing.test,
        state: standing.state,
        note,
        pre,
        post,
      },
    };
  });
}

type KoboAccess = { server_url: string; form_uid: string; api_token: string | null };
export type KoboDelivery = { kobo: "sent" | "waiting"; note: string | null };

const KOBO_TYPE = { pre_test: "pre", post_test: "post" } as const;

/** Whether this name already holds a result for the test, from the app or from Kobo itself; `except` leaves one row out. */
export async function nameTaken(quizId: string, test: QuizTest, participantKey: string, except?: string): Promise<boolean> {
  if (!participantKey || participantKey === "unknown") return false;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("quiz_kobo_submissions")
    .select("id")
    .eq("quiz_id", quizId)
    .eq("assessment_type", KOBO_TYPE[test])
    .eq("participant_key", participantKey)
    .order("submitted_at", { ascending: true })
    .order("id", { ascending: true })
    .limit(1);
  if (error) throw error;
  const first = data[0];
  return !!first && first.id !== except;
}

/** The names (as keys) that already hold a result for the test. */
export async function takenKeys(quizId: string, test: QuizTest): Promise<Set<string>> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const keys = new Set<string>();
  // Read a page at a time: one request returns at most a thousand rows.
  for (let from = 0; from < 20000; from += 1000) {
    const { data, error } = await supabaseAdmin
      .from("quiz_kobo_submissions")
      .select("participant_key")
      .eq("quiz_id", quizId)
      .eq("assessment_type", KOBO_TYPE[test])
      .order("id", { ascending: true })
      .range(from, from + 999);
    if (error) throw error;
    for (const row of data) if (row.participant_key && row.participant_key !== "unknown") keys.add(row.participant_key);
    if (data.length < 1000) break;
  }
  return keys;
}

/** Removes a result kept a moment ago, when the same name turned out to have been kept first by another phone. */
export async function dropKoboRow(id: string): Promise<void> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = await supabaseAdmin.from("quiz_kobo_submissions").delete().eq("id", id);
  if (error) throw error;
}

/** Whether the Kobo form is archived, asked only after Kobo refused a submission; null when Kobo does not say. */
async function koboArchived(config: KoboAccess): Promise<boolean | null> {
  const url = koboAssetUrl(config.server_url, config.form_uid);
  if (!url || !config.api_token) return null;
  try {
    const reply = await fetch(url, { redirect: "error", headers: { Authorization: `Token ${config.api_token}`, Accept: "application/json" }, signal: AbortSignal.timeout(8_000) });
    if (!reply.ok) return null;
    const asset = (await reply.json()) as { deployment__active?: unknown; deployment_status?: unknown };
    return asset.deployment_status === "archived" || asset.deployment__active === false;
  } catch {
    return null;
  }
}

/**
 * Adds one attempt to the Kobo form with the access kept for the quiz, the way KoboCollect sends one. Sending the
 * same attempt again is safe, because Kobo keeps one submission per instance id. When Kobo does not take it, the
 * reason is given in plain words where Kobo's answer says it.
 */
export async function sendToKobo(config: KoboAccess, payload: Record<string, string>): Promise<{ ok: true } | { ok: false; note: string | null }> {
  const url = koboSubmissionUrl(config.server_url);
  const xml = koboSubmissionXml(config.form_uid, payload);
  if (!url || !xml) return { ok: false, note: "The KoboToolbox form linked to this quiz is not set up correctly. An administrator needs to link it again on the web." };
  if (!config.api_token) return { ok: false, note: "No KoboToolbox access is saved for this quiz. An administrator needs to save it on the web." };
  let status: number;
  try {
    // The form body is written out by hand, so it is the same bytes whatever runs this code.
    const boundary = `----amehnities${crypto.randomUUID().replace(/-/g, "")}`;
    const form = `--${boundary}\r\nContent-Disposition: form-data; name="xml_submission_file"; filename="submission.xml"\r\nContent-Type: text/xml\r\n\r\n${xml}\r\n--${boundary}--\r\n`;
    const reply = await fetch(url, {
      method: "POST",
      redirect: "error",
      headers: { Authorization: `Token ${config.api_token}`, "X-OpenRosa-Version": "1.0", "Content-Type": `multipart/form-data; boundary=${boundary}` },
      body: form,
      signal: AbortSignal.timeout(15_000),
    });
    status = reply.status;
  } catch {
    return { ok: false, note: "KoboToolbox could not be reached just now." };
  }
  // 201: taken; 202: Kobo already holds this instance.
  if (status === 201 || status === 202) return { ok: true };
  console.warn("Kobo did not take a quiz attempt", status);
  const archived = status === 402 || status === 401 || status === 403 ? null : await koboArchived(config);
  return { ok: false, note: koboRefusal(status, archived) ?? `KoboToolbox did not take it (answer ${status}).` };
}

/** Tries the Kobo copy of an app attempt that has not got through yet, and marks it once Kobo has it. */
export async function forwardKoboRow(config: KoboAccess, row: KoboRow): Promise<KoboDelivery> {
  if (row.raw["_kobo_sent"] === true) return { kobo: "sent", note: null };
  // What Kobo is given is the attempt itself: nothing about the account that took it.
  const payload = Object.fromEntries(Object.entries(row.raw).filter((entry): entry is [string, string] => typeof entry[1] === "string" && !entry[0].startsWith("_app_")));
  const sent = await sendToKobo(config, payload);
  if (!sent.ok) return { kobo: "waiting", note: sent.note };
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = await supabaseAdmin.from("quiz_kobo_submissions").update({ raw: { ...row.raw, _kobo_sent: true } as never }).eq("id", row.id);
  if (error) console.warn("A quiz attempt reached Kobo but could not be marked as sent", error.message);
  return { kobo: "sent", note: null };
}

/**
 * One attempt on a quiz written in Amehnities, from a joined phone. Scored here by the database rule's own sum
 * (`submit_quiz_attempt`: a question's points when the answer is its correct one) and kept under the project's
 * collection account with the phone and the collector's name, so every joined phone takes each test once.
 */
export async function scoreForDevice(
  quiz: LoadedQuiz,
  userId: string,
  actor: { key: string; name: string },
  input: { test: QuizTest; answers: Record<string, string>; startedAt: string },
): Promise<{ id: string; attempt: QuizAttempt; already: boolean }> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const held = async () => {
    const { data, error } = await supabaseAdmin
      .from("quiz_attempts")
      .select("id, score, total_points, percentage, completed_at, started_at")
      .eq("quiz_id", quiz.row.id)
      .eq("user_id", userId)
      .eq("attempt_type", input.test)
      .eq("device_key", actor.key)
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    return data;
  };
  const shown = (row: NonNullable<Awaited<ReturnType<typeof held>>>) => ({
    id: row.id,
    attempt: { score: Number(row.score), total: Number(row.total_points), percentage: Number(row.percentage), completedAt: row.completed_at },
    // The same attempt sent again (a lost reply) is the one started at the same moment.
    already: !row.started_at || new Date(row.started_at).getTime() !== new Date(input.startedAt).getTime(),
  });
  const before = await held();
  if (before) return shown(before);
  if (quiz.row.open_test_type !== input.test) throw new QuizClosed(quiz.row.open_test_type ? "That test is not open right now." : "This quiz is currently closed.");

  const questions = await supabaseAdmin.from("quiz_questions").select("id, correct_answer, points").eq("quiz_id", quiz.row.id).limit(2000);
  if (questions.error) throw questions.error;
  let score = 0;
  let total = 0;
  for (const question of questions.data) {
    const points = Number(question.points ?? 0);
    total += points;
    const given = input.answers[question.id];
    if (given !== undefined && given === question.correct_answer) score += points;
  }
  const percentage = total > 0 ? Math.round((score / total) * 10000) / 100 : 0;
  const kept = await supabaseAdmin
    .from("quiz_attempts")
    .insert({
      quiz_id: quiz.row.id,
      user_id: userId,
      attempt_type: input.test,
      answers: input.answers,
      score,
      total_points: total,
      percentage,
      started_at: input.startedAt,
      completed_at: new Date().toISOString(),
      project_id: quiz.row.project_id,
      device_key: actor.key,
      participant_name: actor.name,
    })
    .select("id, score, total_points, percentage, completed_at, started_at")
    .single();
  if (kept.error) {
    // The same phone sent twice at once: the one kept first stands.
    if (kept.error.code !== "23505") throw kept.error;
    const other = await held();
    if (!other) throw kept.error;
    return shown(other);
  }
  return shown(kept.data);
}

/** A test that is not open to the phone asking for it. */
export class QuizClosed extends Error {}

/**
 * The logframe training a quiz is linked to, with its indicator as it stands after this attempt. A quiz with no
 * link has none, and a failure to read it never costs the person their result: the score is already kept.
 */
export async function quizTraining(
  supabase: Client,
  row: LoadedQuiz["row"],
  test: QuizTest,
  attempt: Pick<QuizAttempt, "percentage">,
  pre: QuizAttempt | null,
): Promise<QuizTraining | null> {
  if (!row.logframe_activity_code || !row.project_id) return null;
  try {
    const { data, error } = await supabase.rpc("programme_training_indicators", { _project_id: row.project_id });
    if (error) return null;
    const indicator = toTrainingIndicators(data).find((item) => item.code === row.logframe_activity_code);
    return indicator ? toQuizTraining(indicator, test, attempt.percentage, pre?.percentage ?? null) : null;
  } catch {
    return null;
  }
}
