import { describe, expect, it } from "bun:test";

import { answeredCount, scoreScreener, screenerForService, SCREENERS } from "./screeners";

const all = (prefix: string, count: number, value: string) => Object.fromEntries(Array.from({ length: count }, (_, i) => [`${prefix}_${i + 1}`, value]));

describe("mental health screening forms", () => {
  it("opens for a service named after GAD-7 or PHQ-9 and for nothing else", () => {
    expect(screenerForService("GAD-7 assessment")).toBe("gad_7");
    expect(screenerForService("PHQ-9 assessment")).toBe("phq_9");
    expect(screenerForService("Counselling session")).toBeNull();
    expect(screenerForService(null)).toBeNull();
  });

  it("asks seven anxiety questions and nine depression questions", () => {
    expect(SCREENERS.gad_7.items).toHaveLength(7);
    expect(SCREENERS.phq_9.items).toHaveLength(9);
    expect(answeredCount(SCREENERS.gad_7, { gad_1: "0", gad_2: "3", gad_3: "" })).toBe(2);
  });

  it("scores GAD-7 by the standard bands", () => {
    expect(scoreScreener("gad_7", all("gad", 7, "0"))).toMatchObject({ score: 0, severity: "Minimal anxiety", status: "on_track" });
    expect(scoreScreener("gad_7", { ...all("gad", 7, "0"), gad_1: "3", gad_2: "2" })).toMatchObject({ score: 5, severity: "Mild anxiety" });
    expect(scoreScreener("gad_7", { ...all("gad", 7, "1"), gad_1: "3", gad_2: "2" })).toMatchObject({ score: 10, severity: "Moderate anxiety", status: "needs_follow_up" });
    expect(scoreScreener("gad_7", all("gad", 7, "3"))).toMatchObject({ score: 21, severity: "Moderate to severe anxiety", status: "at_risk" });
  });

  it("scores PHQ-9 by the standard bands and flags thoughts of self-harm", () => {
    expect(scoreScreener("phq_9", all("phq", 9, "0"))).toMatchObject({ score: 0, severity: "Minimal depression", urgent: false });
    expect(scoreScreener("phq_9", all("phq", 9, "1"))).toMatchObject({ score: 9, severity: "Mild depression", urgent: true });
    expect(scoreScreener("phq_9", { ...all("phq", 9, "2"), phq_9: "0" })).toMatchObject({ score: 16, severity: "Moderately severe depression", status: "at_risk", urgent: false });
    expect(scoreScreener("phq_9", all("phq", 9, "3"))).toMatchObject({ score: 27, severity: "Severe depression" });
    expect(scoreScreener("phq_9", { ...all("phq", 9, "0"), phq_9: "1" }).interpretation).toContain("assess suicide risk immediately");
  });
});
