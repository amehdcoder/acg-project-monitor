// Livelihood on the phone: the Graduation pathway, the vulnerability assessment, home verification and the
// follow-up lists. Client-safe: no server imports. The questionnaire, scoring and stages are the web app's own
// (`livelihoodScoring`, `livelihoodObservation`, `graduation`), so both record the same thing.
import { z } from "zod/v4";

import { componentKind } from "@/lib/programmeModule/componentOutcomes";
import { GRADUATION_STAGES } from "@/lib/programmeModule/graduation";
import { FINDINGS, OBSERVATION_FIELDS, RECOMMENDATIONS, VERIFIER_ROLES } from "@/lib/programmeModule/livelihoodObservation";
import { ASSESSMENT_SECTIONS, BAND_LABELS } from "@/lib/programmeModule/livelihoodScoring";

/** A home verification needs at least this many observations before it can be used; the web's rule. */
export const MIN_OBSERVATIONS = 5;
/** Findings that mean the verifier was inside the home and saw it. */
export const HOME_FINDINGS = ["confirmed", "worse", "better"];

/** Support that repeats: the stage's own name gives the rhythm, and a household is due once it has lapsed. */
export const RECURRING_STAGES = GRADUATION_STAGES.flatMap((stage) =>
  /^monthly\b/i.test(stage) ? [{ stage, everyDays: 31 }] : /^quarterly\b/i.test(stage) ? [{ stage, everyDays: 92 }] : [],
);

export const isLivelihoodComponent = (component: { key: string; label?: string | undefined }): boolean =>
  componentKind(component.key, component.label) === "livelihood";

const Choice = z.object({ value: z.string(), label: z.string() });

/** What the phone needs to record Livelihood in one project; sent with the records set-up and kept for offline use. */
export const LivelihoodSetup = z.object({
  componentKey: z.string(),
  componentLabel: z.string(),
  access: z.object({
    /** Fill in the vulnerability assessment. */
    assess: z.boolean(),
    /** Record a home verification visit. */
    verify: z.boolean(),
    /** Decide who is not selected. */
    manage: z.boolean(),
    /** Record a delivery stage as a service. */
    recordStage: z.boolean(),
  }),
  stages: z.array(z.string()),
  sections: z.array(
    z.object({
      title: z.string(),
      intro: z.string(),
      fields: z.array(z.object({ name: z.string(), label: z.string(), hint: z.string().nullable(), type: z.string(), options: z.array(Choice) })),
    }),
  ),
  observations: z.array(
    z.object({ name: z.string(), label: z.string(), hint: z.string().nullable(), options: z.array(Choice.extend({ weight: z.number() })) }),
  ),
  findings: z.array(Choice),
  recommendations: z.array(Choice),
  verifierRoles: z.array(Choice),
  minObservations: z.number(),
});

type Setup = z.input<typeof LivelihoodSetup>;

export function livelihoodSetup(component: { key: string; label: string }, access: Setup["access"]): Setup {
  return {
    componentKey: component.key,
    componentLabel: component.label,
    access,
    stages: [...GRADUATION_STAGES],
    sections: ASSESSMENT_SECTIONS.map((section) => ({
      title: section.title,
      intro: section.intro,
      fields: section.fields.map((field) => ({
        name: field.name,
        label: field.label,
        hint: field.hint ?? null,
        type: field.type,
        options: (field.options ?? []).map((option) => ({ value: option.value, label: option.label })),
      })),
    })),
    observations: OBSERVATION_FIELDS.map((field) => ({ name: field.name, label: field.label, hint: field.hint ?? null, options: field.options.map((option) => ({ ...option })) })),
    findings: FINDINGS.map((item) => ({ value: item.value, label: item.label })),
    recommendations: RECOMMENDATIONS.map((item) => ({ ...item })),
    verifierRoles: VERIFIER_ROLES.map((item) => ({ ...item })),
    minObservations: MIN_OBSERVATIONS,
  };
}

const RESIDENCE = ["res_state", "res_lga", "res_ward", "res_community"];

/** Keeps only answers to questions the assessment asks, as text the scoring reads. */
export function cleanAssessmentAnswers(raw: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  const keep = (name: string, value: unknown, max: number) => {
    if (typeof value !== "string" && typeof value !== "number") return;
    const text = String(value).trim();
    if (text) out[name] = text.slice(0, max);
  };
  for (const name of RESIDENCE) keep(name, raw[name], 120);
  for (const section of ASSESSMENT_SECTIONS) {
    for (const field of section.fields) {
      const value = raw[field.name];
      if (field.type === "select") {
        if (field.options?.some((option) => option.value === value)) out[field.name] = String(value);
      } else if (field.type === "number") {
        const number = Number(value);
        if (value !== "" && value !== null && value !== undefined && Number.isFinite(number) && number >= 0 && number <= 100000) out[field.name] = String(number);
      } else keep(field.name, value, 2000);
    }
  }
  return out;
}

/** Keeps only observations the verification form offers. */
export function cleanObservations(raw: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const field of OBSERVATION_FIELDS) {
    const value = raw[field.name];
    if (field.options.some((option) => option.value === value)) out[field.name] = String(value);
  }
  return out;
}

export const bandLabel = (band: string | null | undefined): string | null => (band && band in BAND_LABELS ? BAND_LABELS[band as keyof typeof BAND_LABELS] : null);

export const LivelihoodList = z.enum(["assess", "verify", "stage"]);
export type LivelihoodListKey = z.infer<typeof LivelihoodList>;

