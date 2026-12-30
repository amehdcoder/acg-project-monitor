import { describe, expect, it } from "bun:test";

import { evaluate, knowsRule, namesIn, truthy, UnknownRule } from "./xpath";

const answers: Record<string, string> = { Designation: "Independent_Monitor", stipend: "State/HANDS Other", n: "3", day: "2026-12-30", State: "Kano", empty: "" };
const ctx = { get: (name: string) => answers[name] ?? "", now: new Date(2026, 11, 30, 10, 0, 0) };
const yes = (rule: string, extra = {}) => truthy(evaluate(rule, { ...ctx, ...extra }));

describe("Kobo form rules", () => {
  it("compares an answer with a choice, as the checklist's skip rules do", () => {
    expect(yes("${Designation} = 'Independent_Monitor'")).toBe(true);
    expect(yes("${Designation} != 'Independent_Monitor'")).toBe(false);
    expect(yes("${State}='Kano'")).toBe(true);
    expect(yes("${Designation} = 'x' or ${State} = 'Kano'")).toBe(true);
    expect(yes("${Designation} = 'x' and ${State} = 'Kano'")).toBe(false);
  });

  it("reads a multiple choice by its picked values, slashes and all", () => {
    expect(yes("selected(${stipend}, 'State/HANDS')")).toBe(true);
    expect(yes("selected(${stipend}, 'School/Community')")).toBe(false);
    expect(yes("not(selected(${stipend}, 'Other'))")).toBe(false);
    expect(evaluate("count-selected(${stipend})", ctx)).toBe(2);
  });

  it("treats an unanswered question as empty, never as zero", () => {
    expect(yes("${empty} = ''")).toBe(true);
    expect(yes("${empty} > 0")).toBe(false);
    expect(yes("${empty} < 5")).toBe(false);
    expect(yes("${missing} = 'yes'")).toBe(false);
  });

  it("does sums, brackets and comparisons with numbers", () => {
    expect(evaluate("(${n} + 2) * 2 - 1", ctx)).toBe(9);
    expect(evaluate("${n} div 2", ctx)).toBe(1.5);
    expect(evaluate("${n} mod 2", ctx)).toBe(1);
    expect(yes("${n} >= 3 and ${n} < 4")).toBe(true);
    expect(evaluate("if(${n} > 2, 'many', 'few')", ctx)).toBe("many");
    expect(evaluate("concat(${State}, '-', ${n})", ctx)).toBe("Kano-3");
    expect(evaluate("int(7.9)", ctx)).toBe(7);
    expect(evaluate("round(2.456, 2)", ctx)).toBe(2.46);
  });

  it("checks the answer itself in a constraint", () => {
    expect(yes(". >= 0 and . <= 120", { self: "45" })).toBe(true);
    expect(yes(". >= 0 and . <= 120", { self: "130" })).toBe(false);
    expect(yes("regex(., '^[0-9]{11}$')", { self: "08012345678" })).toBe(true);
    expect(yes("string-length(.) > 3", { self: "ab" })).toBe(false);
  });

  it("compares days", () => {
    expect(yes("${day} <= today()")).toBe(true);
    expect(yes("${day} < '2026-12-01'")).toBe(false);
    expect(evaluate("today()", ctx)).toBe("2026-12-30");
  });

  it("reads a word on its own as a column of the choice, for choice filters", () => {
    expect(yes("State=${State}", { bare: (name: string) => (name === "State" ? "Kano" : undefined) })).toBe(true);
    expect(yes("State=${State}", { bare: () => "Jigawa" })).toBe(false);
    // "minimal" written in the required column by mistake is a path to nothing: not required.
    expect(yes("minimal")).toBe(false);
  });

  it("says so when a rule is beyond it, instead of guessing", () => {
    expect(() => evaluate("pulldata('x', 'y', 'z', ${n})", ctx)).toThrow(UnknownRule);
    expect(knowsRule("pulldata('x','y','z',${n})")).toBe(false);
    expect(knowsRule("${a} = 'b' and selected(${c}, 'd')")).toBe(true);
    expect(knowsRule("../a = 'b'")).toBe(false);
    expect(namesIn("${a} = 'b' and selected(${ c }, 'd')")).toEqual(["a", "c"]);
  });
});
