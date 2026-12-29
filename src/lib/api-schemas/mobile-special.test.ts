import { describe, expect, it } from "vitest";

import {
  bloombergSchoolKey,
  parseSpecialId,
  schoolOptions,
  specialGroups,
  specialId,
  specialPhotoPath,
  SpecialProblem,
  specialProblem,
  toBloombergRow,
  toBmzRow,
  toIrfRow,
  toSarmaanData,
  type SchoolRow,
} from "./mobile-special";
import { MobileGroup } from "./mobile";
import { ALL_CLASSES, MISSING_LOCATION_LABEL } from "@/lib/bloomberg/definition";

const USER = "11111111-1111-4111-8111-111111111111";
const ENTRY = "22222222-2222-4222-8222-222222222222";
const PROJECT = "33333333-3333-4333-8333-333333333333";
const PHOTO = "44444444-4444-4444-8444-444444444444";
const context = { userId: USER, entryId: ENTRY, projectId: PROJECT, completedAt: "2026-12-29T08:00:00.000Z" };
const school: SchoolRow = {
  school_key: "kano-dala-001",
  school_name: "Dala Primary",
  school_code: "D001",
  school_type: "Public",
  school_level: "Primary",
  ownership: "LGEA",
  state: "kano",
  lga: "dala",
  ward: "x",
  location: "y",
  state_label: "Kano",
  lga_label: "Dala",
  ward_label: "not provided in lea file",
  location_label: "Gwammaja",
};

describe("special form ids", () => {
  it("round-trips a code and project, and refuses anything else", () => {
    expect(parseSpecialId(specialId("irf_town_announcers", PROJECT))).toEqual({ code: "irf_town_announcers", projectId: PROJECT });
    expect(parseSpecialId(`microplan-${PROJECT}`)).toBeNull();
    expect(parseSpecialId("special-bmz-not-a-project")).toBeNull();
  });
});

