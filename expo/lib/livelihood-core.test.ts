import { describe, expect, it } from "bun:test";

import { answeredFields, scoreObservation, suggestedFinding, verificationProblem } from "./livelihood-core";

const fields = [
  { name: "shelter", options: [{ value: "none", weight: 1 }, { value: "good", weight: 0 }] },
  { name: "food", options: [{ value: "nothing", weight: 1 }, { value: "week", weight: 0.3 }] },
];

describe("home verification", () => {
  it("scores what was seen from the mean and the worst observation", () => {
    expect(scoreObservation(fields, {})).toEqual({ score: 0, answered: 0 });
    expect(scoreObservation(fields, { shelter: "none", food: "nothing" })).toEqual({ score: 100, answered: 2 });
    // mean 0.15 × 0.7 + worst 0.3 × 0.3 = 0.195
    expect(scoreObservation(fields, { shelter: "good", food: "week" })).toEqual({ score: 20, answered: 2 });
    expect(scoreObservation(fields, { shelter: "unknown" })).toEqual({ score: 0, answered: 0 });
  });

  it("suggests worse or better only when the home is ten points off the expected score", () => {
    expect(suggestedFinding({ score: 70, answered: 5 }, 60)).toBe("worse");
    expect(suggestedFinding({ score: 50, answered: 5 }, 60)).toBe("better");
    expect(suggestedFinding({ score: 65, answered: 5 }, 60)).toBe("confirmed");
    expect(suggestedFinding({ score: 0, answered: 0 }, 60)).toBe("confirmed");
  });

  it("needs five observations when the home was seen, and none when the person was not found", () => {
    const base = { visitDate: "2026-12-20", verifierRole: "cdd", verifierName: "Musa Ali", recommendation: "enrol", minObservations: 5 };
    expect(verificationProblem({ ...base, finding: "confirmed", answered: 4 }, "2026-12-27")).toBe("Record at least 5 things you saw before saving.");
    expect(verificationProblem({ ...base, finding: "confirmed", answered: 5 }, "2026-12-27")).toBeNull();
    expect(verificationProblem({ ...base, finding: "not_found", answered: 0 }, "2026-12-27")).toBeNull();
    expect(verificationProblem({ ...base, finding: "confirmed", answered: 5, visitDate: "2026-12-28" }, "2026-12-27")).toBe("The visit date cannot be in the future.");
    expect(verificationProblem({ ...base, finding: "confirmed", answered: 5, verifierRole: "" }, "2026-12-27")).toBe("Choose who made the visit.");
    expect(verificationProblem({ ...base, finding: "confirmed", answered: 5, verifierName: " " }, "2026-12-27")).toBe("Enter the name of the person who visited.");
  });
});

describe("vulnerability assessment", () => {
  it("counts answered questions", () => {
    const sections = [{ fields: [{ name: "a" }, { name: "b" }] }, { fields: [{ name: "c" }] }];
    expect(answeredFields(sections, { a: "x", b: " ", extra: "y" })).toEqual({ answered: 1, total: 3 });
  });
});
