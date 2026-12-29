// Schemas shared by the operations the mobile app calls (src/routes/api/public/mobile/*).
// Installed phone builds depend on these shapes: change them additively (see the expo-backend-api skill).
import { z } from "zod/v4";

import { normalizeFormTheme, type FormThemeColors } from "@/lib/formTheme";

export const MobileOption = z.object({
  label: z.string(),
  value: z.string(),
  /** Set on cascading choices: the option is offered only while the parent question holds this value. */
  parentValue: z.string().nullable(),
});

export const MobileQuestion = z.object({
  id: z.string(),
  name: z.string().nullable(),
  /** The web form's question type, passed through: text, number, select_one, select_multiple, date… */
  type: z.string(),
  label: z.string(),
  hint: z.string().nullable(),
  required: z.boolean(),
  relevant: z.string().nullable(),
  options: z.array(MobileOption),
  cascadeParentId: z.string().nullable(),
  min: z.number().nullable(),
  max: z.number().nullable(),
  step: z.number().nullable(),
  unit: z.string().nullable(),
  wholeNumber: z.boolean(),
  calculation: z.string().nullable(),
  defaultToday: z.boolean(),
  // The web form's own answer checks (src/lib/formFieldValidation.ts). Added later: phones with an older saved copy
  // of a form have none of them, so the phone reads each as optional.
  /** A date may lie in the future only when the form says so. */
  allowFuture: z.boolean().default(false),
  /** Earliest and latest day: "today", "yesterday", "tomorrow" or a date. */
  minDate: z.string().nullable().default(null),
  maxDate: z.string().nullable().default(null),
  /** The form's own format rule for the answer. */
  pattern: z.string().nullable().default(null),
  /** The form's own wording when a day falls outside its bounds. */
  message: z.string().nullable().default(null),
  /** The form's own wording when the answer is missing or in the wrong format. */
  constraintMessage: z.string().nullable().default(null),
});

export const MobileGroup = z.object({
  id: z.string(),
  label: z.string(),
  relevant: z.string().nullable(),
  repeat: z.boolean(),
  questions: z.array(MobileQuestion),
});

export type MobileQuestionShape = z.input<typeof MobileQuestion>;
export type MobileGroupShape = z.input<typeof MobileGroup>;

type Raw = Record<string, unknown>;
const isObject = (value: unknown): value is Raw => !!value && typeof value === "object" && !Array.isArray(value);
const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : null);
const numberOrNull = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);

/** Reads one stored question, in the web Form Builder's JSON, into the shape the phone renders. */
export function toMobileQuestion(raw: unknown, index: number): MobileQuestionShape | null {
  if (!isObject(raw)) return null;
  const id = text(raw["id"]) ?? text(raw["name"]);
  if (!id) return null;
  const validation = isObject(raw["validation"]) ? raw["validation"] : {};
  const number = isObject(raw["number"]) ? raw["number"] : {};
  const range = isObject(raw["range"]) ? raw["range"] : {};
  const dateSettings = isObject(raw["dateSettings"]) ? raw["dateSettings"] : {};
  const options = Array.isArray(raw["options"]) ? raw["options"] : [];
  return {
    id,
    name: text(raw["name"]),
    type: text(raw["type"]) ?? "text",
    label: text(raw["label"]) ?? `Question ${index + 1}`,
    hint: text(raw["hint"]),
    required: raw["required"] === true,
    relevant: text(raw["relevant"]),
    options: options.flatMap((option) => {
      if (typeof option === "string") return [{ label: option, value: option, parentValue: null }];
      if (!isObject(option)) return [];
      const value = text(option["value"]) ?? text(option["label"]);
      if (!value) return [];
      return [{ label: text(option["label"]) ?? value, value, parentValue: text(option["parentValue"]) }];
    }),
    cascadeParentId: text(raw["cascadeParentId"]),
    min: numberOrNull(validation["min"]),
    max: numberOrNull(validation["max"]),
    step: numberOrNull(range["step"]),
    unit: text(number["unit"]),
    wholeNumber: number["kind"] === "integer",
    calculation: text(raw["calculation"]),
    defaultToday: dateSettings["defaultTo"] === "today",
    allowFuture: validation["allowFuture"] === true,
    minDate: text(validation["minDate"]),
    maxDate: text(validation["maxDate"]),
    pattern: text(validation["regex"]),
    message: text(validation["message"]),
    constraintMessage: text(raw["constraintMessage"]),
  };
}

export function toMobileQuestions(raw: unknown): MobileQuestionShape[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((question, index) => {
    const mapped = toMobileQuestion(question, index);
    return mapped ? [mapped] : [];
  });
}

/** Forms store either groups of questions or a flat question list; the phone always gets groups. */
export function toMobileGroups(raw: unknown): MobileGroupShape[] {
  if (!Array.isArray(raw)) return [];
  const groups: MobileGroupShape[] = [];
  const loose: unknown[] = [];
  raw.forEach((item, index) => {
    if (isObject(item) && Array.isArray(item["questions"])) {
      groups.push({
        id: text(item["id"]) ?? `group-${index + 1}`,
        label: text(item["label"]) ?? text(item["name"]) ?? `Section ${index + 1}`,
        relevant: text(item["relevant"]),
        repeat: item["repeat"] === true,
        questions: toMobileQuestions(item["questions"]),
      });
    } else {
      loose.push(item);
    }
  });
  const looseQuestions = toMobileQuestions(loose);
  if (looseQuestions.length) {
    groups.unshift({ id: "questions", label: "Questions", relevant: null, repeat: false, questions: looseQuestions });
  }
  return groups;
}

