// Livelihood on the phone, as plain rules: the follow-up lists, what a home visit scores and what a form still
// needs. The observation score mirrors the web's `scoreObservation`; the server works every score out again.

export type LivelihoodListKey = "assess" | "verify" | "stage";

export const LIVELIHOOD_LISTS: Record<LivelihoodListKey, { title: string; detail: string; intro: string; empty: string; emptyDetail: string }> = {
  assess: {
    title: "Assessment needed",
    detail: "Mapped, vulnerability assessment not finished",
    intro: "Households mapped for Livelihood whose vulnerability assessment is missing or unfinished. Longest waiting first.",
    empty: "No assessments waiting",
    emptyDetail: "Mapped households without a finished vulnerability assessment appear here.",
  },
  verify: {
    title: "Home verification due",
    detail: "Assessed, no verification visit recorded",
    intro: "Households that are verified on paper or selected, with no home verification visit recorded. Longest waiting first.",
    empty: "No home visits waiting",
    emptyDetail: "Assessed households still owed a verification visit appear here.",
  },
  stage: {
    title: "Stage or support due",
    detail: "Selected, next stage or repeating support owed",
    intro: "Selected households with a stage not yet recorded, or with monthly or quarterly support that has lapsed. Lapsed support first.",
    empty: "No stages waiting",
    emptyDetail: "Selected households appear here until every stage of the pathway is recorded.",
  },
};

export const STEP_LABEL: Record<string, string> = { mapped: "Mapped", verified: "Verified", selected: "Selected", not_selected: "Not selected" };

/** Findings that mean the verifier was inside the home and saw it. */
export const HOME_FINDINGS = ["confirmed", "worse", "better"];

export interface Observation {
  name: string;
  options: { value: string; weight: number }[];
}

/** What was seen at the home, 0–100, and how many things were recorded. */
export function scoreObservation(fields: Observation[], observed: Record<string, string>): { score: number; answered: number } {
  const weights = fields.flatMap((field) => {
    const option = field.options.find((item) => item.value === observed[field.name]);
    return option ? [option.weight] : [];
  });
  if (!weights.length) return { score: 0, answered: 0 };
  const mean = weights.reduce((a, b) => a + b, 0) / weights.length;
  const worst = Math.max(...weights);
  return { score: Math.round(Math.max(0, Math.min(1, mean * 0.7 + worst * 0.3)) * 100), answered: weights.length };
}

/** The finding a visit points to: ten points either side of the expected score is a different picture. */
export function suggestedFinding(seen: { score: number; answered: number }, predicted: number): string {
  if (!seen.answered) return "confirmed";
  const gap = seen.score - predicted;
  return gap >= 10 ? "worse" : gap <= -10 ? "better" : "confirmed";
}

/** Reasons a home verification cannot be saved yet; null when it can. */
export function verificationProblem(
  input: { visitDate: string; verifierRole: string; verifierName: string; finding: string; recommendation: string; answered: number; minObservations: number },
  today: string,
): string | null {
  if (!input.verifierRole) return "Choose who made the visit.";
  if (!input.verifierName.trim()) return "Enter the name of the person who visited.";
  if (input.visitDate > today) return "The visit date cannot be in the future.";
  if (!input.finding) return "Choose what the visit found.";
  if (HOME_FINDINGS.includes(input.finding) && input.answered < input.minObservations) return `Record at least ${input.minObservations} things you saw before saving.`;
  if (!input.recommendation) return "Choose a recommendation.";
  return null;
}

/** How many of the assessment's questions have an answer. */
export function answeredFields(sections: { fields: { name: string }[] }[], answers: Record<string, string>): { answered: number; total: number } {
  const names = sections.flatMap((section) => section.fields.map((field) => field.name));
  return { answered: names.filter((name) => (answers[name] ?? "").trim() !== "").length, total: names.length };
}
