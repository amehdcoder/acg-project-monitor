import { describe, expect, it } from "vitest";

import { toQuizTraining } from "@/lib/api-schemas/mobile-quiz";
import { toTrainingIndicators } from "@/lib/quizAssessments/trainingIndicator";

const metrics = { activity_code: "A3", measure: null, quiz_count: 1, participants: 12, pre_count: 12, post_count: 10, paired: 10, improved: 8, passed: 9, mean_pre: 50, mean_post: 78, mean_gain: 28, last_at: "2026-12-30T06:00:00Z" };
const row = (activity: Record<string, unknown> | null, extra: Record<string, unknown> = {}) => ({ code: "A3", activity, result: "Capacity strengthened", objective: "SO1", metrics: { ...metrics, ...extra }, quizzes: [{ id: "q", title: "ToT assessment", open: "post_test", published: true }] });

describe("the training a phone shows at the end of a test", () => {
  it("names the logframe training and its indicator's value with the person's own score", () => {
    const [indicator] = toTrainingIndicators([row({ code: "A3", title: "Training of Trainers", indicator: "Change in participant knowledge", targets: ["15", "0"], totalTarget: "15" })]);
    const shown = toQuizTraining(indicator!, "post_test", 85, 60);
    expect(shown).toMatchObject({ code: "A3", title: "Training of Trainers", indicator: "Change in participant knowledge", result: "Capacity strengthened", kind: "count", value: 8, valueText: "8", targetText: "15", people: 12, reached: false });
    expect(shown.progress).toBeCloseTo(8 / 15);
    expect(shown.yours).toContain("85%");
    expect(shown.yours).toContain("up 25 points");
  });
  it("gives a qualitative indicator its result in words and no value", () => {
    const [indicator] = toTrainingIndicators([row({ code: "A3", title: "Mentoring of facility teams", indicator: "Facility teams apply person-centred care in practice", targets: [null], totalTarget: "" })]);
    const shown = toQuizTraining(indicator!, "pre_test", 40, null);
    expect(shown.kind).toBe("narrative");
    expect(shown.value).toBeNull();
    expect(shown.valueText).toBe("");
    expect(shown.targetText).toBeNull();
    expect(shown.story).toContain("12 people have taken part so far");
    expect(shown.yours).toContain("starting point");
  });
  it("follows the administrator's way of counting and survives an activity removed from the logframe", () => {
    const [chosen] = toTrainingIndicators([row({ code: "A3", title: "ToT", indicator: "Change in participant knowledge", totalTarget: "15" }, { measure: "trained" })]);
    expect(chosen!.status.value).toBe(12);
    const [gone] = toTrainingIndicators([row(null)]);
    expect(gone!.inLogframe).toBe(false);
    expect(gone!.activity.title).toBe("Activity A3");
    expect(toTrainingIndicators("nonsense")).toEqual([]);
  });
});
