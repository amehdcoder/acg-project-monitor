import { describe, expect, it } from "vitest";
import { cumulativeTarget, detectMeasure, figuresFromRow, NO_FIGURES, ownContribution, reportValue, trainingNarrative, trainingStatus, type TrainingActivity, type TrainingFigures } from "./trainingIndicator";

const act = (indicator: string, extra: Partial<TrainingActivity> = {}): TrainingActivity => ({ code: "A1", title: "Training of Trainers", indicator, targets: ["15", "0", "0", "0"], totalTarget: "15", ...extra });
const figures: TrainingFigures = { participants: 12, preCount: 12, postCount: 10, paired: 10, improved: 8, passed: 9, meanPre: 50, meanPost: 78, meanGain: 28, quizCount: 1, lastAt: "2026-12-30T06:00:00Z" };

describe("how a training indicator is counted", () => {
  it("counts people who improved for a knowledge-change indicator with a number target", () => {
    expect(detectMeasure(act("Change in participant knowledge"))).toBe("improved");
    expect(reportValue(act("Change in participant knowledge"), figures)).toBe(8);
  });
  it("counts each person once for a number-trained indicator", () => {
    expect(detectMeasure(act("Number of health workers trained"))).toBe("trained");
    expect(trainingStatus(act("Number of health workers trained"), figures).valueText).toBe("12");
  });
  it("reports the average gain for a percentage knowledge indicator", () => {
    const a = act("% change in participant knowledge", { isPercent: true, targets: ["0.2"], totalTarget: "0.2" });
    const status = trainingStatus(a, figures);
    expect(status.measure).toBe("gain");
    expect(status.valueText).toBe("+28 pts");
    expect(status.target).toBe(20);
    expect(status.reached).toBe(true);
  });
  it("reports shares of people for pass and improvement percentages", () => {
    expect(detectMeasure(act("Percentage of trainees passing the post-test", { isPercent: true }))).toBe("passed_pct");
    expect(detectMeasure(act("% of participants with improved knowledge", { isPercent: true }))).toBe("improved_pct");
    expect(reportValue(act("Percentage of trainees passing the post-test", { isPercent: true }), figures)).toBe(90);
    expect(reportValue(act("% of participants with improved knowledge", { isPercent: true }), figures)).toBe(80);
  });
  it("gives a qualitative indicator a narrative and no number", () => {
    const a = act("Trainers demonstrate confidence in delivering integrated services", { targets: [null, null], totalTarget: "Qualitative" });
    const status = trainingStatus(a, figures);
    expect(status.measure).toBe("narrative");
    expect(status.value).toBeNull();
    expect(status.valueText).toBe("");
    expect(status.target).toBeNull();
    expect(status.narrative).toContain("12 people have taken part so far");
    expect(status.narrative).toContain("from 50% to 78%");
    expect(reportValue(a, figures)).toBeNull();
  });
  it("lets the administrator's choice override the wording", () => {
    expect(trainingStatus(act("Change in participant knowledge"), figures, "trained").value).toBe(12);
    expect(trainingStatus(act("Change in participant knowledge"), figures, "nonsense").measure).toBe("improved");
  });
  it("measures progress against the whole-project target and caps it", () => {
    const status = trainingStatus(act("Number of persons trained", { targets: ["0", "55", "55"], totalTarget: undefined }), figures);
    expect(status.target).toBe(110);
    expect(status.progress).toBeCloseTo(12 / 110);
    expect(cumulativeTarget(act("x", { targets: [], totalTarget: "" }), false)).toBeNull();
  });
  it("shows no percentage before anyone has taken both tests", () => {
    const early = { ...NO_FIGURES, participants: 3, preCount: 3, meanPre: 40 };
    expect(trainingStatus(act("% change in knowledge", { isPercent: true }), early).valueText).toBe("—");
    expect(trainingNarrative(early)).toContain("3 people have sat the Pre-test so far, with an average score of 40%");
    expect(trainingNarrative(NO_FIGURES)).toContain("No one has completed");
  });
  it("reads database rows and tells the person their own part", () => {
    expect(figuresFromRow({ participants: "4", pre_count: 4, post_count: "2", paired: 2, improved: 1, passed: 2, mean_pre: "41.5", mean_post: null, mean_gain: "10", quiz_count: 1, last_at: null })).toMatchObject({ participants: 4, postCount: 2, meanPre: 41.5, meanPost: null, meanGain: 10 });
    expect(ownContribution("pre_test", 60, null)).toContain("starting point");
    expect(ownContribution("post_test", 85, 60)).toContain("up 25 points");
    expect(ownContribution("post_test", 50, 60)).toContain("beside your Pre-test score of 60%");
  });
});
