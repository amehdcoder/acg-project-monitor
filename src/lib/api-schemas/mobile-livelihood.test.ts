import { describe, expect, it } from "vitest";

import { GRADUATION_STAGES } from "@/lib/programmeModule/graduation";

import { cleanAssessmentAnswers, cleanObservations, livelihoodSetup, livelihoodTasks, pathwayPercent, RECURRING_STAGES, stageProgress, type PathwayFacts } from "./mobile-livelihood";
import { screenerForService, screenerRecord } from "./mobile-mental";
import { resolveAccess } from "./mobile-records";

const facts = (over: Partial<PathwayFacts>): PathwayFacts => ({ status: null, mappedAt: null, decidedAt: null, assessed: false, verified: false, recorded: {}, ...over });
const done = (stages: string[], last = "2026-12-01") => Object.fromEntries(stages.map((stage) => [stage.toLowerCase(), { n: 1, last }]));
const TODAY = "2026-12-27";

describe("livelihood follow-up", () => {
  it("owes nothing to people who are not on the pathway or were not selected", () => {
    expect(livelihoodTasks(facts({}), TODAY)).toEqual([]);
    expect(livelihoodTasks(facts({ status: "not_selected", assessed: true }), TODAY)).toEqual([]);
  });

  it("lists a mapped household for assessment until the assessment is finished", () => {
    expect(livelihoodTasks(facts({ status: "mapped", mappedAt: "2026-11-02T08:00:00Z" }), TODAY)).toEqual([
      { list: "assess", line: "Mapped — vulnerability assessment not done", since: "2026-11-02", overdue: false },
    ]);
    expect(livelihoodTasks(facts({ status: "mapped", assessed: true }), TODAY)[0]?.line).toBe("Assessment started — finish every section");
  });

  it("lists verified and selected households for a home visit until one is recorded", () => {
    expect(livelihoodTasks(facts({ status: "verified", assessed: true }), TODAY).map((task) => task.list)).toEqual(["verify"]);
    expect(livelihoodTasks(facts({ status: "verified", assessed: true, verified: true }), TODAY)).toEqual([]);
    expect(livelihoodTasks(facts({ status: "selected", assessed: true }), TODAY).map((task) => task.list)).toEqual(["verify", "stage"]);
  });

  it("names the next stage for a selected household and stops once every stage is recorded", () => {
    const first = GRADUATION_STAGES[0] as string;
    expect(livelihoodTasks(facts({ status: "selected", verified: true }), TODAY)).toEqual([{ list: "stage", line: `Next stage: ${first}`, since: null, overdue: false }]);
    expect(livelihoodTasks(facts({ status: "selected", verified: true, recorded: done([...GRADUATION_STAGES]) }), TODAY)).toEqual([]);
  });

  it("puts lapsed monthly and quarterly support ahead of the next stage", () => {
    const monthly = RECURRING_STAGES.find((item) => item.everyDays === 31)?.stage as string;
    const quarterly = RECURRING_STAGES.find((item) => item.everyDays === 92)?.stage as string;
    expect(monthly).toMatch(/^Monthly cash transfer/);
    expect(quarterly).toMatch(/^Quarterly enterprise coaching/);
    const lapsed = livelihoodTasks(facts({ status: "selected", verified: true, recorded: done([monthly], "2026-11-20") }), TODAY);
    expect(lapsed).toEqual([{ list: "stage", line: `${monthly} is due again`, since: "2026-11-20", overdue: true }]);
    // 31 days on is still in time; quarterly support given 37 days ago is too.
    expect(livelihoodTasks(facts({ status: "selected", verified: true, recorded: done([monthly], "2026-11-26") }), TODAY)[0]?.overdue).toBe(false);
    expect(livelihoodTasks(facts({ status: "selected", verified: true, recorded: done([quarterly], "2026-11-20") }), TODAY)[0]?.overdue).toBe(false);
    expect(livelihoodTasks(facts({ status: "selected", verified: true, recorded: done([quarterly], "2026-09-01") }), TODAY)[0]?.overdue).toBe(true);
  });

  it("counts a stage by its name whatever its letter case, and gives the share completed", () => {
    const progress = stageProgress(done(GRADUATION_STAGES.slice(0, 5)));
    expect(progress).toHaveLength(10);
    expect(pathwayPercent(progress)).toBe(50);
  });
});

describe("livelihood forms sent to the phone", () => {
  const setup = livelihoodSetup({ key: "livelihood", label: "Livelihood" }, { assess: true, verify: true, manage: false, recordStage: true });

  it("carries the web questionnaire, ten observations and ten stages", () => {
    expect(setup.stages).toEqual([...GRADUATION_STAGES]);
    expect(setup.observations).toHaveLength(10);
    expect(setup.sections.flatMap((section) => section.fields).some((field) => field.name === "consent")).toBe(true);
    expect(setup.minObservations).toBe(5);
  });

  it("keeps only answers the forms ask for", () => {
    expect(cleanAssessmentAnswers({ consent: "yes", income_monthly: "made-up", res_lga: " Fagge ", intruder: "x" })).toEqual({ consent: "yes", res_lga: "Fagge" });
    expect(cleanObservations({ shelter_seen: "poor", cooking_seen: "feast", other: "x" })).toEqual({ shelter_seen: "poor" });
  });
});

describe("GAD-7 and PHQ-9 recorded from the phone", () => {
  const answers = (prefix: string, count: number, value: string) => Object.fromEntries(Array.from({ length: count }, (_, i) => [`${prefix}_${i + 1}`, value]));

  it("recognises the form from the service name", () => {
    expect(screenerForService("GAD-7 assessment")).toBe("gad_7");
    expect(screenerForService("PHQ-9 assessment")).toBe("phq_9");
    expect(screenerForService("Counselling")).toBeNull();
  });

  it("stores the score, severity and status the web app stores", () => {
    expect(screenerRecord("gad_7", { ...answers("gad", 7, "3"), gad_functional: "very", extra: "x" })).toMatchObject({
      result: "Score 21 — Moderate to severe anxiety",
      status: "at_risk",
      data: { form_code: "gad_7", score: 21, responses: { gad_1: "3", gad_functional: "very" } },
    });
    expect(screenerRecord("phq_9", { ...answers("phq", 9, "1"), phq_1: "2" })).toMatchObject({ result: "Score 10 — Moderate depression", status: "needs_follow_up" });
    expect(screenerRecord("phq_9", answers("phq", 9, "0"))?.status).toBe("on_track");
  });

  it("refuses an incomplete or malformed form", () => {
    expect(screenerRecord("gad_7", answers("gad", 6, "1"))).toBeNull();
    expect(screenerRecord("gad_7", { ...answers("gad", 7, "1"), gad_3: "4" })).toBeNull();
    expect(screenerRecord("phq_9", null)).toBeNull();
  });
});

describe("livelihood permissions", () => {
  it("gives a listed member only the livelihood actions that are ticked, and facility staff none", () => {
    const listed = resolveAccess({ admin: false, permissions: { view_records: true, assess_livelihood: true }, facilityCount: 0 });
    expect(listed).toMatchObject({ assessLivelihood: true, verifyLivelihood: false, manageLivelihood: false });
    expect(resolveAccess({ admin: false, permissions: null, facilityCount: 0 })).toMatchObject({ assessLivelihood: true, verifyLivelihood: true, manageLivelihood: true });
    expect(resolveAccess({ admin: false, permissions: null, facilityCount: 1, facilityStaff: true })).toMatchObject({ assessLivelihood: false, verifyLivelihood: false, manageLivelihood: false });
  });
});
