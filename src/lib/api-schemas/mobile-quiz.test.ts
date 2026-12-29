import { describe, expect, it } from "vitest";

import { scoreSubmission, type QuizKoboIdentityFields, type QuizKoboQuestion } from "@/lib/quizKobo/scoring";

import {
  koboAttemptKey,
  koboParticipants,
  koboPayload,
  koboProblem,
  koboQuestions,
  koboQuestionsFor,
  koboSections,
  koboSubmissionBody,
  koboSubmissionUrl,
  quizStanding,
  resultMessage,
  toQuizQuestion,
} from "./mobile-quiz";

const choices = ["A", "B", "C", "D"].map((name) => ({ name, label: `${name}. Choice` }));
const q = (name: string, code: string, correct: string[], extra: Partial<QuizKoboQuestion> = {}): QuizKoboQuestion => ({
  name,
  label: `Question ${name}`,
  group: `group_${code.toLowerCase()}`,
  groupLabel: `${code} MDA`,
  interventionCode: code,
  type: "select_one",
  choices,
  correct,
  points: 10,
  enabled: true,
  ...extra,
});
const identity: QuizKoboIdentityFields = {
  nameField: "Name_of_Independent_Monitor",
  assessmentField: "assessment_type",
  interventionField: "intervention",
  nameChoices: [
    { name: "amina_bello", label: "Amina Bello" },
    { name: "John Bukhu", label: "John Bukhu" },
  ],
};
const config = {
  identity_fields: identity,
  question_config: [
    q("oncho_q1", "ONCHO", ["B"]),
    q("oncho_q2", "ONCHO", ["C"]),
    q("lf_q1", "LF", []),
    q("Name_of_Independent_Monitor", "ONCHO", ["A"]),
    q("oncho_off", "ONCHO", ["A"], { enabled: false }),
  ],
};
const attempt = { attemptId: "11111111-1111-4111-8111-111111111111", test: "post_test" as const, section: "ONCHO", participant: "Amina Bello", startedAt: "2026-12-29T08:00:00.000Z", now: "2026-12-29T08:10:00.000Z" };

describe("which test an account takes", () => {
  const taken = { score: 8, total: 10, percentage: 80, completedAt: null };
  it("a member takes the test the administrator opened, once", () => {
    expect(quizStanding({ admin: false, open: "post_test", pre: taken, post: null, note: null })).toEqual({ test: "post_test", state: "open" });
    expect(quizStanding({ admin: false, open: "pre_test", pre: taken, post: null, note: null })).toEqual({ test: "pre_test", state: "done" });
  });
  it("a quiz with no test open is closed for members and open for administrators", () => {
    expect(quizStanding({ admin: false, open: null, pre: null, post: null, note: null }).state).toBe("closed");
    expect(quizStanding({ admin: true, open: null, pre: taken, post: null, note: null })).toEqual({ test: "pre_test", state: "open" });
  });
  it("a quiz that cannot be scored here is unavailable to everyone", () => {
    expect(quizStanding({ admin: true, open: "pre_test", pre: null, post: null, note: "kept in Kobo" }).state).toBe("unavailable");
  });
});

describe("the message shown with a score", () => {
  const quiz = { passing_score: 70, pass_message: "Well done {name}: {percentage}% ({score}/{total}) in the {test}", post_fail_message: "Post-test: {passing}% needed" };
  it("uses the message written for this test, then the general one, with the person and score filled in", () => {
    expect(resultMessage(quiz, "pre_test", { score: 8, total: 10, percentage: 80 }, "Amina")).toBe("Well done Amina: 80% (8/10) in the Pre-test");
    expect(resultMessage(quiz, "post_test", { score: 5, total: 10, percentage: 50 }, "Amina")).toBe("Post-test: 70% needed");
  });
  it("falls back to a plain message when the administrator wrote none", () => {
    expect(resultMessage({ passing_score: 70 }, "pre_test", { score: 5, total: 10, percentage: 50 }, "")).toBe("You need 70% to pass. Keep going!");
    expect(resultMessage({ passing_score: 70 }, "pre_test", { score: 9, total: 10, percentage: 90 }, "Amina")).toBe("Congratulations, Amina, you passed!");
  });
});

