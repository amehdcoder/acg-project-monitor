import { describe, expect, it } from "bun:test";

import { caseProblem, daysUntil, dueLine, followUpProblem } from "./records-core";

describe("follow-up dates", () => {
  it("counts whole days to a visit, negative once missed", () => {
    expect(daysUntil("2026-12-27", "2026-12-27")).toBe(0);
    expect(daysUntil("2027-01-03", "2026-12-27")).toBe(7);
    expect(daysUntil("2026-11-29", "2026-12-27")).toBe(-28);
    expect(daysUntil(null, "2026-12-27")).toBeNull();
  });

  it("says a visit date the way people do", () => {
    expect(dueLine("2026-12-27", "2026-12-27")).toBe("Due today");
    expect(dueLine("2026-12-30", "2026-12-27")).toBe("Due in 3 days");
    expect(dueLine("2026-12-15", "2026-12-27")).toBe("Missed 12 days ago");
  });
});

describe("what a follow-up needs before it is saved", () => {
  const good = { visitedOn: "2026-12-27", outcome: "seen_rebooked", visitorRole: "chew", nextAppointment: "2027-01-10" };
  it("accepts a complete follow-up", () => expect(followUpProblem(good, "2026-12-27")).toBeNull());
  it("refuses a visit in the future", () => expect(followUpProblem({ ...good, visitedOn: "2026-12-28" }, "2026-12-27")).toMatch(/future/));
  it("refuses a next appointment before the visit", () => expect(followUpProblem({ ...good, nextAppointment: "2026-12-20" }, "2026-12-27")).toMatch(/before the visit/));
  it("needs an outcome and who visited", () => {
    expect(followUpProblem({ ...good, outcome: "" }, "2026-12-27")).toMatch(/what happened/);
    expect(followUpProblem({ ...good, visitorRole: "" }, "2026-12-27")).toMatch(/who made/);
  });
});

describe("what a potential case needs before it is saved", () => {
  const good = { facilityId: "f", fullName: "Amina Bello", condition: "lymphoedema", age: "42", searchDate: "2026-12-27" };
  it("accepts a complete case", () => expect(caseProblem(good, "2026-12-27")).toBeNull());
  it("needs a facility, a name and a condition", () => {
    expect(caseProblem({ ...good, facilityId: "" }, "2026-12-27")).toMatch(/facility/);
    expect(caseProblem({ ...good, fullName: "  " }, "2026-12-27")).toMatch(/name/);
    expect(caseProblem({ ...good, condition: "" }, "2026-12-27")).toMatch(/condition/);
  });
  it("refuses an age that is not whole years", () => expect(caseProblem({ ...good, age: "4.5" }, "2026-12-27")).toMatch(/age/));
});

import { caseIdFromScan, referralProblem } from "./records-core";

describe("referrals and patient cards", () => {
  it("asks for the facility and refuses a future date", () => {
    expect(referralProblem({ toFacilityId: "", urgency: "routine", referralDate: "2026-12-27", area: "", areaRequired: false }, "2026-12-27")).toBe("Choose the facility the person is referred to.");
    expect(referralProblem({ toFacilityId: "f", urgency: "routine", referralDate: "2026-12-28", area: "", areaRequired: false }, "2026-12-27")).toBe("The referral date cannot be in the future.");
    expect(referralProblem({ toFacilityId: "f", urgency: "routine", referralDate: "2026-12-27", area: "", areaRequired: false }, "2026-12-27")).toBeNull();
    expect(referralProblem({ toFacilityId: "f", urgency: "routine", referralDate: "2026-12-27", area: "", areaRequired: true }, "2026-12-27")).toBe("Choose the programme area this referral is for.");
  });

  it("reads the case number from a card link or plain text", () => {
    expect(caseIdFromScan("https://www.amehnities.org/cases?case=CiS2-EEHK-20260101-0000001")).toBe("CiS2-EEHK-20260101-0000001");
    expect(caseIdFromScan("  CiS2-EEHK-1 ")).toBe("CiS2-EEHK-1");
  });
});
