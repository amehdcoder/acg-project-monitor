import { describe, expect, it } from "vitest";

import { countQuestions, hasCustomLayout, isDashboardForm, isFillable, placeOf, toMobileGroups } from "./mobile";

describe("forms offered to the mobile app", () => {
  it("leaves out dashboards that are stored as forms", () => {
    expect(isDashboardForm({ irf_kind: "dashboard" })).toBe(true);
    expect(isDashboardForm({ bloomberg_kind: "dashboard" })).toBe(true);
    expect(isDashboardForm({ seeclear_kind: "form" })).toBe(false);
    expect(isDashboardForm({ requireLocation: true })).toBe(false);
  });

  it("does not open the SARMAAN ACSM checklist, whose choices live in its own web screen", () => {
    expect(hasCustomLayout({ sarmaan_acsm: true })).toBe(true);
    expect(hasCustomLayout({ isMdaChecklist: true })).toBe(false);
    expect(hasCustomLayout({}, "SARMAAN ACSM & MDA Supervision Checklist")).toBe(true);
  });

  it("accepts phone submissions only for ordinary forms with questions", () => {
    const questions = [{ id: "a", type: "text", label: "Name", required: true }];
    expect(isFillable({ name: "Visit", settings: {}, questions })).toBe(true);
    expect(isFillable({ name: "SARMAAN Supervisory Checklist", settings: { sarmaan_supervisory: true }, questions })).toBe(true);
    expect(isFillable({ name: "Visit", settings: {}, questions: [] })).toBe(false);
    for (const key of ["irf_kind", "bloomberg_kind", "seeclear_kind", "acsm_kind", "sbc_kind"]) {
      expect(isFillable({ name: "Tool", settings: { [key]: "dashboard" }, questions })).toBe(false);
      expect(isFillable({ name: "Tool", settings: { [key]: "form" }, questions })).toBe(false);
    }
  });

  it("reads grouped questions with their choices, rules and limits", () => {
    const groups = toMobileGroups([
      {
        id: "g1",
        label: "Stock",
        relevant: "${held} = 'yes'",
        questions: [
          { id: "q1", name: "held", type: "select_one", label: "Held?", required: true, options: [{ id: "o1", label: "Yes", value: "yes" }, "No"] },
          { id: "q2", name: "pct", type: "number", label: "Coverage", required: false, validation: { min: 0, max: 100 }, number: { kind: "integer", unit: "%" } },
          { id: "q3", type: "note", label: "Read this", required: false },
          { id: "q4", name: "lga", type: "select_one", label: "LGA", required: true, cascadeParentId: "q0", options: [{ label: "Fagge", value: "fagge", parentValue: "kano" }] },
        ],
      },
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.relevant).toBe("${held} = 'yes'");
    const [held, pct, , lga] = groups[0]?.questions ?? [];
    expect(held?.options).toEqual([
      { label: "Yes", value: "yes", parentValue: null },
      { label: "No", value: "No", parentValue: null },
    ]);
    expect(pct).toMatchObject({ min: 0, max: 100, wholeNumber: true, unit: "%" });
    expect(lga).toMatchObject({ cascadeParentId: "q0", options: [{ label: "Fagge", value: "fagge", parentValue: "kano" }] });
    // Notes are shown but are not questions to answer.
    expect(countQuestions(groups)).toBe(3);
  });

  it("puts a flat question list into one section and counts no questions for an empty form", () => {
    expect(toMobileGroups([{ id: "a", type: "text", label: "Name", required: true }])[0]?.questions).toHaveLength(1);
    expect(countQuestions(toMobileGroups([]))).toBe(0);
    expect(countQuestions(toMobileGroups(null))).toBe(0);
  });
});

describe("where a beneficiary lives", () => {
  it("drops repeated and missing names", () => {
    expect(placeOf({ village: "Bataiya Central", ward: "Bataiya", lga: "Albasu", state: "Kano" })).toBe("Bataiya Central, Bataiya, Albasu");
    expect(placeOf({ village: "Fagge", ward: "fagge", lga: null, state: "Kano" })).toBe("Fagge, Kano");
    expect(placeOf({ village: null, ward: " ", lga: null, state: null })).toBeNull();
  });
});
