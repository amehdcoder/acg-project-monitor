import { describe, expect, test } from "bun:test";

import { answeredCount, answersToSend, clock, countUp, firstUnanswered, gain, matchingProgress, questionsFor, secondsLeft, standing, toggleChoice, type QuizProgress } from "./quiz-core";

const questions = [
  { id: "everyone", section: null },
  { id: "oncho_q1", section: "ONCHO" },
  { id: "lf_q1", section: "LF" },
];

describe("taking a quiz", () => {
  const saved: QuizProgress = { attemptId: "original-attempt", startedAt: "2026-12-29T08:00:00.000Z", test: "pre_test", answers: { everyone: "A" }, at: 1, participant: "Joseph", section: "ONCHO" };

  test("an unfinished pre-test never resumes as the newly opened post-test", () => {
    expect(matchingProgress(saved, "post_test")).toBeNull();
    expect(matchingProgress(saved, "post_test", "ONCHO")).toBeNull();
    expect(matchingProgress(null, "post_test")).toBeNull();
    expect(saved.test).toBe("pre_test");
  });

  test("the current test resumes with its original attempt, clock and answers", () => {
    expect(matchingProgress(saved, "pre_test", "ONCHO")).toBe(saved);
    const post: QuizProgress = { ...saved, test: "post_test" };
    expect(matchingProgress(post, "post_test", "ONCHO")).toBe(post);
    expect(matchingProgress(saved, "pre_test", "LF")).toBeNull();
  });

  test("a person is asked their own part of the quiz and what is asked of everyone", () => {
    expect(questionsFor(questions, "ONCHO").map((q) => q.id)).toEqual(["everyone", "oncho_q1"]);
    expect(questionsFor(questions, null).map((q) => q.id)).toEqual(["everyone"]);
  });

  test("only answered questions count, and the first one waiting is found", () => {
    const answers = { everyone: "A", oncho_q1: "  " };
    const mine = questionsFor(questions, "ONCHO");
    expect(answeredCount(mine, answers)).toBe(1);
    expect(firstUnanswered(mine, answers)).toBe(1);
    expect(firstUnanswered(mine, { everyone: "A", oncho_q1: "B" })).toBe(-1);
  });

  test("answers from another part of the quiz are never sent", () => {
    expect(answersToSend(questionsFor(questions, "ONCHO"), { everyone: "A", oncho_q1: "B", lf_q1: "C" })).toEqual({ everyone: "A", oncho_q1: "B" });
  });

  test("a question that takes several keeps its choices separated by spaces", () => {
    expect(toggleChoice("", "A")).toBe("A");
    expect(toggleChoice("A", "C")).toBe("A C");
    expect(toggleChoice("A C", "A")).toBe("C");
  });
});

describe("a timed quiz", () => {
  const started = "2026-12-29T08:00:00.000Z";
  const at = (minutes: number, seconds = 0) => new Date(started).getTime() + minutes * 60_000 + seconds * 1000;

  test("counts down from the moment it was started, and never below zero", () => {
    expect(secondsLeft(started, 20, at(0))).toBe(1200);
    expect(secondsLeft(started, 20, at(7, 26))).toBe(754);
    expect(secondsLeft(started, 20, at(25))).toBe(0);
  });

  test("a quiz without a time limit has no clock", () => {
    expect(secondsLeft(started, null, at(5))).toBeNull();
    expect(secondsLeft(started, 0, at(5))).toBeNull();
  });

  test("the clock reads minutes and seconds", () => {
    expect(clock(754)).toBe("12:34");
    expect(clock(5)).toBe("0:05");
  });
});

describe("the result", () => {
  test("improvement is shown only when both tests were taken and the score rose", () => {
    expect(gain({ percentage: 52 }, { percentage: 84 })).toBe(32);
    expect(gain({ percentage: 84 }, { percentage: 80 })).toBeNull();
    expect(gain(null, { percentage: 84 })).toBeNull();
  });

  test("the score counts up to exactly the score earned", () => {
    expect(countUp(84, 0)).toBe(0);
    expect(countUp(84, 1)).toBe(84);
    expect(countUp(84, 3)).toBe(84);
    expect(countUp(84, 0.5)).toBeGreaterThan(42);
  });

  test("the list says which test is open, what was scored, or why a quiz cannot be taken", () => {
    const base = { kind: "app" as const, pre: { percentage: 83.6 }, post: null };
    expect(standing({ ...base, state: "open", test: "post_test" }).label).toBe("Post-test open");
    expect(standing({ ...base, state: "done", test: "pre_test" }).label).toBe("Pre-test done: 84%");
    expect(standing({ ...base, state: "closed", test: "pre_test" }).label).toBe("Closed");
    expect(standing({ ...base, kind: "kobo", state: "unavailable", test: "pre_test" }).label).toBe("In KoboToolbox only");
  });
});

describe("the training shown at the end of a test", () => {
  test("counts whole numbers up and ends on the server's own text", async () => {
    const { countUp, trainingValue } = await import("./quiz-core");
    expect(trainingValue({ kind: "count", value: 1200, valueText: "1,200" }, 0, countUp)).toBe("0");
    expect(trainingValue({ kind: "count", value: 1200, valueText: "1,200" }, 1, countUp)).toBe("1,200");
    expect(trainingValue({ kind: "percent", value: 80, valueText: "80%" }, 0.5, countUp)).toMatch(/^\d+%$/);
  });
  test("never invents a number for points, part values, missing values or a qualitative indicator", async () => {
    const { countUp, trainingValue } = await import("./quiz-core");
    expect(trainingValue({ kind: "points", value: 24, valueText: "+24 pts" }, 0.3, countUp)).toBe("+24 pts");
    expect(trainingValue({ kind: "percent", value: 66.7, valueText: "66.7%" }, 0.3, countUp)).toBe("66.7%");
    expect(trainingValue({ kind: "percent", value: null, valueText: "—" }, 0.3, countUp)).toBe("—");
    expect(trainingValue({ kind: "narrative", value: null, valueText: "" }, 0.3, countUp)).toBe("");
    expect(trainingValue({ kind: "__unknown__", value: 5, valueText: "5 of 9" }, 0.3, countUp)).toBe("5 of 9");
  });
  test("says how many people the result rests on", async () => {
    const { trainingFooter } = await import("./quiz-core");
    expect(trainingFooter(1, null)).toBe("Based on 1 person so far");
    expect(trainingFooter(1500, "today at 9:14")).toBe("Based on 1,500 people so far · Last result today at 9:14");
  });
});
