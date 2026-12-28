import { describe, expect, test } from "bun:test";

import type { FormGroup, FormQuestion } from "./logic";
import { answerText, errorsIn, overviewOf, reviewFromPayload, reviewOf } from "./overview";

const q = (over: Partial<FormQuestion> & { id: string }): FormQuestion => ({
  name: null, type: "text", label: over.id, hint: null, required: false, relevant: null, options: [], cascadeParentId: null,
  min: null, max: null, step: null, unit: null, wholeNumber: false, calculation: null, defaultToday: false, ...over,
});
const option = (value: string, label: string) => ({ value, label, parentValue: null });

const groups: FormGroup[] = [
  { id: "g1", label: "Household", relevant: null, questions: [
    q({ id: "name", label: "Head of household", required: true }),
    q({ id: "note", type: "note", label: "Read this aloud" }),
    q({ id: "treated", type: "select_one", label: "Treated?", name: "treated", options: [option("y", "Yes, treated"), option("n", "Not treated")] }),
    q({ id: "why", label: "Why not?", required: true, relevant: "${treated} = 'n'" }),
  ] },
  { id: "g2", label: "Medicines", relevant: "${treated} = 'y'", questions: [q({ id: "tablets", type: "number", label: "Tablets given", unit: "tablets" })] },
];

describe("answers in words", () => {
  test("a choice reads as its label, several as a list", () => {
    const fruit = q({ id: "f", type: "select_multiple", options: [option("a", "Apple"), option("b", "Banana")] });
    expect(answerText(fruit, "a")).toBe("Apple");
    expect(answerText(fruit, ["a", "b"])).toBe("Apple, Banana");
  });
  test("an empty answer has no words, a zero and a No do", () => {
    expect(answerText(q({ id: "t" }), "  ")).toBeNull();
    expect(answerText(q({ id: "t" }), [])).toBeNull();
    expect(answerText(q({ id: "n", type: "number" }), 0)).toBe("0");
    expect(answerText(q({ id: "b" }), false)).toBe("No");
  });
  test("dates, positions and pictures read plainly", () => {
    expect(answerText(q({ id: "d", type: "date" }), "2026-11-02")).toBe("2 Nov 2026");
    expect(answerText(q({ id: "g", type: "geopoint" }), { lat: 12.0022, lng: 8.592, accuracy: 6.4 })).toBe("12.00220, 8.59200 (within 6 m)");
    expect(answerText(q({ id: "p", type: "photo" }), { id: "abc" })).toBe("Picture attached");
  });
});

describe("the form on one screen", () => {
  test("lists only what shows for the answers so far, without notes", () => {
    const shown = overviewOf(groups, { name: "Amina", treated: "y" }, "id");
    expect(shown.map((section) => section.label)).toEqual(["Household", "Medicines"]);
    expect(shown[0]?.rows.map((row) => row.id)).toEqual(["name", "treated"]);
    expect(shown[0]?.answered).toBe(2);
    expect(shown[1]?.rows[0]?.answer).toBeNull();
  });
  test("a hidden section drops out and the follow-up question appears", () => {
    const shown = overviewOf(groups, { treated: "n" }, "id");
    expect(shown.map((section) => section.id)).toEqual(["g1"]);
    expect(shown[0]?.rows.map((row) => row.id)).toEqual(["name", "treated", "why"]);
  });
});

describe("check for errors", () => {
  test("counts every problem in the form and names the first", () => {
    const found = errorsIn(overviewOf(groups, { treated: "n" }, "id"));
    expect(found.count).toBe(2);
    expect(found.first).toEqual({ section: 0, question: "name" });
  });
  test("a problem in a later section is found from anywhere", () => {
    const found = errorsIn(overviewOf(groups, { name: "Amina", treated: "y", tablets: -2 }, "id"));
    expect(found).toEqual({ count: 1, first: { section: 1, question: "tablets" } });
  });
  test("a complete form has none", () => {
    expect(errorsIn(overviewOf(groups, { name: "Amina", treated: "y", tablets: 3 }, "id"))).toEqual({ count: 0, first: null });
  });
});

describe("what is kept to read after sending", () => {
  test("a form keeps its sections, questions and answers in words", () => {
    expect(reviewOf(groups, { name: "Amina", treated: "y", tablets: 3 }, "id")).toEqual([
      { label: "Household", rows: [{ label: "Head of household", answer: "Amina" }, { label: "Treated?", answer: "Yes, treated" }] },
      { label: "Medicines", rows: [{ label: "Tablets given", answer: "3 tablets" }] },
    ]);
  });
  test("a record entry reads from what was sent, without internal references", () => {
    const review = reviewFromPayload({
      projectId: "3cf5b833-9847-4cc6-b352-a232878cbaf9", id: "x", serviceDate: "2026-11-02", notes: "",
      answers: { full_name: "Amina Bello", outcome_note: "Mild", referred: false, facility_id: "f1" },
    });
    expect(review).toEqual([{ label: "What was recorded", rows: [
      { label: "Service date", answer: "2 Nov 2026" }, { label: "Full name", answer: "Amina Bello" }, { label: "Outcome note", answer: "Mild" }, { label: "Referred", answer: "No" },
    ] }]);
  });
  test("an entry with nothing readable keeps nothing", () => {
    expect(reviewFromPayload({ projectId: "p", id: "x" })).toEqual([]);
  });
});
