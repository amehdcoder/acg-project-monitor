import { describe, expect, test } from "bun:test";

import { bandOf, cellOwners, iconNames, measure, pageOfGroup, pagesOf, switchIsOn, type FormDesign, type Measure } from "./design";
import type { FormGroup, FormQuestion } from "./logic";

const question = (id: string, extra: Partial<FormQuestion> = {}): FormQuestion => ({ id, name: id, type: "number", label: id, hint: null, required: false, relevant: null, options: [], cascadeParentId: null, min: null, max: null, step: null, unit: null, wholeNumber: true, calculation: null, defaultToday: false, ...extra });
const group = (id: string, questions: FormQuestion[] = []): FormGroup => ({ id, label: id.toUpperCase(), relevant: null, questions });
const design = (steps: FormDesign["steps"]): FormDesign => ({
  header: { from: "#000000", to: "#111111", ink: "#ffffff", accent: "#cccccc", title: "Form" },
  stepper: { kind: "numbered", done: "#0f0", doneInk: "#000", active: "#00f", activeInk: "#fff", idle: "#333", idleInk: "#999" },
  steps,
});

test("register availability matches the web default and explicit yes/no answers", () => {
  for (const value of [undefined, null, "", "yes"]) expect(switchIsOn(value)).toBe(true);
  expect(switchIsOn("no")).toBe(false);
});

describe("the screens a form is filled in over", () => {
  const shown = [group("a"), group("b"), group("c"), group("d")];

  test("a form with no design keeps one section a screen", () => {
    expect(pagesOf(shown, null).map((page) => [page.label, page.groups.map((g) => g.id)])).toEqual([["A", ["a"]], ["B", ["b"]], ["C", ["c"]], ["D", ["d"]]]);
  });

  test("a designed form follows the web's steps, each holding its sections", () => {
    const pages = pagesOf(shown, design([{ label: "Start", groups: ["a"] }, { label: "Middle", groups: ["b", "c"] }, { label: "End", groups: ["d"] }]));
    expect(pages.map((page) => [page.label, page.groups.map((g) => g.id)])).toEqual([["Start", ["a"]], ["Middle", ["b", "c"]], ["End", ["d"]]]);
    expect(pageOfGroup(pages, "c")).toBe(1);
  });

  test("a step whose sections are all hidden is not a screen", () => {
    const pages = pagesOf([group("a"), group("d")], design([{ label: "Start", groups: ["a"] }, { label: "Middle", groups: ["b", "c"] }, { label: "End", groups: ["d"] }]));
    expect(pages.map((page) => page.label)).toEqual(["Start", "End"]);
  });

  test("a section named in no step still gets a screen, so it is never lost", () => {
    const pages = pagesOf(shown, design([{ label: "Start", groups: ["a", "b"] }]));
    expect(pages.map((page) => page.groups.map((g) => g.id))).toEqual([["a", "b"], ["c"], ["d"]]);
  });
});

describe("figures worked out from the answers", () => {
  test("a total adds the numbers typed and takes empty boxes as zero", () => {
    expect(measure({ kind: "sum", ids: ["m", "f", "x"] }, { m: "12", f: 8, x: "" }).value).toBe(20);
  });

  test("a rate is the share of one total in another, and zero while the second is empty", () => {
    const rate: Measure = { kind: "ratio", ids: ["out"], over: ["planned"] };
    expect(measure(rate, { out: "3", planned: "4" })).toMatchObject({ value: 75, percent: true });
    expect(measure(rate, { out: "3" }).value).toBe(0);
  });

  test("a share counts one answer among the questions answered", () => {
    const share: Measure = { kind: "share", value: "Yes", ids: ["a", "b", "c", "d", "e"] };
    expect(measure(share, { a: "Yes", b: "No", c: "Yes" }).value).toBe(67);
    expect(measure(share, {}).value).toBe(0);
  });

  test("a score adds points by answer, by how many were ticked, and leaves out what does not apply", () => {
    const score: Measure = {
      kind: "points",
      terms: [
        { id: "trained", points: { yes: 2 }, max: 2 },
        { id: "activities", steps: [{ from: 1, points: 1 }, { from: 3, points: 2 }], max: 2 },
        { id: "kit", points: { func: 2, nonfunc: 1 }, max: 2, skip: ["na", ""] },
      ],
    };
    expect(measure(score, { trained: "yes", activities: ["a", "b"], kit: "nonfunc" })).toMatchObject({ score: 4, max: 6, value: 67 });
    expect(measure(score, { trained: "no", activities: ["a", "b", "c"], kit: "na" })).toMatchObject({ score: 2, max: 4, value: 50 });
    // Not answered yet: the item that may be skipped is left out, the others count against the score.
    expect(measure(score, {})).toMatchObject({ score: 0, max: 4, value: 0 });
  });

  test("a figure of a kind this version does not know counts as nothing", () => {
    expect(measure({ kind: "__unknown__" }, { a: 5 }).value).toBe(0);
  });

  test("answers are read under the name they are kept by", () => {
    expect(measure({ kind: "sum", ids: ["q1"] }, { first: 7 }, () => "first").value).toBe(7);
  });

  test("a score falls in the highest band it reaches", () => {
    const bands = [{ from: 0, label: "Critical", color: "r" }, { from: 40, label: "Weak", color: "o" }, { from: 60, label: "Fair", color: "y" }, { from: 80, label: "Strong", color: "g" }];
    expect(bandOf(bands, 79)?.label).toBe("Fair");
    expect(bandOf(bands, 80)?.label).toBe("Strong");
    expect(bandOf(bands, 0)?.label).toBe("Critical");
  });
});

describe("drawing helpers", () => {
  test("an icon names its two symbols", () => {
    expect(iconNames("eye|visibility")).toEqual({ ios: "eye", android: "visibility" });
    expect(iconNames(null)).toBeNull();
  });

  test("the boxes of a table are known by the table that draws them", () => {
    const table = question("t", { type: "note", widget: { kind: "table", rows: [{ label: "P1", cells: ["p1_m", "p1_f"] }] } });
    const owners = cellOwners([group("g", [table, question("p1_m"), question("p1_f"), question("other")])]);
    expect(owners.get("p1_m")).toBe("t");
    expect(owners.has("other")).toBe(false);
  });
});
