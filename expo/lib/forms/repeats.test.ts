import { describe, expect, test } from "bun:test";

import type { FormDesign } from "./design";
import type { FormGroup, FormQuestion } from "./logic";
import { answersToSend, visibleGroups, referenceMap } from "./logic";
import { lastItemOf, numbered, repeatCount, repeatKey, withRepeats } from "./repeats";

const q = (id: string, extra: Partial<FormQuestion> = {}): FormQuestion => ({
  id, name: id, type: "text", label: id, hint: null, required: false, relevant: null, options: [], cascadeParentId: null,
  min: null, max: null, step: null, unit: null, wholeNumber: false, calculation: null, defaultToday: false, ...extra,
} as FormQuestion);
const patient = (n: string): FormGroup => ({ id: `p${n}`, label: `Patient ${n}`, relevant: `\${count} >= ${n}`, questions: [q(`p${n}_name`, { required: true, hint: `For example: Patient ${n}` })] });
const groups: FormGroup[] = [{ id: "start", label: "Start", relevant: null, questions: [q("count", { type: "number" })] }, patient("1"), patient("2"), { id: "end", label: "End", relevant: null, questions: [q("note")] }];
const repeat = { count: "count", template: patient("{n}"), slots: 2, max: 50, add: "Add another patient", remove: "Remove patient {n}" };
const design = { repeats: [repeat], steps: [{ label: "Start", groups: ["start"] }, { label: "Patients", groups: ["p1", "p2"] }, { label: "End", groups: ["end"] }] } as unknown as FormDesign;

describe("sections repeated as many times as a count says", () => {
  test("a number goes wherever the mark is", () => {
    expect(numbered(patient("{n}"), 7)).toEqual(patient("7"));
    expect(numbered(repeat.remove, 3)).toBe("Remove patient 3");
  });

  test("the count is a whole number within what the form carries", () => {
    expect(repeatCount(repeat, {})).toBe(0);
    expect(repeatCount(repeat, { count: "12" })).toBe(12);
    expect(repeatCount(repeat, { count: 3 })).toBe(3);
    expect(repeatCount(repeat, { count: "2.5" })).toBe(0);
    expect(repeatCount(repeat, { count: "900" })).toBe(50);
  });

  test("a form without repeats is left as given", () => {
    const plain = { steps: design.steps } as unknown as FormDesign;
    const same = withRepeats(groups, plain, { count: "9" });
    expect(same.groups).toBe(groups);
    expect(same.design).toBe(plain);
    expect(withRepeats(groups, null, { count: "9" }).groups).toBe(groups);
  });

  test("each item has a screen of its own, under its step's name", () => {
    const own = withRepeats(groups, design, { count: "2" });
    expect(own.groups).toBe(groups);
    expect(own.design.steps.map((step) => step.groups)).toEqual([["start"], ["p1"], ["p2"], ["end"]]);
    expect(own.design.steps.map((step) => step.label)).toEqual(["Start", "Patients", "Patients", "End"]);
    // A step that also holds other sections keeps them on its own screen, ahead of the items.
    const mixed = { ...design, steps: [{ label: "Patients", groups: ["start", "p1", "p2"] }, { label: "End", groups: ["end"] }] } as unknown as FormDesign;
    expect(withRepeats(groups, mixed, {}).design.steps.map((step) => step.groups)).toEqual([["start"], ["p1"], ["p2"], ["end"]]);
  });

  test("more items follow the form's own, in order", () => {
    const grown = withRepeats(groups, design, { count: "5" });
    expect(grown.groups.map((group) => group.id)).toEqual(["start", "p1", "p2", "p3", "p4", "p5", "end"]);
    expect(grown.groups[4]).toEqual(patient("4"));
    expect(grown.design.steps.map((step) => step.groups)).toEqual([["start"], ["p1"], ["p2"], ["p3"], ["p4"], ["p5"], ["end"]]);
    // A section stays the same object from one keystroke to the next.
    expect(withRepeats(groups, design, { count: "6" }).groups[3]).toBe(grown.groups[3]);
    expect(repeatKey(design, { count: "5" })).not.toBe(repeatKey(design, { count: "6" }));
    expect(repeatKey(design, { count: "1" })).toBe(repeatKey(design, { count: "2" }));
  });

  test("an added item is shown, checked and sent like the form's own; one taken off is kept but not sent", () => {
    const answers = { count: "4", p1_name: "A", p4_name: "D" };
    const grown = withRepeats(groups, design, answers).groups;
    expect(visibleGroups(grown, answers, referenceMap(grown, "id")).map((group) => group.id)).toEqual(["start", "p1", "p2", "p3", "p4", "end"]);
    expect(answersToSend(grown, answers, "id")).toMatchObject({ p4_name: "D" });
    const fewer = { ...answers, count: "3" };
    expect(answersToSend(withRepeats(groups, design, fewer).groups, fewer, "id")).not.toHaveProperty("p4_name");
  });

  test("the add and remove buttons sit under the last item entered", () => {
    expect(lastItemOf(design, "p4", { count: "4" })).toMatchObject({ count: 4 });
    expect(lastItemOf(design, "p3", { count: "4" })).toBeNull();
    expect(lastItemOf(design, "p1", {})).toBeNull();
  });
});
