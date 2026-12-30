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
  isEyeCorrection,
  toAcsmRow,
  toBloombergRow,
  toBmzRow,
  eyeScreenings,
  toEyeDailyRow,
  toEyeScreeningRows,
  withScreenedDisability,
  toEyeWgRow,
  toIrfRow,
  toSarmaanData,
  toSbcRow,
  toSeeclearRow,
  type SchoolRow,
} from "./mobile-special";
import { MobileGroup } from "./mobile";
import { ALL_CLASSES, MISSING_LOCATION_LABEL } from "@/lib/bloomberg/definition";

const USER = "11111111-1111-4111-8111-111111111111";
const ENTRY = "22222222-2222-4222-8222-222222222222";
const PROJECT = "33333333-3333-4333-8333-333333333333";
const PHOTO = "44444444-4444-4444-8444-444444444444";
const OWNER = { userId: USER, entryId: ENTRY, projectId: PROJECT };
const context = { ...OWNER, completedAt: "2026-12-29T08:00:00.000Z" };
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

const facility = { id: "55555555-5555-4555-8555-555555555555", name: "Dutse General Hospital", state: "Jigawa", lga: "Dutse" };

describe("special form ids", () => {
  it("round-trips a code and project, and refuses anything else", () => {
    expect(parseSpecialId(specialId("irf_town_announcers", PROJECT))).toEqual({ code: "irf_town_announcers", projectId: PROJECT });
    expect(parseSpecialId(`microplan-${PROJECT}`)).toBeNull();
    expect(parseSpecialId("special-bmz-not-a-project")).toBeNull();
  });
});

