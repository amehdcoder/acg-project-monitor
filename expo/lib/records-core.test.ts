import { describe, expect, it } from "bun:test";

import { caseProblem, daysUntil, dueLine, followUpProblem, locationProblem, serviceProblem, withEssentials } from "./records-core";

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
  const good = { visitedOn: "2026-12-27", outcome: "seen_rebooked", visitorRole: "chew", visitorName: "Musa Ali", actionTaken: "Dressing changed", nextAppointment: "2027-01-10" };
  it("accepts a complete follow-up", () => expect(followUpProblem(good, "2026-12-27")).toBeNull());
  it("refuses a visit in the future", () => expect(followUpProblem({ ...good, visitedOn: "2026-12-28" }, "2026-12-27")).toMatch(/future/));
  it("refuses a next appointment before the visit", () => expect(followUpProblem({ ...good, nextAppointment: "2026-12-20" }, "2026-12-27")).toMatch(/before the visit/));
  it("needs an outcome and who visited", () => {
    expect(followUpProblem({ ...good, outcome: "" }, "2026-12-27")).toMatch(/what happened/);
    expect(followUpProblem({ ...good, visitorRole: "" }, "2026-12-27")).toMatch(/who made/);
  });
  it("needs the visitor's name", () => expect(followUpProblem({ ...good, visitorName: " " }, "2026-12-27")).toMatch(/name of the person/));
  it("needs the action taken when the person was seen, not when they were not found", () => {
    expect(followUpProblem({ ...good, actionTaken: "" }, "2026-12-27")).toMatch(/action taken/);
    expect(followUpProblem({ ...good, outcome: "not_found", actionTaken: "", nextAppointment: null }, "2026-12-27")).toBeNull();
  });
});

describe("what a potential case needs before it is saved", () => {
  const good = { facilityId: "f", fullName: "Amina Bello", sex: "Female", condition: "lymphoedema", age: "42", community: "Gwale", searchDate: "2026-12-27" };
  it("accepts a complete case", () => expect(caseProblem(good, "2026-12-27")).toBeNull());
  it("needs a facility, a name and a condition", () => {
    expect(caseProblem({ ...good, facilityId: "" }, "2026-12-27")).toMatch(/facility/);
    expect(caseProblem({ ...good, fullName: "  " }, "2026-12-27")).toMatch(/name/);
    expect(caseProblem({ ...good, condition: "" }, "2026-12-27")).toMatch(/condition/);
  });
  it("needs the sex, the age and the community", () => {
    expect(caseProblem({ ...good, sex: "" }, "2026-12-27")).toMatch(/sex/);
    expect(caseProblem({ ...good, age: "" }, "2026-12-27")).toMatch(/age/);
    expect(caseProblem({ ...good, community: " " }, "2026-12-27")).toMatch(/community/);
  });
  it("refuses an age that is not whole years", () => expect(caseProblem({ ...good, age: "4.5" }, "2026-12-27")).toMatch(/age/));
});

import { caseIdFromScan, referralProblem } from "./records-core";

describe("referrals and patient cards", () => {
  it("asks for the facility and refuses a future date", () => {
    expect(referralProblem({ toFacilityId: "", urgency: "routine", referralDate: "2026-12-27", area: "", areaRequired: false, clinicalSummary: "Swelling for 3 years" }, "2026-12-27")).toBe("Choose the facility the person is referred to.");
    expect(referralProblem({ toFacilityId: "f", urgency: "routine", referralDate: "2026-12-28", area: "", areaRequired: false, clinicalSummary: "Swelling for 3 years" }, "2026-12-27")).toBe("The referral date cannot be in the future.");
    expect(referralProblem({ toFacilityId: "f", urgency: "routine", referralDate: "2026-12-27", area: "", areaRequired: false, clinicalSummary: "Swelling for 3 years" }, "2026-12-27")).toBeNull();
    expect(referralProblem({ toFacilityId: "f", urgency: "routine", referralDate: "2026-12-27", area: "", areaRequired: true, clinicalSummary: "Swelling for 3 years" }, "2026-12-27")).toBe("Choose the programme area this referral is for.");
  });

  it("needs a clinical summary", () => {
    expect(referralProblem({ toFacilityId: "f", urgency: "routine", referralDate: "2026-12-27", area: "", areaRequired: false, clinicalSummary: "  " }, "2026-12-27")).toBe("Enter a clinical summary for the receiving facility.");
  });

  it("reads the case number from a card link or plain text", () => {
    expect(caseIdFromScan("https://www.amehnities.org/cases?case=CiS2-EEHK-20260101-0000001")).toBe("CiS2-EEHK-20260101-0000001");
    expect(caseIdFromScan("  CiS2-EEHK-1 ")).toBe("CiS2-EEHK-1");
  });
});