describe("every special form", () => {
  it("is made of questions the phone can draw", () => {
    for (const code of ["bloomberg", "bmz", "sarmaan", "irf_advocacy_supervision", "irf_town_announcers", "irf_compound_meeting", "irf_community_dialogue"]) {
      const groups = specialGroups(code, { schools: [school], lgas: ["Dutse"] });
      expect(groups.length).toBeGreaterThan(0);
      for (const group of groups) expect(() => MobileGroup.parse(group)).not.toThrow();
      const ids = groups.flatMap((group) => group.questions.map((question) => question.id));
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
});

describe("Bloomberg", () => {
  it("narrows schools by place and marks a name the dataset left out", () => {
    const options = schoolOptions([school]);
    expect(options.ward[0]?.label).toBe(MISSING_LOCATION_LABEL);
    expect(options.ward[0]?.value).toMatch(/ ~missing$/);
    expect(options.location[0]?.parentValue).toBe(options.ward[0]?.value);
    expect(options.school[0]).toMatchObject({ value: "kano-dala-001", parentValue: options.location[0]?.value });
    expect(bloombergSchoolKey({ school: "kano-dala-001 ~missing" })).toBe("kano-dala-001");
  });

  const answers = (): Record<string, unknown> => {
    const out: Record<string, unknown> = {
      school_state: "s1",
      school_lga: "g1",
      school_ward: "w1 ~missing",
      specify_ward: "Gwammaja Ward",
      school_location: "c1",
      school: "kano-dala-001",
      gps: { lat: 12, lng: 8.5, accuracy: 6 },
      school_exists: "yes",
      operational_status: "operational",
      head_teacher: "Malam Sani",
      head_phone: "08030000000",
      date_of_visit: "2026-12-28",
      evidence_signboard: specialPhotoPath("bloomberg", USER, ENTRY, PHOTO),
      evidence_classroom: specialPhotoPath("bloomberg", USER, ENTRY, PHOTO),
      evidence_register: specialPhotoPath("bloomberg", USER, ENTRY, PHOTO),
      remarks: "Counted from the register",
      confirmed: true,
    };
    for (const item of ALL_CLASSES) {
      out[`${item.key}_male`] = 10;
      out[`${item.key}_female`] = 12;
    }
    return out;
  };

  it("accepts a complete validation and adds the classes up", () => {
    expect(specialProblem("bloomberg", answers(), USER, ENTRY)).toBeNull();
    const row = toBloombergRow(answers(), school, context);
    expect(row).toMatchObject({ total_male: 120, total_female: 144, grand_total: 264, state: "kano", school_name: "Dala Primary", validator_id: USER, id: ENTRY });
    expect(row.specified_locations).toEqual({ ward: "Gwammaja Ward" });
    expect(row.verification.register_available).toBe(true);
    expect(Object.keys(row.evidence)).toEqual(["signboard", "classroom", "register"]);
  });

  it("asks for the name the dataset left out, the three pictures and every class", () => {
    const noSpecify = answers();
    delete noSpecify["specify_ward"];
    expect(specialProblem("bloomberg", noSpecify, USER, ENTRY)).toBe("Complete: Specify Ward.");
    const noPicture = answers();
    delete noPicture["evidence_register"];
    expect(specialProblem("bloomberg", noPicture, USER, ENTRY)).toBe("Complete: Attendance Register.");
    const noClass = answers();
    delete noClass["jss2_female"];
    expect(specialProblem("bloomberg", noClass, USER, ENTRY)).toBe("Complete: JSS 2 — Female.");
  });

  it("never takes a picture stored for another account or another entry", () => {
    const other = answers();
    other["evidence_signboard"] = specialPhotoPath("bloomberg", "99999999-9999-4999-8999-999999999999", ENTRY, PHOTO);
    expect(specialProblem("bloomberg", other, USER, ENTRY)).toMatch(/was not received/);
    const elsewhere = answers();
    elsewhere["evidence_signboard"] = specialPhotoPath("bloomberg", USER, PROJECT, PHOTO);
    expect(specialProblem("bloomberg", elsewhere, USER, ENTRY)).toMatch(/was not received/);
  });
});

describe("BMZ Eye Health", () => {
  const answers = {
    cadre: "chew",
    sex: "female",
    community_ward: "Limawa",
    bmz_lga: "Dutse",
    date_of_visit: "2026-12-28",
    state_supervisor: "Dr Bello",
    trained_eye_care: "yes",
    last_training_date: "2026-10-01",
    refresher_status: "done",
    activities: ["mobilization", "facility_visits", "other"],
    activity_other: "School talks",
    linked_facility: "Limawa PHC",
    screening_kits: "in_use",
    eye_poster: "not_in_use",
    register_updated: "no",
    register_reason: "No forms",
    referrals_evidence: "yes",
    referrals_made: "no",
    gatherings: 4,
    challenges: ["transport"],
    challenge_transport: "No fuel",
    suggestion_a: "Provide fuel",
    respondent_name: "Aisha",
    respondent_sig_date: "2026-12-28",
    supervisor_name: "Dr Bello",
    supervisor_sig_date: "2026-12-28",
  };

  it("is complete as the web form requires, and scores the visit with the web's own index", () => {
    expect(specialProblem("bmz", answers, USER, ENTRY)).toBeNull();
    const row = toBmzRow(answers, context);
    // 2 trained + 2 refresher + 2 activities + 2 kits + 1 poster + 0 register + 2 referrals = 11 of 14.
    expect(row.compliance_score).toBe(79);
    expect(row.readiness_band).toBe("Fair");
    expect(row).toMatchObject({ state: "Jigawa", lga: "Dutse", no_referrals: true, num_referrals: 0, register_reason: "No forms", primary_activity_other: "School talks", monitor_id: USER });
    expect(row.challenges).toEqual([{ type: "transport", explain: "No fuel" }]);
    expect(row.suggestions).toEqual(["Provide fuel"]);
  });

  it("asks for what follows from an answer", () => {
    expect(specialProblem("bmz", { ...answers, register_reason: "" }, USER, ENTRY)).toBe("Complete: If No, reason.");
    expect(specialProblem("bmz", { ...answers, referrals_made: "yes" }, USER, ENTRY)).toBe("Complete: Number of referrals.");
    expect(specialProblem("bmz", { ...answers, challenge_transport: "" }, USER, ENTRY)).toBe("Complete: Transport / logistics — please explain.");
  });
});

describe("SARMAAN supervision checklist", () => {
  it("works out the deployment and awareness rates as the web does", () => {
    const { data, location } = toSarmaanData({
      teams_planned: 4,
      teams_went_out: 3,
      teams_not_out_reason: "Vehicle broke down",
      aw_1_heard: "Yes",
      aw_2_heard: "No",
      aw_1_knows_free: "Yes",
      supervision_gps: { lat: 12, lng: 8.5 },
    });
    expect(data).toMatchObject({ teams_not_out: 1, teams_deployment_rate: 75, awareness_rate: 50, age_knowledge_rate: 0, free_medicine_knowledge_rate: 100 });
    expect(location).toEqual({ lat: 12, lng: 8.5 });
  });

  it("needs a reason when a team stayed behind, and a real signature", () => {
    expect(() => toSarmaanData({ teams_planned: 4, teams_went_out: 3 })).toThrow(SpecialProblem);
    const groups = specialGroups("sarmaan");
    const required = Object.fromEntries(groups.flatMap((group) => group.questions.filter((question) => question.required).map((question) => [question.id, question.type === "acknowledge" ? true : question.type === "number" ? 2 : "Yes"])));
    expect(specialProblem("sarmaan", { ...required, supervisor_signature: "scribble" }, USER, ENTRY)).toBe("Sign again: Supervisor signature.");
    expect(specialProblem("sarmaan", { ...required, supervisor_signature: "data:image/svg+xml;utf8,%3Csvg%3E" }, USER, ENTRY)).toBeNull();
  });
});

describe("SARMAAN indicator (SAIRF) forms", () => {
  const base = {
    reporting_level: "lga",
    reporting_month: "2026-12",
    state: "Kano",
    lga: "Dala",
    gps: { lat: 12, lng: 8.5 },
    visit_date: "2026-12-20",
    announcers_supervised: 3,
    announcements_made: 9,
    message_channel: "Other (specify)",
    message_channel__other: "Motor park",
    outcome_level: "High",
    narrative: "Went well",
  };

  it("saves direct columns, free answers and the typed 'other' as the web does", () => {
    expect(specialProblem("irf_town_announcers", base, USER, ENTRY)).toBeNull();
    const row = toIrfRow("irf_town_announcers", base, context);
    expect(row).toMatchObject({ form_category: "town_announcers", reporting_month: "2026-12-01", reporting_period: "December 2026", town_announcements: 9, outcome_level: "High", visit_date: "2026-12-20", project_id: PROJECT, created_by: USER, lga: "Dala" });
    expect(row.answers).toMatchObject({ announcers_supervised: 3, message_channel: "Motor park" });
    expect(row.evidence).toEqual([]);
  });

  it("needs the LGA only at LGA level", () => {
    expect(specialProblem("irf_town_announcers", { ...base, lga: "" }, USER, ENTRY)).toBe("Complete: LGA.");
    expect(specialProblem("irf_town_announcers", { ...base, reporting_level: "state", lga: "" }, USER, ENTRY)).toBeNull();
    expect(toIrfRow("irf_town_announcers", { ...base, reporting_level: "state" }, context).lga).toBeNull();
  });

  it("never keeps an activity picture without its consent form and confirmation", () => {
    const picture = specialPhotoPath("irf_town_announcers", USER, ENTRY, PHOTO);
    expect(specialProblem("irf_town_announcers", { ...base, photo_1: picture }, USER, ENTRY)).toBe("Complete: Signed consent form for picture 1.");
    expect(specialProblem("irf_town_announcers", { ...base, photo_1: picture, consent_1: picture }, USER, ENTRY)).toBe("Complete: INFORMED CONSENT was given for picture 1.");
    const complete = { ...base, photo_1: picture, consent_1: picture, informed_1: true, caption_1: "Announcer at the market" };
    expect(specialProblem("irf_town_announcers", complete, USER, ENTRY)).toBeNull();
    expect(toIrfRow("irf_town_announcers", complete, context).evidence).toEqual([
      { path: picture, caption: "Announcer at the market", consent: true, informed_consent: true, consent_form_path: picture, consent_form_name: null, consented_at: context.completedAt },
    ]);
  });
});
