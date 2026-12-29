import { describe, expect, it } from "vitest";

import { countQuestions, hasCustomLayout, isDashboardForm, isFillable, placeOf, toMobileGroups, toMobileTheme } from "./mobile";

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

  it("passes on the form's own answer checks", () => {
    const [day, code] = toMobileGroups([
      { id: "d", type: "date", label: "Visit", validation: { allowFuture: true, minDate: "2026-01-01", maxDate: "today", message: "Pick a day this year" } },
      { id: "c", type: "text", label: "Code", validation: { regex: "^[A-Z]{3}$" }, constraintMessage: "Three capital letters" },
    ])[0]?.questions ?? [];
    expect(day).toMatchObject({ allowFuture: true, minDate: "2026-01-01", maxDate: "today", message: "Pick a day this year" });
    expect(code).toMatchObject({ pattern: "^[A-Z]{3}$", constraintMessage: "Three capital letters", allowFuture: false });
  });

  it("sends a form's own look only when its theme is on", () => {
    expect(toMobileTheme({})).toBeNull();
    expect(toMobileTheme({ theme: { enabled: false, light: { primary: "#ff0000" } } })).toBeNull();
    const theme = toMobileTheme({ theme: { enabled: true, density: "spacious", radius: "0.5rem", light: { primary: "#ff0000", card: "javascript:1" } } });
    expect(theme).toMatchObject({ density: "spacious", radius: 8 });
    expect(theme?.light.primary).toBe("#ff0000");
    // A colour that is not a colour falls back to the standard one.
    expect(theme?.light.card).toBe("#ffffff");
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

import { allowedComponents, caseIdFromScan, looksLikeCaseId, resolveAccess } from "./mobile-records";

describe("records access on the phone", () => {
  it("gives administrators and people not on the team register everything", () => {
    for (const facts of [{ admin: true, permissions: { view_records: false } }, { admin: false, permissions: null }]) {
      expect(resolveAccess({ ...facts, facilityCount: 1 })).toEqual({
        viewRecords: true, register: true, recordService: true, workLists: true, documentFollowUp: true, caseSearch: true, refer: true,
        assessLivelihood: true, verifyLivelihood: true, manageLivelihood: true, registerCdd: true,
      });
    }
  });

  it("gives a listed member only what is ticked", () => {
    const access = resolveAccess({ admin: false, permissions: { view_records: true, record_services: true }, facilityCount: 1 });
    expect(access).toEqual({ viewRecords: true, register: false, recordService: true, workLists: true, documentFollowUp: false, caseSearch: true, refer: true, assessLivelihood: false, verifyLivelihood: false, manageLivelihood: false, registerCdd: false });
  });

  it("hides the pages an administrator hid, and case search without a facility to record at", () => {
    const permissions = { view_records: true, home_visits: true, hidden_views: ["followups", "casesearch"] };
    const access = resolveAccess({ admin: false, permissions, facilityCount: 2 });
    expect(access.workLists).toBe(false);
    expect(access.caseSearch).toBe(false);
    expect(access.documentFollowUp).toBe(true);
    expect(resolveAccess({ admin: false, permissions: null, facilityCount: 0 }).caseSearch).toBe(false);
  });

  it("lets facility staff register people only when they manage a facility", () => {
    expect(resolveAccess({ admin: false, permissions: null, facilityCount: 1, facilityStaff: true, managedFacilityCount: 0 }).register).toBe(false);
    expect(resolveAccess({ admin: false, permissions: null, facilityCount: 1, facilityStaff: true, managedFacilityCount: 1 }).register).toBe(true);
    expect(resolveAccess({ admin: false, permissions: null, facilityCount: 0 }).register).toBe(true);
  });

  it("limits a member to their programme areas only when some are named", () => {
    expect(allowedComponents({ admin: false, permissions: { components: ["ntd"] } })).toEqual(["ntd"]);
    expect(allowedComponents({ admin: false, permissions: { components: [] } })).toBeNull();
    expect(allowedComponents({ admin: true, permissions: { components: ["ntd"] } })).toBeNull();
  });
});

describe("referrals and patient cards on the phone", () => {
  it("lets only people who may record services make a referral", () => {
    expect(resolveAccess({ admin: false, permissions: { view_records: true }, facilityCount: 1 }).refer).toBe(false);
    expect(resolveAccess({ admin: false, permissions: { record_services: true }, facilityCount: 1 }).refer).toBe(true);
  });

  it("reads the case number from a scanned card link, a barcode or typed text", () => {
    expect(caseIdFromScan("https://www.amehnities.org/cases?case=CiS2-EEHK-20260101-0000001")).toBe("CiS2-EEHK-20260101-0000001");
    expect(caseIdFromScan("https://x.org/cases?tab=1&case=AB%2F12")).toBe("AB/12");
    expect(caseIdFromScan(" CiS2-EEHK-1 ")).toBe("CiS2-EEHK-1");
  });

  it("refuses text that cannot be a case number", () => {
    expect(looksLikeCaseId("CiS2-EEHK-20260101-0000001")).toBe(true);
    expect(looksLikeCaseId("%")).toBe(false);
    expect(looksLikeCaseId("a,b)")).toBe(false);
    expect(looksLikeCaseId("")).toBe(false);
  });
});
