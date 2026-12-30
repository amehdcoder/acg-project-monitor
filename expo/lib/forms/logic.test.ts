import { describe, expect, test } from "bun:test";

import { answersToSend, calculate, mustAnswer, optionsFor, problemWith, problemsIn, referenceMap, visibleQuestions, type FormGroup, type FormQuestion, plainText } from "./logic";
import { evaluateRelevant } from "./skipLogic";

const q = (over: Partial<FormQuestion> & { id: string }): FormQuestion => ({
  name: null, type: "text", label: over.id, hint: null, required: false, relevant: null, options: [], cascadeParentId: null,
  min: null, max: null, step: null, unit: null, wholeNumber: false, calculation: null, defaultToday: false, ...over,
});

describe("which questions show", () => {
  const map = { dialogue_held: "q1", q1: "q1", serious_aes: "q2", q2: "q2" };
  test("a follow-up shows only for the answer its rule names", () => {
    expect(evaluateRelevant("${dialogue_held} = 'yes'", { q1: "yes" }, map)).toBe(true);
    expect(evaluateRelevant("${dialogue_held} = 'yes'", { q1: "no" }, map)).toBe(false);
    expect(evaluateRelevant("${dialogue_held} = 'yes'", {}, map)).toBe(false);
  });
  test("a choice value with spaces and a comma still matches", () => {
    const rule = "${q1} = 'yes' or ${q1} = 'yes, but unavailable for interview'";
    expect(evaluateRelevant(rule, { q1: "yes, but unavailable for interview" }, map)).toBe(true);
    expect(evaluateRelevant(rule, { q1: "no" }, map)).toBe(false);
  });
  test("a number rule needs an answer above the bound", () => {
    expect(evaluateRelevant("${serious_aes} > 0", { q2: 2 }, map)).toBe(true);
    expect(evaluateRelevant("${serious_aes} > 0", { q2: 0 }, map)).toBe(false);
    expect(evaluateRelevant("${serious_aes} > 0", {}, map)).toBe(false);
  });
  test("multiple-choice answers match by membership", () => {
    expect(evaluateRelevant("selected(${q1}, 'b')", { q1: ["a", "b"] }, map)).toBe(true);
    expect(evaluateRelevant("not(selected(${q1}, 'b'))", { q1: ["a", "b"] }, map)).toBe(false);
  });
});

describe("what blocks sending", () => {
  test("a required answer is asked for in the web form's words", () => {
    expect(problemWith(q({ id: "a", required: true }), "")).toBe("This field is required");
    expect(problemWith(q({ id: "a", type: "select_multiple", required: true }), [])).toBe("Please select at least one option");
    expect(problemWith(q({ id: "a", required: true, constraintMessage: "Give the village name" }), "")).toBe("Give the village name");
    expect(problemWith(q({ id: "a" }), "")).toBeNull();
  });
  test("numbers respect their limits", () => {
    const pct = q({ id: "p", type: "number", min: 0, max: 100, wholeNumber: true });
    expect(problemWith(pct, "101")).toBe("Value must be at most 100");
    expect(problemWith(pct, "-1")).toBe("Value must be at least 0");
    expect(problemWith(pct, "4.5")).toBe("Enter a whole number");
    expect(problemWith(pct, "abc")).toBe("Enter a number");
    expect(problemWith(pct, "100")).toBeNull();
  });
  test("a number cannot be negative unless the form sets a lowest value below zero", () => {
    expect(problemWith(q({ id: "n", type: "number", label: "<b>Doses</b>" }), "-3")).toBe("Doses cannot be negative");
    expect(problemWith(q({ id: "n", type: "number" }), "0")).toBeNull();
    expect(problemWith(q({ id: "t", type: "number", min: -40 }), "-12")).toBeNull();
    expect(problemWith(q({ id: "t", type: "number", min: -40 }), "-41")).toBe("Value must be at least -40");
  });
  test("a date cannot be in the future unless the form allows it", () => {
    const now = new Date(2026, 11, 28, 9, 0);
    const visit = q({ id: "d", type: "date", label: "Visit date" });
    expect(problemWith(visit, "2026-12-29", now)).toBe("Visit date cannot be in the future");
    expect(problemWith(visit, "2026-12-28", now)).toBeNull();
    expect(problemWith({ ...visit, allowFuture: true }, "2027-03-01", now)).toBeNull();
  });
  test("a form's earliest and latest days are kept, with its own wording", () => {
    const now = new Date(2026, 11, 28, 9, 0);
    const due = q({ id: "d", type: "date", label: "Due", minDate: "today", maxDate: "2027-01-31" });
    expect(problemWith(due, "2026-12-27", now)).toBe("Due cannot be in the past");
    expect(problemWith(due, "2027-01-15", now)).toBeNull();
    expect(problemWith(due, "2027-02-01", now)).toBe("Due cannot be in the future");
    expect(problemWith({ ...due, message: "Pick a day in January" }, "2027-02-01", now)).toBe("Pick a day in January");
  });
  test("a form's own format rule is checked, and a risky rule never blocks", () => {
    const code = q({ id: "c", label: "Code", pattern: "^[A-Z]{3}$" });
    expect(problemWith(code, "ABC")).toBeNull();
    expect(problemWith(code, "abc")).toBe("Code has an invalid format");
    expect(problemWith({ ...code, constraintMessage: "Three capital letters" }, "abc")).toBe("Three capital letters");
    expect(problemWith(q({ id: "c", pattern: "(a+)+$" }), "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaab")).toBeNull();
    expect(problemWith(q({ id: "c", pattern: "[" }), "x")).toBeNull();
  });
  test("a required signature must be drawn, and a file the phone cannot capture never blocks sending", () => {
    expect(problemWith(q({ id: "s", type: "signature", required: true }), undefined)).toBe("This field is required");
    expect(problemWith(q({ id: "s", type: "signature", required: true }), "data:image/svg+xml;utf8,x")).toBeNull();
    expect(problemWith(q({ id: "f", type: "file", required: true }), undefined)).toBeNull();
  });
  test("a hidden required question is not asked for", () => {
    const group: FormGroup = { id: "g", label: "G", relevant: null, questions: [
      q({ id: "a", name: "held", type: "select_one" }),
      q({ id: "b", required: true, relevant: "${held} = 'yes'" }),
    ] };
    const map = referenceMap([group], "id");
    expect(problemsIn(group, { a: "no" }, map, "id")).toEqual({});
    expect(problemsIn(group, { a: "yes" }, map, "id")).toEqual({ b: "This field is required" });
    expect(visibleQuestions(group, { a: "no" }, map).map((x) => x.id)).toEqual(["a"]);
  });
});