describe("a KoboToolbox-linked quiz in the app", () => {
  const scored = koboQuestions(config);

  it("asks only scored questions that are switched on, never the name field", () => {
    expect(scored.map((item) => item.name)).toEqual(["oncho_q1", "oncho_q2", "lf_q1"]);
  });

  it("offers only the interventions whose answers are held here", () => {
    expect(koboSections(scored)).toEqual([{ code: "ONCHO", label: "ONCHO MDA", count: 2 }]);
    expect(koboQuestionsFor(scored, "ONCHO").map((item) => item.name)).toEqual(["oncho_q1", "oncho_q2"]);
  });

  it("cannot be taken when every answer is kept in KoboToolbox", () => {
    expect(koboProblem(scored)).toBeNull();
    expect(koboProblem([q("lf_q1", "LF", [])])).toMatch(/kept in KoboToolbox/);
    expect(koboProblem([])).toBe("This quiz has no questions yet.");
  });

  it("never sends a correct answer to the phone", () => {
    const sent = JSON.stringify(scored.map(toQuizQuestion));
    expect(sent).not.toContain("correct");
    expect(toQuizQuestion(scored[0]!)).toEqual({ id: "oncho_q1", text: "Question oncho_q1", section: "ONCHO", kind: "one", options: choices.map((c) => ({ value: c.name, label: c.label })) });
  });

  it("offers the training list's names and finds the account's own", () => {
    expect(koboParticipants(identity, "amina  BELLO")).toEqual({ names: ["Amina Bello", "John Bukhu"], own: "Amina Bello" });
    expect(koboParticipants(identity, "Someone Else").own).toBeNull();
  });

  it("builds the attempt as Kobo delivers one, and the webhook's scorer gives the same result", () => {
    const payload = koboPayload(config, { ...attempt, answers: { oncho_q1: "B", oncho_q2: "A", lf_q1: "A", not_a_question: "Z" } });
    expect(payload).toMatchObject({
      Name_of_Independent_Monitor: "amina_bello",
      assessment_type: "post",
      intervention: "ONCHO",
      "group_oncho/oncho_q1": "B",
      "group_oncho/oncho_q2": "A",
      "meta/instanceID": `uuid:${attempt.attemptId}`,
    });
    expect(Object.keys(payload).some((key) => key.includes("lf_q1") || key.includes("not_a_question"))).toBe(false);
    const result = scoreSubmission(payload, config.question_config, identity);
    expect(result).toMatchObject({ participantName: "Amina Bello", assessmentType: "post", interventionGroup: "ONCHO", score: 10, maxScore: 20, percentage: 50 });
  });

  it("counts an unanswered or invalid answer as asked and missed", () => {
    const payload = koboPayload(config, { ...attempt, answers: { oncho_q1: "B", oncho_q2: "not a choice" } });
    expect(payload["group_oncho/oncho_q2"]).toBe("");
    expect(scoreSubmission(payload, config.question_config, identity)).toMatchObject({ score: 10, maxScore: 20 });
  });

  it("gives Kobo the answers under their groups and none of its own fields", () => {
    const body = koboSubmissionBody("aFormUid", koboPayload(config, { ...attempt, answers: { oncho_q1: "B" } }));
    expect(body).toEqual({
      id: "aFormUid",
      submission: {
        Name_of_Independent_Monitor: "amina_bello",
        assessment_type: "post",
        intervention: "ONCHO",
        group_oncho: { oncho_q1: "B" },
        start: attempt.startedAt,
        end: attempt.now,
        meta: { instanceID: `uuid:${attempt.attemptId}` },
      },
    });
  });

  it("sends only to a public https Kobo address", () => {
    expect(koboSubmissionUrl("https://kf.kobotoolbox.org")).toBe("https://kc.kobotoolbox.org/api/v1/submissions");
    expect(koboSubmissionUrl("https://eu.kobotoolbox.org/")).toBe("https://kc-eu.kobotoolbox.org/api/v1/submissions");
    for (const bad of ["http://kf.kobotoolbox.org", "https://localhost", "https://10.0.0.4", "https://kobo.internal", "not a url"]) expect(koboSubmissionUrl(bad)).toBeNull();
  });

  it("keeps one attempt per member and test, and each attempt of an administrator", () => {
    const base = { userId: "u1", test: "pre_test" as const, attemptId: "a1" };
    expect(koboAttemptKey({ ...base, admin: false })).toBe("app:u1:pre_test");
    expect(koboAttemptKey({ ...base, admin: false, attemptId: "a2" })).toBe("app:u1:pre_test");
    expect(koboAttemptKey({ ...base, admin: true })).toBe("app:a1");
  });
});
