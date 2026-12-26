import { describe, expect, it } from "vitest";
import { trainingInsights, type TrainingObservation } from "./trainingInsights";
const quizzes = [{ id: "q", title: "Clinical training", passing_score: 80 }, { id: "q2", title: "Other training", passing_score: 60 }];
const row = (key: string, type: string, score: number, day = 1, quiz = "q"): TrainingObservation => ({ quiz_id: quiz, participant_key: key, participant_name: key, assessment_type: type, percentage: score, submitted_at: `2026-12-${String(day).padStart(2, "0")}T12:00:00Z` });
describe("Training decision evidence", () => {
  it("pairs only the same quiz and source-qualified participant identity", () => {
    const s = trainingInsights([row("app:1", "pre_test", 30), row("kobo:1", "post", 90, 2), row("app:1", "post_test", 80, 2, "q2")], quizzes);
    expect(s.pairs).toHaveLength(0); expect(s.participants).toHaveLength(3); expect(s.gain).toBeNull();
  });
  it("uses the latest completed post and latest preceding baseline without counting repeat attempts", () => {
    const s = trainingInsights([row("app:1", "pre_test", 10), row("app:1", "pre_test", 40, 2), row("app:1", "post_test", 90, 3), row("app:1", "post_test", 60, 4)], quizzes);
    expect(s.gain).toBe(20); expect(s.postCount).toBe(1); expect(s.repeats).toBe(2); expect(s.participants[0]!.postPass).toBe(false);
  });
  it("does not pair a baseline taken after the post-test or invent missing zeros", () => {
    const s = trainingInsights([row("kobo:1", "post", 80), row("kobo:1", "pre", 20, 2)], quizzes);
    expect(s.pairs).toHaveLength(0); expect(s.chronology).toBe(1); expect(s.participants[0]!.pre).toBeNull();
  });
  it("classifies equality at each quiz's own threshold and all four pass transitions", () => {
    const s = trainingInsights([row("a", "pre_test", 60), row("a", "post_test", 80, 2), row("b", "pre_test", 80), row("b", "post_test", 90, 2), row("c", "pre_test", 30), row("c", "post_test", 79.99, 2), row("d", "pre_test", 90), row("d", "post_test", 50, 2), row("e", "post_test", 60, 2, "q2")], quizzes);
    expect(s.transitions).toEqual({ newlyPassing: 1, sustained: 1, stillBelow: 1, lostPass: 1 }); expect(s.postPassRate).toBe(60);
  });
  it("separates paired gain from changing cohort means and counts missing follow-ups", () => {
    const s = trainingInsights([row("a", "pre_test", 80), row("a", "post_test", 90, 2), row("b", "pre_test", 10), row("c", "post_test", 100, 2)], quizzes);
    expect(s.pairedPre).toBe(80); expect(s.pairedPost).toBe(90); expect(s.gain).toBe(10); expect(s.coverage).toBe(50); expect(s.actions.some((a) => a.id === "followup")).toBe(true);
  });
  it("excludes invalid scores, unknown phases, missing identity and unfinished results", () => {
    const s = trainingInsights([row("a", "pre_test", 101), row("b", "other", 80), row("", "pre", 20), { ...row("c", "post", 80), submitted_at: "" }], quizzes);
    expect(s.invalid).toBe(4); expect(s.participants).toHaveLength(0);
  });
  it("handles constant gains without inventing an effect size or significance p-value", () => {
    const s = trainingInsights([row("a", "pre", 40), row("a", "post", 60, 2), row("b", "pre", 50), row("b", "post", 70, 2)], quizzes);
    expect(s.gain).toBe(20); expect(s.constantGain).toBe(true); expect(s.effectSize).toBeNull();
  });
  it("keeps items in distinct sets and measures paired misconceptions without using unscored items", () => {
    const items = (correct: boolean) => [{ key: "set1/q", label: "Dose", correct, answer: "B" }, { key: "set2/q", label: "Referral", correct: true }, { key: "unkeyed", label: "Unknown key", correct: null }];
    const s = trainingInsights([{ ...row("a", "pre", 50), items: items(false) }, { ...row("a", "post", 60, 2), items: items(false) }], quizzes);
    expect(s.questionGaps).toHaveLength(2); expect(s.questionGaps[0]!.persistent).toBe(1); expect(s.questionGaps[0]!.commonWrong).toEqual(["B", 1]); expect(s.questionGaps[1]!.postRate).toBe(100);
  });
  it("flags an item only below 70% with at least five post observations", () => {
    const records = Array.from({ length: 5 }, (_, i) => ({ ...row(`person:${i}`, "post", 80), items: [{ key: "dose", label: "Dose", correct: i < 3 }] }));
    expect(trainingInsights(records.slice(0, 4), quizzes).actions.some((a) => a.title === "Revisit: Dose")).toBe(false);
    expect(trainingInsights(records, quizzes).actions.some((a) => a.title === "Revisit: Dose")).toBe(true);
  });
  it("flags post-only evidence without pretending a later baseline can measure training gain", () => {
    const s = trainingInsights([row("a", "post", 90)], quizzes);
    expect(s.actions.find((a) => a.id === "baseline")?.evidence).toContain("1 post-test participants");
    expect(s.gain).toBeNull();
  });
});