describe("calculated answers", () => {
  const map = { received: "r", used: "u", loss: "l" };
  test("stock balance is received minus used minus loss", () => {
    expect(calculate("${received} - ${used} - ${loss}", { r: "100", u: 60, l: "5" }, map)).toBe(35);
  });
  test("an unanswered part counts as zero and code is never run", () => {
    expect(calculate("${received} - ${used}", { r: 10 }, map)).toBe(10);
    expect(calculate("alert(1)", {}, map)).toBeNull();
  });
});

describe("answers that are sent", () => {
  const groups: FormGroup[] = [{ id: "g", label: "G", relevant: null, questions: [
    q({ id: "a", name: "held" }),
    q({ id: "b", name: "detail", relevant: "${held} = 'yes'" }),
    q({ id: "r", name: "received", type: "number" }),
    q({ id: "u", name: "used", type: "number" }),
    q({ id: "bal", name: "balance", type: "calculate", calculation: "${received} - ${used}" }),
  ] }];
  test("answers hidden by a later change are dropped and balances filled in", () => {
    expect(answersToSend(groups, { a: "no", b: "stale", r: 9, u: 4 }, "id")).toEqual({ a: "no", r: 9, u: 4, bal: 5 });
  });
  test("typed figures are sent as numbers", () => {
    expect(answersToSend(groups, { a: "no", r: "100", u: "4,5" }, "id")).toEqual({ a: "no", r: 100, u: 4.5, bal: 95.5 });
  });
  test("record answers are keyed by question name", () => {
    expect(answersToSend(groups, { held: "yes", detail: "x" }, "name")).toEqual({ held: "yes", detail: "x", balance: 0 });
  });
});

test("a cascading choice offers only its parent's options", () => {
  const lga = q({ id: "lga", type: "select_one", cascadeParentId: "state", options: [
    { label: "Fagge", value: "fagge", parentValue: "kano" }, { label: "Dutse", value: "dutse", parentValue: "jigawa" },
  ] });
  expect(optionsFor(lga, { state: "kano" }, (id) => id).map((o) => o.value)).toEqual(["fagge"]);
  expect(optionsFor(lga, {}, (id) => id)).toEqual([]);
});

test("markup in a form's text is shown as plain words", () => {
  expect(plainText("<strong>Team & Contacts</strong>")).toBe("Team & Contacts");
  expect(plainText("Line one<br/>Line two &amp; three")).toBe("Line one\nLine two & three");
});

describe("GPS answers", () => {
  test("a GPS question must be captured even when the form marks it optional", () => {
    expect(problemWith(q({ id: "g", type: "geopoint", required: false }), undefined)).toBe("Capture the GPS location");
    expect(problemWith(q({ id: "g", type: "geopoint", required: false }), { lat: 12.0, lng: 8.5, accuracy: 5 })).toBeNull();
    expect(mustAnswer(q({ id: "g", type: "geopoint" }))).toBe(true);
    expect(mustAnswer(q({ id: "t", type: "text" }))).toBe(false);
  });
  test("a hidden GPS question is not asked for", () => {
    const group = { id: "g", label: "G", relevant: null, questions: [q({ id: "place" }), q({ id: "gps", type: "geopoint", relevant: "${place}" })] } as FormGroup;
    const map = referenceMap([group], "id");
    expect(problemsIn(group, {}, map, "id")).toEqual({});
    expect(problemsIn(group, { place: "Kofar Fada" }, map, "id")).toEqual({ gps: "Capture the GPS location" });
  });
});