describe("every special form", () => {
  it("is made of questions the phone can draw", () => {
    for (const code of ["bloomberg", "bmz", "eye_daily", "eye_wg", "acsm", "sbc", "seeclear", "sarmaan", "irf_advocacy_supervision", "irf_town_announcers", "irf_compound_meeting", "irf_community_dialogue"]) {
      const groups = specialGroups(code, { schools: [school], lgas: ["Dutse"], facilities: [facility] });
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
      evidence_signboard: specialPhotoPath("bloomberg", OWNER, PHOTO),
      evidence_classroom: specialPhotoPath("bloomberg", OWNER, PHOTO),
      evidence_register: specialPhotoPath("bloomberg", OWNER, PHOTO),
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
    expect(specialProblem("bloomberg", answers(), OWNER)).toBeNull();
    const row = toBloombergRow(answers(), school, context);
    expect(row).toMatchObject({ total_male: 120, total_female: 144, grand_total: 264, state: "kano", school_name: "Dala Primary", validator_id: USER, id: ENTRY });
    expect(row.specified_locations).toEqual({ ward: "Gwammaja Ward" });
    expect(row.verification.register_available).toBe(true);
    expect(Object.keys(row.evidence)).toEqual(["signboard", "classroom", "register"]);
  });

  it("asks for the name the dataset left out, the three pictures and every class", () => {
    const noSpecify = answers();
    delete noSpecify["specify_ward"];
    expect(specialProblem("bloomberg", noSpecify, OWNER)).toBe("Complete: Specify Ward.");
    const noPicture = answers();
    delete noPicture["evidence_register"];
    expect(specialProblem("bloomberg", noPicture, OWNER)).toBe("Complete: Attendance Register.");
    const noClass = answers();
    delete noClass["jss2_female"];
    expect(specialProblem("bloomberg", noClass, OWNER)).toBe("Complete: JSS 2 — Female.");
  });

  it("never takes a picture stored for another account or another entry", () => {
    const other = answers();
    other["evidence_signboard"] = specialPhotoPath("bloomberg", { ...OWNER, userId: "99999999-9999-4999-8999-999999999999" }, PHOTO);
    expect(specialProblem("bloomberg", other, OWNER)).toMatch(/was not received/);
    const elsewhere = answers();
    elsewhere["evidence_signboard"] = specialPhotoPath("bloomberg", { ...OWNER, entryId: PROJECT }, PHOTO);
    expect(specialProblem("bloomberg", elsewhere, OWNER)).toMatch(/was not received/);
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
    expect(specialProblem("bmz", answers, OWNER)).toBeNull();
    const row = toBmzRow(answers, context);
    // 2 trained + 2 refresher + 2 activities + 2 kits + 1 poster + 0 register + 2 referrals = 11 of 14.
    expect(row.compliance_score).toBe(79);
    expect(row.readiness_band).toBe("Fair");
    expect(row).toMatchObject({ state: "Jigawa", lga: "Dutse", no_referrals: true, num_referrals: 0, register_reason: "No forms", primary_activity_other: "School talks", monitor_id: USER });
    expect(row.challenges).toEqual([{ type: "transport", explain: "No fuel" }]);
    expect(row.suggestions).toEqual(["Provide fuel"]);
  });

  it("is not refused over GPS, which the phone asks for itself: an entry from before GPS was mandatory still saves", () => {
    expect(specialProblem("bmz", { ...answers, gps: undefined }, OWNER)).toBeNull();
    expect(specialProblem("bmz", { ...answers, gps: { lat: 11.7, lng: 9.3, accuracy: 6 } }, OWNER)).toBeNull();
  });

  it("asks for what follows from an answer", () => {
    expect(specialProblem("bmz", { ...answers, register_reason: "" }, OWNER)).toBe("Complete: If No, reason.");
    expect(specialProblem("bmz", { ...answers, referrals_made: "yes" }, OWNER)).toBe("Complete: Number of referrals.");
    expect(specialProblem("bmz", { ...answers, challenge_transport: "" }, OWNER)).toBe("Complete: Transport / logistics — please explain.");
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
    expect(specialProblem("sarmaan", { ...required, supervisor_signature: "scribble" }, OWNER)).toBe("Sign again: Supervisor signature.");
    expect(specialProblem("sarmaan", { ...required, supervisor_signature: "data:image/svg+xml;utf8,%3Csvg%3E" }, OWNER)).toBeNull();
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
    expect(specialProblem("irf_town_announcers", base, OWNER)).toBeNull();
    const row = toIrfRow("irf_town_announcers", base, context);
    expect(row).toMatchObject({ form_category: "town_announcers", reporting_month: "2026-12-01", reporting_period: "December 2026", town_announcements: 9, outcome_level: "High", visit_date: "2026-12-20", project_id: PROJECT, created_by: USER, lga: "Dala" });
    expect(row.answers).toMatchObject({ announcers_supervised: 3, message_channel: "Motor park" });
    expect(row.evidence).toEqual([]);
  });

  it("never takes another account's picture through a slot that is not shown", () => {
    const foreign = specialPhotoPath("irf_town_announcers", { ...OWNER, userId: "99999999-9999-4999-8999-999999999999" }, PHOTO);
    const own = specialPhotoPath("irf_town_announcers", OWNER, PHOTO);
    expect(specialProblem("irf_town_announcers", { ...base, photo_2: foreign, consent_2: own, informed_2: true }, OWNER)).toMatch(/was not received/);
  });

  it("needs the LGA only at LGA level", () => {
    expect(specialProblem("irf_town_announcers", { ...base, lga: "" }, OWNER)).toBe("Complete: LGA.");
    expect(specialProblem("irf_town_announcers", { ...base, reporting_level: "state", lga: "" }, OWNER)).toBeNull();
    expect(toIrfRow("irf_town_announcers", { ...base, reporting_level: "state" }, context).lga).toBeNull();
  });

  it("never keeps an activity picture without its consent form and confirmation", () => {
    const picture = specialPhotoPath("irf_town_announcers", OWNER, PHOTO);
    expect(specialProblem("irf_town_announcers", { ...base, photo_1: picture }, OWNER)).toBe("Complete: Signed consent form for picture 1.");
    expect(specialProblem("irf_town_announcers", { ...base, photo_1: picture, consent_1: picture }, OWNER)).toBe("Complete: INFORMED CONSENT was given for picture 1.");
    const complete = { ...base, photo_1: picture, consent_1: picture, informed_1: true, caption_1: "Announcer at the market" };
    expect(specialProblem("irf_town_announcers", complete, OWNER)).toBeNull();
    expect(toIrfRow("irf_town_announcers", complete, context).evidence).toEqual([
      { path: picture, caption: "Announcer at the market", consent: true, informed_consent: true, consent_form_path: picture, consent_form_name: null, consented_at: context.completedAt },
    ]);
  });
});

describe("Eye Health daily facility report", () => {
  const document = specialPhotoPath("eye_daily", OWNER, PHOTO);
  const base = {
    facility: facility.id,
    report_date: "2026-12-28",
    gps: { lat: 11.7, lng: 9.3, accuracy: 8 },
    consult_a15_39_m: 6,
    consult_a40_f: 4,
    screen_cataract_a40_f: 3,
    screen_refractive_a15_39_m: 2,
    referout_cataract_f: 1,
    csom: "no",
    doc_1: document,
    doc_1_label: "Outpatient register p.4",
    prepared_by: "Records officer",
    confirmed_by: "Dr Musa",
  };

  it("keeps a source document under the project's eye reports, as the web does", () => {
    expect(document).toBe(`${PROJECT}/eye-reports/${ENTRY}/${PHOTO}.jpg`);
    const choices = { schools: [], lgas: [], facilities: [facility] };
    expect(specialProblem("eye_daily", base, OWNER, choices)).toBeNull();
    expect(specialProblem("eye_daily", { ...base, facility: "" }, OWNER, choices)).toBe("Complete: Reporting facility.");
    expect(specialProblem("eye_daily", { ...base, doc_1: specialPhotoPath("eye_daily", { ...OWNER, projectId: ENTRY }, PHOTO) }, OWNER, choices)).toMatch(/was not received/);
  });

  it("saves the day as the web's own summary, with item totals taken from the age bands", () => {
    const row = toEyeDailyRow(base, facility, context);
    expect(row).toMatchObject({ facility_id: facility.id, facility_name: "Dutse General Hospital", state: "Jigawa", lga: "Dutse", report_date: "2026-12-28", csom: null, created_by: USER, project_id: PROJECT });
    expect(row.summary.consult.a15_39).toEqual({ m: 6, f: 0 });
    expect(row.summary.screen.cataract).toEqual({ m: 0, f: 3 });
    expect(row.summary.referOut["cataract"]).toEqual({ m: 0, f: 1 });
    expect(row.attachments[0]).toMatchObject({ ref: document, label: "Outpatient register p.4", kind: "image" });
    expect(row.gps).toEqual({ lat: 11.7, lng: 9.3, accuracy: 8, captured_at: context.completedAt });
  });

  it("refuses what the web refuses", () => {
    expect(() => toEyeDailyRow({ ...base, screen_cataract_a40_f: 9 }, facility, context)).toThrow(/cannot exceed female persons consulted/);
    expect(() => toEyeDailyRow({ ...base, screen_other_a40_f: 1 }, facility, context)).toThrow(/Specify the other eye conditions/);
    expect(() => toEyeDailyRow({ ...base, report_date: "2999-01-01" }, facility, context)).toThrow(/cannot be in the future/);
    expect(() => toEyeDailyRow({ ...base, csom: "yes", csom_surgeries: 2, csom_iol: 3 }, facility, context)).toThrow(/IOL cannot exceed/);
  });

  it("asks for a confirmation before saving a figure that only looks unusual", () => {
    const unusual = { ...base, glasses_dv_a40_f: 2 };
    expect(() => toEyeDailyRow(unusual, facility, context)).toThrow(/tick the confirmation/);
    expect(toEyeDailyRow({ ...unusual, confirm_unusual: true }, facility, context).summary.glasses.dv).toEqual({ m: 0, f: 2 });
  });
});

describe("See Clear facility checklist", () => {
  const picture = specialPhotoPath("seeclear", OWNER, PHOTO);
  const answers = (): Record<string, unknown> => {
    const groups = specialGroups("seeclear");
    const out: Record<string, unknown> = {};
    for (const question of groups.flatMap((group) => group.questions)) {
      if (!question.required) continue;
      out[question.id] = question.type === "photo" ? picture : question.type === "geopoint" ? { lat: 9, lng: 7 } : question.type === "number" ? 5 : question.type === "date" ? "2026-12-28" : question.type === "select_multiple" ? [question.options[0]?.value] : (question.options[0]?.value ?? "Text");
    }
    return out;
  };

  it("scores the visit with the web's own rules", () => {
    const all = answers();
    expect(specialProblem("seeclear", all, OWNER)).toBeNull();
    const row = toSeeclearRow(all, context);
    // Every yes/no is "yes": 4 of the 6 general points (two reward "no"), 10 + 10, and 11 items at 2 each.
    expect(row).toMatchObject({ hr_score: 10, hr_max: 10, infra_score: 10, infra_max: 10, equip_score: 22, equip_max: 22, readiness_score: 96, referral_compliance: true, essential_supplies: true, monitor_id: USER });
    expect(row.general).toMatchObject({ functional: "yes", hr_gaps: "yes" });
    expect(row.critical_gap).toBe("Staff shortage");
    expect(Object.keys(row.evidence)).toEqual(["front", "clinic", "register"]);
  });

  it("leaves equipment marked not applicable out of the score, and names the team", () => {
    const row = toSeeclearRow({ ...answers(), eq_slit_lamp: "na", eq_tonometer: "unavailable", team_1_name: "Ngozi", team_1_role: "Driver" }, context);
    expect(row).toMatchObject({ equip_score: 18, equip_max: 20 });
    expect(row.team_members).toEqual([{ name: "Ngozi", role: "Driver" }]);
  });

  it("needs every checklist item and the three required pictures", () => {
    const noItem = answers();
    delete noItem["in_power"];
    expect(specialProblem("seeclear", noItem, OWNER)).toBe("Complete: Reliable power supply.");
    const noPicture = answers();
    delete noPicture["evidence_clinic"];
    expect(specialProblem("seeclear", noPicture, OWNER)).toBe("Complete: Eye Clinic Room.");
  });
});

describe("Eye Health daily report: outreach and corrections", () => {
  const base = {
    facility: facility.id,
    report_date: "2026-12-28",
    gps: { lat: 11.7, lng: 9.3, accuracy: 8 },
    consult_a40_f: 4,
    screen_cataract_a40_f: 3,
    csom: "no",
    doc_1: specialPhotoPath("eye_daily", OWNER, PHOTO),
    doc_1_label: "Outpatient register p.4",
    prepared_by: "Records officer",
    confirmed_by: "Dr Musa",
  };

  it("keeps facility and outreach apart and totals them, as the web does", () => {
    const row = toEyeDailyRow({ ...base, outreach: "yes", outreach_community: "Kofar Fada", out_consult_a40_f: 5, out_consult_a15_39_m: 2, out_screen_cataract_a40_f: 4 }, facility, context);
    expect(row.summary.consult.a40).toEqual({ m: 0, f: 9 });
    expect(row.summary.screen.cataract).toEqual({ m: 0, f: 7 });
    expect(row.summary.split?.facility.consult.a40).toEqual({ m: 0, f: 4 });
    expect(row.summary.split?.outreach.consult.a15_39).toEqual({ m: 2, f: 0 });
    expect(row.summary.outreachCommunity).toBe("Kofar Fada");
  });

  it("ignores outreach figures when no outreach was held, and needs the community when it was", () => {
    const row = toEyeDailyRow({ ...base, outreach: "no", out_consult_a40_f: 5 }, facility, context);
    expect(row.summary.split).toBeUndefined();
    expect(row.summary.consult.a40).toEqual({ m: 0, f: 4 });
    const choices = { schools: [], lgas: [], facilities: [facility] };
    expect(specialProblem("eye_daily", { ...base, outreach: "yes" }, OWNER, choices)).toBe("Complete: Community where the outreach was held.");
  });

  it("tells a correction from a new report", () => {
    expect(isEyeCorrection({ correction: "correct" })).toBe(true);
    expect(isEyeCorrection({ correction: "new" })).toBe(false);
    expect(isEyeCorrection({})).toBe(false);
  });
});

describe("Patient Disability Screening (WG-SS)", () => {
  const base = { facility: facility.id, report_date: "2026-12-28", patient_label: "Amina B.", sex: "f", age_band: "a40", wg_seeing: "a_lot", wg_hearing: "none", wg_walking: "some", wg_cognition: "none", wg_selfcare: "none", wg_communication: "none" };
  const keyed = (answers: Record<string, unknown>) => {
    // The six questions are named after the Washington Group domains, whatever those are called.
    const groups = specialGroups("eye_wg", { schools: [], lgas: [], facilities: [facility] });
    const ids = groups.flatMap((group) => group.questions).filter((question) => question.id.startsWith("wg_") && question.type === "select_one").map((question) => question.id);
    return { ...answers, ...Object.fromEntries(ids.map((id, index) => [id, index === 0 ? "a_lot" : "none"])) };
  };

  it("classifies a lot of difficulty as a disability, by the web's rule", () => {
    const row = toEyeWgRow(keyed(base), facility, context);
    expect(row).toMatchObject({ id: ENTRY, project_id: PROJECT, report_id: null, facility_name: "Dutse General Hospital", patient_label: "Amina B.", sex: "f", age_band: "a40", has_disability: true, created_by: USER });
    expect(row.disability_domains).toHaveLength(1);
    expect(row.wg_ss.completed_at).toBe(context.completedAt);
  });

  it("needs all six answers, a sex and an age band", () => {
    expect(() => toEyeWgRow({ ...base, wg_seeing: "" }, facility, context)).toThrow(/all six/);
    expect(() => toEyeWgRow(keyed({ ...base, sex: "" }), facility, context)).toThrow(/sex/);
    expect(() => toEyeWgRow(keyed({ ...base, age_band: "old" }), facility, context)).toThrow(/age band/);
    expect(() => toEyeWgRow(keyed({ ...base, report_date: "2999-01-01" }), facility, context)).toThrow(/future/);
  });
});

describe("ACSM and SBC indicator reports", () => {
  const base = { category: "results_of_advocacy", indicator: "people_reached", reporting_period: "December 2026", reporting_level: "lga", date_reported: "2026-12-28", state: "Kano", lga: "Dala", officer: "Halima Sani", data_source: "Activity Report", target: 200, actual: 150 };

  it("works out achievement and status as the web does, and keeps the breakdown the indicator carries", () => {
    const row = toAcsmRow({ ...base, dis_gender_female: 90, dis_gender_male: 60, dis_media_type_radio: 7 }, context);
    expect(row).toMatchObject({ id: ENTRY, project_id: PROJECT, created_by: USER, indicator: "people_reached", indicator_level: "output", unit_of_measure: "number_of_people", target_value: 200, actual_achieved: 150, achievement_pct: 75, status: "at_risk", female_count: 90, male_count: 60, submission_status: "finalized" });
    expect(row.disaggregation.dimensions["gender"]).toEqual({ female: "90", male: "60", other: "" });
    // People Reached carries no media breakdown, so one typed for another indicator is left out.
    expect(row.disaggregation.dimensions["media_type"]).toBeUndefined();
  });

  it("needs an indicator, a State and a target above zero", () => {
    expect(() => toAcsmRow({ ...base, indicator: "nope" }, context)).toThrow(/indicator/);
    expect(() => toAcsmRow({ ...base, state: "" }, context)).toThrow(/State/);
    expect(() => toAcsmRow({ ...base, target: 0 }, context)).toThrow(/above zero/);
    expect(specialProblem("acsm", { ...base, officer: "" }, OWNER)).toBe("Complete: Responsible officer.");
  });

  it("saves an SBC report with its engagement details", () => {
    const row = toSbcRow({ ...base, category: "exposure", indicator: "recall_messages", stakeholder: "Community Members", engagement: "Household Visit", channel: "Radio", reach_type: "indirect", female: 40, male: 30, target: 100, actual: 85 }, context);
    expect(row).toMatchObject({ category: "exposure", indicator: "recall_messages", achievement_pct: 85, status: "on_track", stakeholder_type: "Community Members", communication_channel: "Radio", reach_type: "indirect", female_count: 40, male_count: 30 });
  });
});

describe("Eye Health daily report: patients screened with the WG-SS", () => {
  const choices = { schools: [], lgas: [], facilities: [facility] };
  const base = {
    facility: facility.id,
    report_date: "2026-12-28",
    gps: { lat: 11.7, lng: 9.3, accuracy: 8 },
    consult_a15_39_m: 6,
    consult_a40_f: 4,
    pwd_a15_39_m: 5,
    csom: "no",
    doc_1: specialPhotoPath("eye_daily", OWNER, PHOTO),
    doc_1_label: "Outpatient register p.4",
    prepared_by: "Records officer",
    confirmed_by: "Dr Musa",
  };
  const domains = specialGroups("eye_daily", choices)
    .find((group) => group.id === "wg_p1")!
    .questions.filter((question) => question.type === "select_one" && !["wg1_sex", "wg1_age_band"].includes(question.id))
    .map((question) => question.id.slice("wg1_".length));
  // One patient: `hard` marks a lot of difficulty in the first domain, which the web counts as a disability.
  const patient = (at: number, sex: string, band: string, hard: boolean) => ({
    [`wg${at}_label`]: `Patient ${at}`,
    [`wg${at}_sex`]: sex,
    [`wg${at}_age_band`]: band,
    ...Object.fromEntries(domains.map((domain, index) => [`wg${at}_${domain}`, hard && index === 0 ? "a_lot" : "none"])),
  });
  const many = (count: number) => Object.assign({}, ...Array.from({ length: count }, (_, at) => patient(at + 1, "m", "a15_39", false)));
  const screened = { ...base, wg_screen: "yes", wg_count: "2", ...patient(1, "f", "a40", true), ...patient(2, "m", "a15_39", false) };

  it("asks the six questions for each patient entered, and only for those", () => {
    expect(domains).toHaveLength(6);
    expect(specialProblem("eye_daily", base, OWNER, choices)).toBeNull();
    expect(specialProblem("eye_daily", { ...base, wg_screen: "yes" }, OWNER, choices)).toBe("Complete: How many patients are you entering?.");
    expect(specialProblem("eye_daily", screened, OWNER, choices)).toBeNull();
    expect(specialProblem("eye_daily", { ...screened, wg_count: "3" }, OWNER, choices)).toBe("Complete: Patient name or initials.");
    expect(specialProblem("eye_daily", { ...screened, [`wg2_${domains[3]}`]: "" }, OWNER, choices)).toMatch(/^Complete: /);
  });

  it("counts persons with disability from the screenings, as the web does", () => {
    // Without screenings the figure typed in is kept.
    expect(toEyeDailyRow(base, facility, context).summary.pwd).toEqual({ m: 5, f: 0 });
    const row = toEyeDailyRow(screened, facility, context);
    expect(row.summary.pwdAge.a40).toEqual({ m: 0, f: 1 });
    expect(row.summary.pwd).toEqual({ m: 0, f: 1 });
    // The same holds with outreach the same day.
    const both = toEyeDailyRow({ ...screened, outreach: "yes", outreach_community: "Kofar Fada", out_consult_a40_f: 2 }, facility, context);
    expect(both.summary.pwd).toEqual({ m: 0, f: 1 });
  });

  it("saves each patient as a screening of the report, once", () => {
    const row = toEyeDailyRow(screened, facility, context);
    const rows = toEyeScreeningRows(screened, row, ENTRY, context);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ report_id: ENTRY, project_id: PROJECT, facility_id: facility.id, facility_name: "Dutse General Hospital", report_date: "2026-12-28", patient_label: "Patient 1", sex: "f", age_band: "a40", has_disability: true, created_by: USER });
    expect(rows[1]).toMatchObject({ patient_label: "Patient 2", has_disability: false });
    expect(rows[0]!.wg_ss.completed_at).toBe(context.completedAt);
    // Ids are made from the report's, so sending again names the same rows; they are real ids and differ.
    const ids = rows.map((item) => item.id);
    expect(toEyeScreeningRows(screened, row, ENTRY, context).map((item) => item.id)).toEqual(ids);
    expect(new Set([...ids, ENTRY]).size).toBe(3);
    for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    // A correction ties them to the earlier report.
    expect(toEyeScreeningRows(screened, row, facility.id, context)[0]!.report_id).toBe(facility.id);
  });

  it("refuses more patients screened in an age group than were consulted, and incomplete patients", () => {
    expect(() => toEyeDailyRow({ ...screened, consult_a15_39_m: 0 }, facility, context)).toThrow(/screened with the WG-SS, but only 0 were consulted/);
    expect(() => toEyeDailyRow({ ...screened, wg2_sex: "" }, facility, context)).toThrow(/sex of disability screening patient 2/);
    expect(() => toEyeDailyRow({ ...screened, wg_count: "0" }, facility, context)).toThrow(/how many patients/);
    // A phone that shows only the form's own ten sections is told so, rather than asked for a patient it cannot enter.
    expect(() => toEyeDailyRow({ ...screened, ...many(10), wg_count: "40" }, facility, context)).toThrow(/enters 10 patients in one report/);
    expect(() => toEyeDailyRow({ ...screened, wg_count: "501" }, facility, context)).toThrow(/up to 500 screened patients/);
  });

  it("carries as many patients as are entered, each with an id of its own", () => {
    const answers = { ...screened, ...many(300), wg_count: "300", consult_a15_39_m: 400 };
    expect(specialProblem("eye_daily", answers, OWNER, choices)).toBeNull();
    const row = toEyeDailyRow(answers, facility, context);
    const rows = toEyeScreeningRows(answers, row, ENTRY, context);
    expect(rows).toHaveLength(300);
    expect(rows[299]!.patient_label).toBe("Patient 300");
    expect(new Set(rows.map((item) => item.id)).size).toBe(300);
    for (const item of rows) expect(item.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    // The first ones keep the ids earlier app versions made, so a report sent again by either saves none twice.
    expect(rows.slice(0, 2).map((item) => item.id)).toEqual(toEyeScreeningRows(screened, toEyeDailyRow(screened, facility, context), ENTRY, context).map((item) => item.id));
    // A patient past the form's own sections is checked like the others.
    expect(() => toEyeDailyRow({ ...answers, wg250_sex: "" }, facility, context)).toThrow(/sex of disability screening patient 250/);
    expect(eyeScreenings({ ...screened, wg_screen: "no" })).toEqual([]);
  });

  it("counts a corrected report's disability from every screening held for it", () => {
    const row = toEyeDailyRow(screened, facility, context);
    const all = [
      { sex: "f", age_band: "a40", has_disability: true },
      { sex: "m", age_band: "a15_39", has_disability: true },
      { sex: "m", age_band: "a15_39", has_disability: false },
    ];
    const summary = withScreenedDisability(row.summary, all);
    expect(summary.pwd).toEqual({ m: 1, f: 1 });
    expect(summary.consult).toEqual(row.summary.consult);
  });
});