export function countQuestions(groups: MobileGroupShape[]): number {
  return groups.reduce((total, group) => total + group.questions.filter((q) => q.type !== "note").length, 0);
}

const TOOL_KINDS = ["irf_kind", "bloomberg_kind", "seeclear_kind", "acsm_kind", "sbc_kind"];

/** Dashboards stored as forms are not something to fill in. */
export function isDashboardForm(settings: unknown): boolean {
  if (!isObject(settings)) return false;
  return TOOL_KINDS.some((key) => settings[key] === "dashboard");
}

/**
 * Forms the web app fills in through a purpose-built screen whose choices are not stored with the questions.
 * The phone's question-by-question layout would collect different answers, so these are listed but not opened.
 * The SARMAAN ACSM checklist is recognised by its name too, as the web app does.
 */
export function hasCustomLayout(settings: unknown, name = ""): boolean {
  if (/sarmaan\s+acsm\s*&\s*mda\s+supervision/i.test(name)) return true;
  if (!isObject(settings)) return false;
  return settings["sarmaan_acsm"] === true || TOOL_KINDS.some((key) => settings[key] === "form");
}

/** The one rule for whether the phone may open and send a form; listing, opening and sending all use it. */
export function isFillable(form: { name: string; settings: unknown; questions: unknown }): boolean {
  return !isDashboardForm(form.settings) && !hasCustomLayout(form.settings, form.name) && countQuestions(toMobileGroups(form.questions)) > 0;
}

export const MobileFormSummary = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string().nullable(),
  projectId: z.uuid(),
  projectName: z.string(),
  questionCount: z.number(),
  /** False for forms whose questions live in a custom web layout the phone does not have yet. */
  fillable: z.boolean(),
  requireLocation: z.boolean(),
  updatedAt: z.iso.datetime({ offset: true }),
});

const MobileThemeColors = z.object({
  background: z.string(),
  foreground: z.string(),
  card: z.string(),
  primary: z.string(),
  accent: z.string(),
  headerBg: z.string(),
  headerText: z.string(),
  border: z.string(),
});

/** A form's own look from the web Form Builder: what the web form filler applies, in units the phone draws. */
export const MobileFormTheme = z.object({
  density: z.enum(["compact", "comfortable", "spacious"]),
  /** Corner radius in points. */
  radius: z.number(),
  light: MobileThemeColors,
  dark: MobileThemeColors,
});

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const safeColors = (colors: FormThemeColors, fallback: FormThemeColors): FormThemeColors => {
  const out = { ...fallback };
  for (const key of Object.keys(fallback) as (keyof FormThemeColors)[]) {
    const value = colors[key];
    if (typeof value === "string" && HEX.test(value.trim())) out[key] = value.trim();
  }
  return out;
};

/** "0.75rem", "12px" or 12 as points, kept within what a card can carry. */
function radiusPoints(value: unknown): number {
  const match = /^(\d+(?:\.\d+)?)(rem|px)?$/.exec(String(value ?? "").trim());
  const points = match ? Number(match[1]) * (match[2] === "rem" ? 16 : 1) : 12;
  return Math.min(32, Math.max(0, Math.round(points)));
}

/** The form's own theme, or null when it uses the app's look (as the web does when the theme is off). */
export function toMobileTheme(settings: unknown): z.input<typeof MobileFormTheme> | null {
  if (!isObject(settings) || !isObject(settings["theme"])) return null;
  const theme = normalizeFormTheme(settings["theme"]);
  if (!theme.enabled) return null;
  const defaults = normalizeFormTheme(null);
  return {
    density: theme.density === "compact" || theme.density === "spacious" ? theme.density : "comfortable",
    radius: radiusPoints(theme.radius),
    light: safeColors(theme.light, defaults.light),
    dark: safeColors(theme.dark, defaults.dark),
  };
}

export const MobileForm = MobileFormSummary.extend({ groups: z.array(MobileGroup), theme: MobileFormTheme.nullable().default(null) });

export const MobileStatusOption = z.object({ value: z.string(), label: z.string(), tone: z.string() });

export const MobileComponent = z.object({
  key: z.string(),
  label: z.string(),
  /** "H S% L%" as the web stores it. */
  color: z.string().nullable(),
  services: z.array(z.string()),
  questions: z.array(MobileQuestion),
  /** True for the Documents area, which is recorded with files and a signed consent instead of a result. Absent from older servers. */
  documents: z.boolean().optional(),
});

export const MobileSection = z.object({
  id: z.string(),
  label: z.string(),
  questions: z.array(MobileQuestion),
});

export const MobileBeneficiarySummary = z.object({
  id: z.uuid(),
  caseId: z.string(),
  fullName: z.string(),
  status: z.string(),
  riskLevel: z.string().nullable(),
  place: z.string().nullable(),
  nextFollowUpDate: z.string().nullable(),
  updatedAt: z.iso.datetime({ offset: true }),
});

export const MobileService = z.object({
  id: z.uuid(),
  componentKey: z.string(),
  componentLabel: z.string(),
  serviceName: z.string().nullable(),
  serviceDate: z.string(),
  status: z.string(),
  result: z.string().nullable(),
});

const iso = (value: string): string => new Date(value).toISOString();
export const toIso = iso;

export function placeOf(row: { village: string | null; ward: string | null; lga: string | null; state: string | null }): string | null {
  const parts = [row.village, row.ward, row.lga, row.state].filter((part): part is string => !!part && !!part.trim());
  // Village and ward often repeat each other; keep the two most local distinct names plus the State.
  const distinct = parts.filter((part, index) => parts.findIndex((other) => other.toLowerCase() === part.toLowerCase()) === index);
  return distinct.length ? distinct.slice(0, 3).join(", ") : null;
}