export const LivelihoodWorkRow = z.object({
  id: z.uuid(),
  caseId: z.string(),
  fullName: z.string(),
  place: z.string().nullable(),
  /** Why the person is on the list, in one line. */
  line: z.string(),
  /** The day the person has been waiting since, when known. */
  since: z.string().nullable(),
  /** True when repeating support has lapsed. */
  overdue: z.boolean(),
});

export const LivelihoodCounts = z.object({ assess: z.number(), verify: z.number(), stage: z.number() });

export const StageProgress = z.object({ stage: z.string(), count: z.number(), lastDate: z.string().nullable() });

export interface PathwayFacts {
  /** The Graduation step: mapped, verified, selected, not_selected, or null when the person is not on the pathway. */
  status: string | null;
  mappedAt: string | null;
  decidedAt: string | null;
  assessed: boolean;
  /** A home verification visit is on record. */
  verified: boolean;
  /** Recorded livelihood services by lower-case name. */
  recorded: Record<string, { n: number; last: string | null }>;
}

export function stageProgress(recorded: PathwayFacts["recorded"]): z.infer<typeof StageProgress>[] {
  return GRADUATION_STAGES.map((stage) => {
    const hit = recorded[stage.trim().toLowerCase()];
    return { stage, count: hit?.n ?? 0, lastDate: hit?.last ?? null };
  });
}

export const pathwayPercent = (progress: { count: number }[]): number =>
  progress.length ? Math.round((progress.filter((item) => item.count > 0).length / progress.length) * 100) : 0;

const DAY = 86_400_000;
const daysBetween = (from: string, to: string): number => Math.round((Date.parse(`${to.slice(0, 10)}T00:00:00Z`) - Date.parse(`${from.slice(0, 10)}T00:00:00Z`)) / DAY);
const day = (value: string | null): string | null => (value && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null);

export interface LivelihoodTask {
  list: LivelihoodListKey;
  line: string;
  since: string | null;
  overdue: boolean;
}

/**
 * What is still owed to one person on the Graduation pathway:
 * - mapped, so the vulnerability assessment is missing or unfinished;
 * - verified or selected with no home verification visit on record;
 * - selected with repeating support that has lapsed, or a delivery stage not yet recorded.
 * A person who was not selected, or who has every stage recorded, is owed nothing.
 */
export function livelihoodTasks(facts: PathwayFacts, today: string): LivelihoodTask[] {
  const tasks: LivelihoodTask[] = [];
  const status = facts.status ?? (facts.assessed ? "mapped" : null);
  if (!status || status === "not_selected") return tasks;
  if (status === "mapped") {
    tasks.push({
      list: "assess",
      line: facts.assessed ? "Assessment started — finish every section" : "Mapped — vulnerability assessment not done",
      since: day(facts.mappedAt),
      overdue: false,
    });
    return tasks;
  }
  if (!facts.verified) {
    tasks.push({ list: "verify", line: status === "selected" ? "Selected — home verification visit not recorded" : "Home verification visit not recorded", since: day(facts.decidedAt ?? facts.mappedAt), overdue: false });
  }
  if (status !== "selected") return tasks;
  const progress = stageProgress(facts.recorded);
  const next = progress.find((item) => item.count === 0) ?? null;
  // Every stage recorded: the household has completed the pathway.
  if (!next) return tasks;
  const lapsed = RECURRING_STAGES.flatMap(({ stage, everyDays }) => {
    const done = progress.find((item) => item.stage === stage);
    return done?.lastDate && daysBetween(done.lastDate, today) > everyDays ? [{ stage, last: done.lastDate }] : [];
  }).sort((a, b) => a.last.localeCompare(b.last))[0];
  if (lapsed) tasks.push({ list: "stage", line: `${lapsed.stage} is due again`, since: lapsed.last, overdue: true });
  else {
    const last = progress.map((item) => item.lastDate ?? "").filter(Boolean).sort().pop() ?? null;
    tasks.push({ list: "stage", line: `Next stage: ${next.stage}`, since: last ?? day(facts.decidedAt), overdue: false });
  }
  return tasks;
}

export const LivelihoodPathway = z.object({
  id: z.uuid(),
  projectId: z.uuid(),
  fullName: z.string(),
  caseId: z.string(),
  residence: z.object({ state: z.string(), lga: z.string(), ward: z.string(), community: z.string() }),
  /** Mapped, verified, selected, not_selected; null when the person is not on the pathway yet. */
  status: z.string().nullable(),
  reason: z.string().nullable(),
  assessment: z
    .object({
      id: z.uuid(),
      assessedOn: z.string(),
      vulnerability: z.number(),
      readiness: z.number(),
      band: z.string().nullable(),
      bandLabel: z.string().nullable(),
      package: z.string().nullable(),
      answers: z.record(z.string(), z.string()),
    })
    .nullable(),
  verification: z
    .object({ id: z.uuid(), visitDate: z.string(), findingLabel: z.string(), recommendationLabel: z.string().nullable(), observedScore: z.number().nullable(), verifierName: z.string().nullable() })
    .nullable(),
  /** The score the home visit is compared with. */
  predicted: z.number(),
  stages: z.array(StageProgress),
  percent: z.number(),
  nextStage: z.string().nullable(),
  /** What is still owed to this person, most pressing first. */
  owed: z.array(z.string()),
});

export const AssessmentResult = z.object({
  id: z.uuid(),
  vulnerability: z.number(),
  readiness: z.number(),
  band: z.string(),
  bandLabel: z.string(),
  package: z.string(),
  completeness: z.number(),
  /** The Graduation step after this assessment. */
  status: z.string(),
  reason: z.string().nullable(),
});
