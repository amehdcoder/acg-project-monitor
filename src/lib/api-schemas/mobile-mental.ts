// GAD-7 and PHQ-9 recorded from the phone as a service. Client-safe: no server imports. The questions, scoring
// and the status a score gives are the web app's (`MentalHealthServiceForm`, `standardAssessments/definitions`).
import { scoreAssessment, STANDARD_ASSESSMENTS } from "@/lib/standardAssessments/definitions";

export type ScreenerCode = "gad_7" | "phq_9";

/** The screening form a service name stands for, as the web app decides it. */
export function screenerForService(serviceName: string | null | undefined): ScreenerCode | null {
  const name = (serviceName ?? "").toLowerCase();
  if (name.includes("gad")) return "gad_7";
  if (name.includes("phq")) return "phq_9";
  return null;
}

const FREQUENCIES = new Set(["0", "1", "2", "3"]);
const DIFFICULTIES = new Set(["not", "somewhat", "very", "extremely"]);

export interface ScreenerRecord {
  result: string;
  status: "at_risk" | "needs_follow_up" | "on_track";
  data: { form_code: ScreenerCode; responses: Record<string, string>; score: number; severity: string; interpretation: string };
}

/**
 * What a completed screening form is stored as. Null when a scored question is unanswered or holds anything but
 * 0–3: an incomplete form has no score.
 */
export function screenerRecord(code: ScreenerCode, raw: unknown): ScreenerRecord | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const given = raw as Record<string, unknown>;
  const definition = STANDARD_ASSESSMENTS[code];
  const responses: Record<string, string> = {};
  for (const item of definition.items) {
    const value = String(given[item.id] ?? "");
    if (!FREQUENCIES.has(value)) return null;
    responses[item.id] = value;
  }
  for (const item of definition.closing ?? []) {
    const value = given[item.id];
    if (typeof value !== "string" || !value.trim()) continue;
    if (item.type === "select_one" ? DIFFICULTIES.has(value) : value.length <= 500) responses[item.id] = value.trim();
  }
  const scored = scoreAssessment(code, responses);
  return {
    result: `Score ${scored.score} — ${scored.severity}`,
    status: scored.score >= 15 ? "at_risk" : scored.score >= 10 ? "needs_follow_up" : "on_track",
    data: { form_code: code, responses, score: scored.score, severity: scored.severity, interpretation: scored.interpretation },
  };
}
