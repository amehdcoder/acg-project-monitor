// Server-only: which quizzes an account may take on the phone, what it has already taken, and sending an attempt on
// a KoboToolbox-linked quiz to the Kobo form.
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import type { QuizKoboIdentityFields, QuizKoboQuestion } from "@/lib/quizKobo/scoring";

import { memberProjects } from "./mobile-access.server";
import {
  koboProblem,
  koboQuestions,
  koboSubmissionBody,
  koboSubmissionUrl,
  quizStanding,
  type KoboQuizConfig,
  type QuizAttempt,
  type QuizMessages,
  type QuizSummary,
  type QuizTest,
} from "./mobile-quiz";

type Client = SupabaseClient<Database>;

const QUIZ_COLUMNS =
  "id, title, description, project_id, time_limit_minutes, passing_score, open_test_type, pass_message, fail_message, pre_pass_message, pre_fail_message, post_pass_message, post_fail_message";

export interface LoadedQuiz {
  row: QuizMessages & { id: string; title: string; description: string | null; project_id: string | null; time_limit_minutes: number | null; open_test_type: string | null };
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
export async function loadQuizzes(supabase: Client, userId: string, only?: string): Promise<LoadedQuiz[]> {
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
    supabase.from("quiz_attempts").select("quiz_id, attempt_type, score, total_points, percentage, completed_at, created_at").eq("user_id", userId).in("quiz_id", ids).order("created_at", { ascending: true }),
    supabaseAdmin.from("quiz_kobo_submissions").select(KOBO_ROW).in("quiz_id", ids).eq("raw->>_app_user", userId).order("submitted_at", { ascending: true }),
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
        const found = mine.filter((item) => item.assessment_type === (test === "pre_test" ? "pre" : "post")).pop();
        return found ? koboAttempt(found) : null;
      }
      const found = (attempts.data ?? []).filter((item) => item.quiz_id === row.id && item.attempt_type === test).pop();
      return found ? { score: Number(found.score), total: Number(found.total_points), percentage: Number(found.percentage), completedAt: found.completed_at ?? found.created_at } : null;
    };
    const pre = latest("pre_test");
    const post = latest("post_test");
    const note = kobo ? koboProblem(scored) : native === 0 ? "This quiz has no questions yet." : null;
    const isAdmin = admin.data === true;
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

/**
 * Adds one attempt to the Kobo form with the access kept for the quiz. True once Kobo has it; sending the same
 * attempt again is safe, because Kobo keeps one submission per instance id.
 */
export async function sendToKobo(config: { server_url: string; form_uid: string; api_token: string | null }, payload: Record<string, string>): Promise<boolean> {
  const url = koboSubmissionUrl(config.server_url);
  if (!url || !config.api_token || !config.form_uid) return false;
  try {
    const reply = await fetch(url, {
      method: "POST",
      redirect: "error",
      headers: { Authorization: `Token ${config.api_token}`, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(koboSubmissionBody(config.form_uid, payload)),
      signal: AbortSignal.timeout(15_000),
    });
    // 201: taken; 202: Kobo already holds this instance.
    return reply.status === 201 || reply.status === 202;
  } catch {
    return false;
  }
}

/** Tries the Kobo copy of an app attempt that has not got through yet, and marks it once Kobo has it. */
export async function forwardKoboRow(config: { server_url: string; form_uid: string; api_token: string | null }, row: KoboRow): Promise<"sent" | "waiting"> {
  if (row.raw["_kobo_sent"] === true) return "sent";
  // What Kobo is given is the attempt itself: nothing about the account that took it.
  const payload = Object.fromEntries(Object.entries(row.raw).filter((entry): entry is [string, string] => typeof entry[1] === "string" && !entry[0].startsWith("_app_")));
  if (!(await sendToKobo(config, payload))) return "waiting";
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin.from("quiz_kobo_submissions").update({ raw: { ...row.raw, _kobo_sent: true } as never }).eq("id", row.id);
  return "sent";
}
