import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers, apiPost } from "@/lib/api-route";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import {
  koboAttemptKey,
  koboParticipants,
  koboPayload,
  koboQuestions,
  koboSections,
  QuizResult,
  QuizSubmission,
  QuizSummary,
  resultMessage,
  takenMessage,
  type QuizAttempt,
  type QuizTest,
} from "@/lib/api-schemas/mobile-quiz";
import { DeviceToken } from "@/lib/api-schemas/mobile-device";
import { deviceActor } from "@/lib/api-schemas/mobile-device.server";
import { dropKoboRow, forwardKoboRow, koboAttempt, loadQuizzes, nameTaken, QuizClosed, quizTraining, scoreForDevice, type KoboDelivery, type KoboRow, type LoadedQuiz } from "@/lib/api-schemas/mobile-quiz.server";
import { scoreSubmission } from "@/lib/quizKobo/scoring";

/** The name a result message greets: the account's own, never its whole email address. */
const greeting = (name: string): string => (name === "Signed in" ? "" : name.includes("@") ? (name.split("@")[0] ?? "") : name);

function reply(quiz: LoadedQuiz, test: QuizTest, attemptId: string, attempt: QuizAttempt, name: string, extra: { already: boolean; kobo: KoboDelivery | null }) {
  const pre = test === "pre_test" ? attempt : quiz.pre;
  const post = test === "post_test" ? attempt : quiz.post;
  return {
    attemptId,
    test,
    score: attempt.score,
    total: attempt.total,
    percentage: attempt.percentage,
    passed: attempt.percentage >= quiz.row.passing_score,
    passingScore: quiz.row.passing_score,
    message: resultMessage(quiz.row, test, attempt, greeting(name)),
    completedAt: attempt.completedAt,
    already: extra.already,
    pre,
    post,
    kobo: extra.kobo?.kobo ?? null,
    koboNote: extra.kobo?.note ?? null,
  };
}

/** The result with the logframe training it belongs to, read after the attempt is kept so it is already counted. */
async function answer(supabase: Parameters<typeof quizTraining>[0], quiz: LoadedQuiz, result: ReturnType<typeof reply>) {
  const own = result.test === "pre_test" ? result.pre : result.post;
  return { ...result, training: own ? await quizTraining(supabase, quiz.row, result.test, own, result.pre) : null };
}