describe("mandatory answers on services and registration", () => {
  it("needs a result and refuses a future service date", () => {
    expect(serviceProblem({ serviceDate: "2026-12-27", result: "Surgery done" }, "2026-12-27")).toBeNull();
    expect(serviceProblem({ serviceDate: "2026-12-27", result: " " }, "2026-12-27")).toMatch(/result or outcome/);
    expect(serviceProblem({ serviceDate: "2026-12-28", result: "Surgery done" }, "2026-12-27")).toMatch(/future/);
  });
  it("makes the essential registration questions mandatory and leaves the others as set up", () => {
    const asked = withEssentials([
      { name: "full_name", required: false },
      { name: "gender", required: false },
      { name: "consent_obtained", required: false },
      { name: "lga", required: false },
      { name: "phone", required: false },
      { name: "occupation", required: true },
      { name: null, required: false },
    ]);
    expect(asked.map((question) => question.required)).toEqual([true, true, true, true, false, true, false]);
  });
});

import { cddProblem, facilityPlaces } from "./records-core";

describe("registering a CDD", () => {
  const good = { facilityId: "f", fullName: "Musa Ibrahim", phone: "", trainingStatus: "trained", trainedOn: null };
  it("needs the name and the facility, as the web form does", () => {
    expect(cddProblem(good, "2026-12-29")).toBeNull();
    expect(cddProblem({ ...good, facilityId: "" }, "2026-12-29")).toMatch(/facility/);
    expect(cddProblem({ ...good, fullName: "  " }, "2026-12-29")).toMatch(/name/);
  });
  it("refuses a date trained in the future and a phone number with letters", () => {
    expect(cddProblem({ ...good, trainedOn: "2026-12-30" }, "2026-12-29")).toMatch(/future/);
    expect(cddProblem({ ...good, trainedOn: "2026-12-29" }, "2026-12-29")).toBeNull();
    expect(cddProblem({ ...good, phone: "call me" }, "2026-12-29")).toMatch(/phone/);
    expect(cddProblem({ ...good, phone: "0803 123 4567" }, "2026-12-29")).toBeNull();
  });
  it("fills only the blank place levels from the facility", () => {
    const facility = { state: "Kano", lga: "Dala", ward: "Gwammaja" };
    expect(facilityPlaces(facility, { state: "", lga: "", ward: "" })).toEqual({ state: "Kano", lga: "Dala", ward: "Gwammaja" });
    expect(facilityPlaces(facility, { state: "Kano", lga: "Gwale", ward: "" })).toEqual({ state: "Kano", lga: "Gwale", ward: "" });
    expect(facilityPlaces(facility, { state: "Jigawa", lga: "", ward: "" })).toEqual({ state: "Jigawa", lga: "", ward: "" });
    expect(facilityPlaces(null, { state: "", lga: "", ward: "" })).toEqual({ state: "", lga: "", ward: "" });
  });
});

describe("locationProblem", () => {
  it("a visit or case cannot be saved without its GPS location", () => {
    expect(locationProblem(null)).toBe("Capture the GPS location before saving.");
    expect(locationProblem({ lat: 12.0, lng: 8.5 })).toBeNull();
  });
});
