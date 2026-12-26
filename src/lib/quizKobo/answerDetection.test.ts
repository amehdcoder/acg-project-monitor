import { describe, expect, it } from "vitest";
import { parseKoboForm, mergeImportedKoboQuestions, scoreSubmission } from "./scoring";

const choices = [{ list_name: "options", name: "yes", label: "Yes" }, { list_name: "options", name: "no", label: "No" }];
const question = { name: "q1", type: "select_one options", label: "Question" };
const parse = (row: Record<string, unknown> = question, extra: unknown[] = [], options = choices) => parseKoboForm([row, ...extra], options).questions[0];
describe("Kobo answer detection", () => {
  it("detects explicit answers from each question set", () => {
    const result = parseKoboForm([{ type: "begin_group", name: "a" }, { ...question, correct_answer: "Yes" }, { type: "end_group" }, { type: "begin_group", name: "b" }, { ...question, name: "q2", correct_answer: "no" }], choices);
    expect(result.questions.map((q) => q.correct)).toEqual([["yes"], ["no"]]);
  });
  it("detects a source scoring expression", () => {
    expect(parse(question, [{ type: "calculate", name: "q1_score", calculation: "if(${q1} = 'yes', 10, 0)" }])!.correct).toEqual(["yes"]);
  });
  it("detects a single-choice selected scoring expression, not a partial multiple-choice key", () => {
    const calc = [{ type: "calculate", calculation: "if(selected(${q1}, 'yes'), 10, 0)" }];
    expect(parse(question, calc)!.correct).toEqual(["yes"]);
    expect(parse({ ...question, type: "select_multiple options" }, calc)!.correct).toEqual([]);
  });
  it("does not guess from constraints or unrelated scoring", () => {
    expect(parse({ ...question, constraint: ". = 'yes'" }, [{ type: "calculate", calculation: "if(${q2} = 'yes', 10, 0)" }])!.correct).toEqual([]);
  });
  it("rejects conflicting scoring keys", () => {
    expect(parse(question, ['yes','no'].map((v) => ({ type: "calculate", calculation: `if(\${q1} = '${v}', 10, 0)` })))!.correct).toEqual([]);
  });
  it("supports explicitly marked multiple correct choices", () => {
    expect(parse({ ...question, type: "select_multiple options" }, [], choices.map((c) => ({ ...c, is_correct: true })))!.correct).toEqual(["yes", "no"]);
  });
  it("rejects invalid source options", () => {
    expect(parse({ ...question, correct_answer: "unknown" })!.correct).toEqual([]);
  });
  it("retains a user override on reimport while keeping the detected key available", () => {
    const q = parse({ ...question, correct_answer: "yes" });
    const merged = mergeImportedKoboQuestions([q!], [{ ...q!, correct: ["no"] }])[0];
    expect(merged!.correct).toEqual(["no"]);
    expect(merged!.detectedCorrect).toEqual(["yes"]);
  });
  it("fills a previously blank answer with the detected key", () => {
    const q = parse({ ...question, correct_answer: "yes" });
    expect(mergeImportedKoboQuestions([q!], [{ ...q!, correct: [] }])[0]!.correct).toEqual(["yes"]);
  });
  it("uses the chosen override rather than the source key when scoring", () => {
    const q = { ...parse({ ...question, correct_answer: "yes" })!, correct: ["no"] };
    expect(scoreSubmission({ q1: "no" }, [q], {}).score).toBe(10);
    expect(scoreSubmission({ q1: "yes" }, [q], {}).score).toBe(0);
  });
  it("does not transfer overrides between question sets with the same field name", () => {
    const q = parse({ ...question, correct_answer: "yes" });
    expect(mergeImportedKoboQuestions([{ ...q!, group: "b" }], [{ ...q!, group: "a", correct: ["no"] }])[0]!.correct).toEqual(["yes"]);
  });
  it("does not retain an option removed from the source", () => {
    const q = parse({ ...question, correct_answer: "yes" });
    expect(mergeImportedKoboQuestions([q!], [{ ...q!, correct: ["removed"] }])[0]!.correct).toEqual(["yes"]);
  });
});