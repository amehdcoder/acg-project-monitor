import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";

import { apiError, apiGet, apiHandlers } from "@/lib/api-route";
import { requireActiveAccount } from "@/lib/api-schemas/mobile-access.server";
import { koboParticipants, koboQuestions, koboQuestionsFor, koboSections, QuizDetail, resultMessage, toQuizQuestion, type QuizQuestion } from "@/lib/api-schemas/mobile-quiz";
import { DeviceToken } from "@/lib/api-schemas/mobile-device";
import { deviceActor } from "@/lib/api-schemas/mobile-device.server";
import { forwardKoboRow, loadQuizzes, takenKeys, type KoboDelivery, quizTraining } from "@/lib/api-schemas/mobile-quiz.server";
import { normalizeKey } from "@/lib/quizKobo/scoring";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const Route = createFileRoute("/api/public/mobile/quizzes/$id")({
  server: {
    handlers: apiHandlers(
      apiGet({
        name: "getQuiz",
        summary: "One quiz with its questions and choices, never the correct answers, and the caller's own result when there is one",
        input: z.object({ id: z.string().min(1).max(60), device: DeviceToken.optional() }),
        output: QuizDetail,
        handler: async ({ input, supabase, userId }) => {
          const signedIn = await requireActiveAccount(supabase, userId);
          // A joined phone is its own taker, under the collector's name given when joining.
          const actor = await deviceActor(userId, input.device);
          const account = actor ? { ...signedIn, name: actor.name } : signedIn;
          const quiz = UUID.test(input.id) ? (await loadQuizzes(supabase, userId, input.id, actor))[0] : undefined;
          if (!quiz) throw apiError(404, "Quiz not found");

          let questions: QuizQuestion[] = [];
          let sections: { code: string; label: string; count: number }[] = [];
          let participants: string[] = [];
          let participant: string | null = null;
          let taken: string[] = [];
          if (quiz.kobo) {
            const scored = koboQuestions(quiz.kobo);
            sections = koboSections(scored);
            // Only what can be taken is sent: an intervention whose key is kept in Kobo is left out with its questions.
            const offered = sections.length ? sections.flatMap((section) => koboQuestionsFor(scored, section.code)) : scored;
            questions = [...new Set(offered)].map(toQuizQuestion);
            const people = koboParticipants(quiz.kobo.identity_fields, account.name);
            participants = people.names;
            participant = people.own;
            // The names that already hold a result for the test open now, so nobody starts a test they cannot send.
            if (people.names.length && quiz.summary.state === "open") {
              const keys = await takenKeys(quiz.row.id, quiz.summary.test);
              taken = people.names.filter((name) => keys.has(normalizeKey(name)));
            }
          } else if (!quiz.summary.note) {
            // The database's own reader for an attempt: it never returns the correct answer.
            const { data, error } = await supabase.rpc("get_quiz_questions_for_attempt", { p_quiz_id: quiz.row.id });
            if (error) throw error;
            questions = (data ?? []).map((row) => ({
              id: row.id,
              text: row.question_text,
              section: null,
              kind: "one" as const,
              options: (Array.isArray(row.options) ? (row.options as { label?: unknown; value?: unknown }[]) : [])
                .filter((option) => option && option.value !== undefined && option.value !== null)
                .map((option) => ({ value: String(option.value), label: String(option.label ?? option.value) })),
            }));
          }

          // What the account has already taken: the open test's result, or the latest one while the quiz is closed.
          const { state, test } = quiz.summary;
          const shown = state === "done" ? test : state === "closed" ? (quiz.post ? "post_test" : quiz.pre ? "pre_test" : null) : null;
          const attempt = shown === "pre_test" ? quiz.pre : shown === "post_test" ? quiz.post : null;
          const name = account.name === "Signed in" ? "" : account.name.includes("@") ? (account.name.split("@")[0] ?? "") : account.name;
          // Retry each first attempt even when the next test is now open. Already-sent rows do no network work.
          const delivery: { pre_test: KoboDelivery | null; post_test: KoboDelivery | null } = { pre_test: null, post_test: null };
          if (quiz.kobo) {
            for (const test of ["pre_test", "post_test"] as const) {
              const row = quiz.koboRows.find((item) => item.assessment_type === (test === "pre_test" ? "pre" : "post"));
              delivery[test] = row ? await forwardKoboRow(quiz.kobo, row) : null;
            }
          }
          const kobo = shown ? delivery[shown] : null;
          return {
            ...quiz.summary,
            questions,
            sections,
            participants,
            participant,
            taken,
            delivery,
            result:
              shown && attempt
                ? {
                    attemptId: quiz.row.id,
                    test: shown,
                    score: attempt.score,
                    total: attempt.total,
                    percentage: attempt.percentage,
                    passed: attempt.percentage >= quiz.row.passing_score,
                    passingScore: quiz.row.passing_score,
                    message: resultMessage(quiz.row, shown, attempt, name),
                    completedAt: attempt.completedAt,
                    already: true,
                    pre: quiz.pre,
                    post: quiz.post,
                    kobo: kobo?.kobo ?? null,
                    koboNote: kobo?.note ?? null,
                    training: await quizTraining(supabase, quiz.row, shown, attempt, quiz.pre),
                  }
                : null,
          };
        },
      }),
    ),
  },
});