export const Route = createFileRoute("/api/public/mobile/quizzes/")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "listQuizzes",
        summary: "The published quizzes of the caller's projects, with what the caller has already taken; never questions' answers or other people's results",
        // A joined phone names itself with its device token; signed-in accounts send nothing.
        input: z.object({ device: DeviceToken.optional() }),
        output: z.object({ quizzes: z.array(QuizSummary) }),
        handler: async ({ input, supabase, userId }) => {
          await requireActiveAccount(supabase, userId);
          const actor = await deviceActor(userId, input.device);
          return { quizzes: (await loadQuizzes(supabase, userId, undefined, actor)).map((quiz) => quiz.summary) };
        },
      }),
      apiPost({
        name: "submitQuiz",
        summary: "Score one quiz attempt on the server and keep it; sending the same attempt again returns the result already held",
        input: QuizSubmission,
        output: QuizResult,
        handler: async ({ input, supabase, userId, request }) => {
          const signedIn = await requireActiveAccount(supabase, userId);
          // A joined phone takes the quiz as itself, under the collector's name given when joining.
          const actor = await deviceActor(userId, input.device);
          const account = actor ? { ...signedIn, name: actor.name, email: null } : signedIn;
          const who = actor?.key ?? userId;
          const quiz = (await loadQuizzes(supabase, userId, input.quizId, actor))[0];
          if (!quiz) throw apiError(404, "Quiz not found");
          if (quiz.summary.note) throw apiError(409, quiz.summary.note);

          if (!quiz.kobo && actor) {
            try {
              const scored = await scoreForDevice(quiz, userId, actor, input);
              return answer(supabase, quiz, reply(quiz, input.test, scored.id, scored.attempt, account.name, { already: scored.already, kobo: null }));
            } catch (error) {
              if (error instanceof QuizClosed) throw apiError(409, error.message);
              throw error;
            }
          }

          if (!quiz.kobo) {
            const held = async () => {
              const { data, error } = await supabase
                .from("quiz_attempts")
                .select("id, score, total_points, percentage, completed_at, started_at")
                .eq("quiz_id", input.quizId)
                .eq("user_id", userId)
                .eq("attempt_type", input.test)
                .order("created_at", { ascending: false })
                .limit(20);
              if (error) throw error;
              return data;
            };
            const asAttempt = (row: { score: number; total_points: number; percentage: number; completed_at: string | null }): QuizAttempt => ({
              score: Number(row.score),
              total: Number(row.total_points),
              percentage: Number(row.percentage),
              completedAt: row.completed_at,
            });
            // The same attempt sent again (a lost reply) is the one started at the same moment.
            const started = new Date(input.startedAt).getTime();
            const earlier = await held();
            const before = earlier.find((row) => row.started_at && new Date(row.started_at).getTime() === started);
            if (before) return answer(supabase, quiz, reply(quiz, input.test, before.id, asAttempt(before), account.name, { already: false, kobo: null }));
            // Each account takes each test once, administrators included: the result held is shown, never a second attempt.
            const taken = earlier[0];
            if (taken) return answer(supabase, quiz, reply(quiz, input.test, taken.id, asAttempt(taken), account.name, { already: true, kobo: null }));

            // The web's own path: the function scores through the database rule (membership, open test, one attempt,
            // answers never leaving the server) and then sends any certificate the result earns.
            const body = { p_quiz_id: input.quizId, p_attempt_type: input.test, p_answers: input.answers, p_started_at: input.startedAt };
            let scored: { attempt_id: string; score: number; total_points: number; percentage: number } | null = null;
            let refusal: { message: string; code?: string } | null = null;
            try {
              const answer = await fetch(`${process.env["SUPABASE_URL"]}/functions/v1/quiz-submit`, {
                method: "POST",
                headers: { Authorization: request.headers.get("authorization") ?? "", apikey: process.env["SUPABASE_PUBLISHABLE_KEY"] ?? "", "Content-Type": "application/json" },
                body: JSON.stringify(body),
                signal: AbortSignal.timeout(25_000),
              });
              const json = (await answer.json().catch(() => null)) as { scored?: unknown; error?: unknown; code?: string } | null;
              if (answer.ok && json?.scored) scored = (Array.isArray(json.scored) ? json.scored[0] : json.scored) as typeof scored;
              else if (answer.status === 400 && typeof json?.error === "string") refusal = { message: json.error, ...(json.code ? { code: json.code } : {}) };
            } catch {
              // No answer from the function: the database rule is asked directly below.
            }
            if (!scored && !refusal) {
              // The function may have kept the attempt before its reply was lost.
              const kept = (await held()).find((row) => row.started_at && new Date(row.started_at).getTime() === started);
              if (kept) return answer(supabase, quiz, reply(quiz, input.test, kept.id, asAttempt(kept), account.name, { already: false, kobo: null }));
              const direct = await supabase.rpc("submit_quiz_attempt", body);
              if (direct.error) refusal = { message: direct.error.message, code: direct.error.code };
              else scored = (Array.isArray(direct.data) ? direct.data[0] : direct.data) ?? null;
            }
            if (refusal) {
              if (refusal.code === "23505" || refusal.message.includes("ALREADY_COMPLETED")) {
                const existing = (await held())[0];
                if (existing) return answer(supabase, quiz, reply(quiz, input.test, existing.id, asAttempt(existing), account.name, { already: true, kobo: null }));
              }
              throw apiError(409, refusal.message);
            }
            if (!scored) throw apiError(502, "The quiz could not be scored. Try again.");
            const attempt: QuizAttempt = { score: Number(scored.score), total: Number(scored.total_points), percentage: Number(scored.percentage), completedAt: new Date().toISOString() };
            return answer(supabase, quiz, reply(quiz, input.test, scored.attempt_id, attempt, account.name, { already: false, kobo: null }));
          }

          // A KoboToolbox-linked quiz: scored here with the scorer the Kobo webhook uses, kept beside the results
          // that arrive from Kobo, then added to the Kobo form.
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const config = quiz.kobo;
          const key = koboAttemptKey({ userId: who, test: input.test });
          const type = input.test === "pre_test" ? "pre" : "post";
          const forward = (row: KoboRow) => forwardKoboRow(config, row);
          // Each account takes each test once: this attempt sent again, or the first one this account took.
          const existing = quiz.koboRows.find((row) => row.raw["_app_attempt"] === input.attemptId) ?? quiz.koboRows.find((row) => row.assessment_type === type);
          if (existing) {
            // Sent again: the result held stands, and a Kobo copy that did not get through is tried again.
            const again = existing.raw["_app_attempt"] === input.attemptId;
            return answer(supabase, quiz, reply(quiz, input.test, existing.id, koboAttempt(existing), account.name, { already: !again, kobo: await forward(existing) }));
          }
          if (!quiz.admin && quiz.row.open_test_type !== input.test) {
            throw apiError(409, quiz.row.open_test_type ? "That test is not open right now." : "This quiz is currently closed.");
          }

          const questions = koboQuestions(config);
          const sections = koboSections(questions);
          const section = sections.length ? (sections.find((item) => item.code === input.section)?.code ?? null) : null;
          if (sections.length && !section) throw apiError(400, "Choose the intervention you were trained on.");
          const people = koboParticipants(config.identity_fields, account.name);
          const participant = people.names.length ? people.names.find((name) => name === input.participant?.trim()) : greeting(account.name) || account.email || "";
          if (!participant) throw apiError(400, people.names.length ? "Choose your name from the list." : "Your account has no name yet. Add it on the web first.");

          const now = new Date().toISOString();
          const payload = koboPayload(config, { attemptId: input.attemptId, test: input.test, section, participant, answers: input.answers, startedAt: input.startedAt, now });
          const result = scoreSubmission(payload, config.question_config, config.identity_fields, (field, value) => config.question_config.find((q) => q.name === field)?.choices?.find((c) => c.name === value)?.label ?? "");
          if (result.maxScore <= 0) throw apiError(409, "This quiz cannot be scored in the app.");
          // Each person takes each test once, whichever account or app (this one or KoboToolbox) their name came through.
          if (await nameTaken(input.quizId, input.test, result.participantKey)) throw apiError(409, takenMessage(result.participantName, input.test));
          const raw = { ...payload, _source: "amehnities_app", _app_user: who, _app_attempt: input.attemptId, _kobo_sent: false };
          const stored = await supabaseAdmin
            .from("quiz_kobo_submissions")
            .insert({
              quiz_id: input.quizId,
              config_id: config.id,
              kobo_submission_id: key,
              kobo_uuid: input.attemptId,
              participant_name: result.participantName,
              participant_key: result.participantKey,
              assessment_type: result.assessmentType,
              intervention_group: result.interventionGroup,
              answers: result.answers,
              per_question: result.perQuestion as never,
              score: result.score,
              max_score: result.maxScore,
              percentage: result.percentage,
              band: result.band,
              submitted_at: now,
              raw,
            })
            .select("id, quiz_id, kobo_submission_id, assessment_type, score, max_score, percentage, submitted_at, raw")
            .single();
          if (stored.error) {
            // Another phone of the same account got there first: its result stands.
            if (stored.error.code !== "23505") throw stored.error;
            const other = await supabaseAdmin
              .from("quiz_kobo_submissions")
              .select("id, quiz_id, kobo_submission_id, assessment_type, score, max_score, percentage, submitted_at, raw")
              .eq("quiz_id", input.quizId)
              .eq("kobo_submission_id", key)
              .single();
            if (other.error) throw other.error;
            const row = other.data as unknown as KoboRow;
            return answer(supabase, quiz, reply(quiz, input.test, row.id, koboAttempt(row), account.name, { already: row.raw["_app_attempt"] !== input.attemptId, kobo: await forward(row) }));
          }
          const row = stored.data as unknown as KoboRow;
          // Two phones sending the same name at the same moment: the one kept first stands, this one is withdrawn.
          if (await nameTaken(input.quizId, input.test, result.participantKey, row.id)) {
            await dropKoboRow(row.id);
            throw apiError(409, takenMessage(result.participantName, input.test));
          }
          return answer(supabase, quiz, reply(quiz, input.test, row.id, koboAttempt(row), account.name, { already: false, kobo: await forward(row) }));
        },
      }),
    ),
  },
});
