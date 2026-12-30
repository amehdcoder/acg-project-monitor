// Schemas shared by the operations the mobile app calls (src/routes/api/public/mobile/*).
// Installed phone builds depend on these shapes: change them additively (see the expo-backend-api skill).
import { z } from "zod/v4";

import { normalizeFormTheme, type FormThemeColors } from "@/lib/formTheme";

export const MobileOption = z.object({
  label: z.string(),
  value: z.string(),
  /** Set on cascading choices: the option is offered only while the parent question holds this value. */
  parentValue: z.string().nullable(),
  /** The colour of this choice's button once picked, where the web form colours its choices. */
  tone: z.string().nullable().default(null),
});

// ---------- A form's own design (the purpose-built web forms) ----------
// Added later than the questions: every field is optional with a default, so a phone holding an older copy of a
// form, or an older app version, reads the form as it always did.

/** A figure worked out from the answers, shown as the person types (a total, a score, a rate). */
export const MobileMeasure = z.object({
  /** sum: the numbers in `ids` added up. ratio: sum of `ids` over sum of `over`, as a percentage.
   *  share: of the answered questions in `ids`, the percentage answered `value`. points: `terms` scored. */
  kind: z.enum(["sum", "ratio", "share", "points"]),
  ids: z.array(z.string()).default([]),
  over: z.array(z.string()).default([]),
  value: z.string().nullable().default(null),
  terms: z
    .array(
      z.object({
        id: z.string(),
        /** Points by answer. */
        points: z.record(z.string(), z.number()).default({}),
        /** For a multiple choice: points by how many were ticked, highest `from` reached wins. */
        steps: z.array(z.object({ from: z.number(), points: z.number() })).default([]),
        max: z.number(),
        /** Answers that take the question out of the score altogether (not applicable, or not answered: ""). */
        skip: z.array(z.string()).default([]),
      }),
    )
    .default([]),
});

/** Something a section shows besides its questions, as the web form does: a table of boxes, totals, a score. */
export const MobileWidget = z.object({
  /** table: number boxes in rows and columns with totals. stats: coloured total tiles. meter: one score with its
   *  band. bars: rates against their targets. banner: an information strip. heading: a coloured sub-heading. */
  kind: z.enum(["table", "stats", "meter", "bars", "banner", "heading"]),
  title: z.string().nullable().default(null),
  note: z.string().nullable().default(null),
  color: z.string().nullable().default(null),
  tint: z.string().nullable().default(null),
  icon: z.string().nullable().default(null),
  columns: z.array(z.object({ label: z.string(), color: z.string().nullable().default(null) })).default([]),
  /** Each row names the questions its boxes answer, one per column. */
  rows: z.array(z.object({ label: z.string(), cells: z.array(z.string()) })).default([]),
  items: z.array(z.object({ label: z.string(), color: z.string().nullable().default(null), target: z.number().nullable().default(null), measure: MobileMeasure })).default([]),
  measure: MobileMeasure.nullable().default(null),
  bands: z.array(z.object({ from: z.number(), label: z.string(), color: z.string() })).default([]),
});

/** How a section is headed on the web form. */
export const MobileSectionDesign = z.object({
  icon: z.string().nullable().default(null),
  color: z.string().nullable().default(null),
  tint: z.string().nullable().default(null),
  /** The letter or number in the section's badge. */
  badge: z.string().nullable().default(null),
  subtitle: z.string().nullable().default(null),
  /** card: a white card with an icon and a capital title. badge: a tinted strip with a round badge.
   *  panel: a card with an icon tile, a numbered title and a subtitle. */
  style: z.enum(["card", "badge", "panel"]).default("card"),
  /** Shown as "score / most" beside the title. */
  score: MobileMeasure.nullable().default(null),
  /** A picture by name (the phone carries it) drawn beside the heading, as the web form's illustrated sections. */
  image: z.string().nullable().default(null),
});

/** A value the form works out itself, shown in place of typing while it applies, as the web form does. */
export const MobileDerive = z.object({
  /** sum: the first list in `sums` whose shown questions add up to more than zero. distance: kilometres between
   *  the two GPS answers named in `points`. Anything else (a newer form) derives nothing. */
  kind: z.string(),
  sums: z.array(z.array(z.string())).default([]),
  points: z.array(z.string()).default([]),
  /** Said under the value while it is worked out. */
  note: z.string().nullable().default(null),
  /** Never typed, even while there is nothing to work out. */
  locked: z.boolean().default(false),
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
  /** How the web form draws the answer: buttons, chips, switch, kpi, or cell (a box inside a table widget). */
  appearance: z.string().nullable().default(null),
  /** Buttons per row for a choice drawn as buttons. */
  columns: z.number().nullable().default(null),
  tone: z.string().nullable().default(null),
  icon: z.string().nullable().default(null),
  /** Set on a note that stands for something drawn: older app versions show the note's words instead. */
  widget: MobileWidget.nullable().default(null),
  // The web form's own behaviour beyond checks. Added later still: every one is optional.
  /** The answer a new entry starts with; "{year}" stands for the current year. */
  initial: z.string().nullable().default(null),
  derive: MobileDerive.nullable().default(null),
  /** Answers emptied when this one changes, as the web form empties what depended on it. */
  clears: z.array(z.string()).default([]),
  /** For a typed answer offered with a list to pick from: which list ("banks", "flhf", "settlement"). */
  suggest: z.string().nullable().default(null),
  /** The GPS question a picked suggestion fills in when the list knows where it is. */
  fills: z.string().nullable().default(null),
});

export const MobileGroup = z.object({
  id: z.string(),
  label: z.string(),
  relevant: z.string().nullable(),
  repeat: z.boolean(),
  questions: z.array(MobileQuestion),
  design: MobileSectionDesign.nullable().default(null),
});

export type MobileQuestionShape = z.input<typeof MobileQuestion>;
export type MobileGroupShape = z.input<typeof MobileGroup>;

type Raw = Record<string, unknown>;
const isObject = (value: unknown): value is Raw => !!value && typeof value === "object" && !Array.isArray(value);
const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : null);
const numberOrNull = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);

/**
 * The question's type as the phone draws it. A signature reaches the web builder under several names (an imported
 * XLSForm writes it as a picture with the signature or draw appearance, or as a drawing): each is signed on the phone.
 */
function questionType(raw: Raw): string {
  const type = (text(raw["type"]) ?? "text").toLowerCase() === "draw" ? "signature" : (text(raw["type"]) ?? "text");
  const appearance = (text(raw["appearance"]) ?? "").toLowerCase();
  if ((type === "image" || type === "photo") && /\b(signature|draw)\b/.test(appearance)) return "signature";
  return type;
}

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
    type: questionType(raw),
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

/** The web filler's own page: its header band, its steps and how its sections are drawn. */
export const MobileFormDesign = z.object({
  header: z.object({
    /** The band's gradient, and the colour of the words on it. */
    from: z.string(),
    to: z.string(),
    ink: z.string(),
    accent: z.string(),
    eyebrow: z.string().nullable().default(null),
    title: z.string(),
    subtitle: z.string().nullable().default(null),
    caption: z.string().nullable().default(null),
    /** Pictures by name: the phone app carries them (expo/assets/special). */
    image: z.string().nullable().default(null),
    /** backdrop: behind the words. card: a framed picture above them. */
    imageMode: z.enum(["backdrop", "card"]).default("backdrop"),
    leftLogo: z.string().nullable().default(null),
    rightLogo: z.string().nullable().default(null),
    icon: z.string().nullable().default(null),
  }),
  stepper: z.object({
    /** numbered: circles joined by a line. segments: one bar per step. chips: named pills. */
    kind: z.enum(["numbered", "segments", "chips"]),
    done: z.string(),
    doneInk: z.string(),
    active: z.string(),
    activeInk: z.string(),
    idle: z.string(),
    idleInk: z.string(),
    /** For chips: "icons" draws each step as a round icon over its number and name. */
    shape: z.string().nullable().default(null),
  }),
  /** The web form's steps, each showing one or more sections. A section named in no step gets a step of its own. */
  steps: z.array(z.object({ label: z.string(), icon: z.string().nullable().default(null), groups: z.array(z.string()) })),
  /** A faint picture behind the whole form. */
  watermark: z.string().nullable().default(null),
  nextLabel: z.string().default("Next"),
  /** The colour of the Next button, and of the last button. */
  nextColor: z.string().nullable().default(null),
  finishColor: z.string().nullable().default(null),
  /**
   * Two sets of the same sections filled in one at a time (facility and outreach), as the web's switch: a yes/no
   * question turns the second set on, and each step holding their sections offers the switch between them.
   */
  arms: z
    .object({
      /** The section holding the yes/no question and its detail; it is drawn as the switch, not as a section. */
      group: z.string(),
      question: z.string(),
      on: z.string().default("yes"),
      off: z.string().default("no"),
      /** A text question asked in the switch while the second set is on. */
      detail: z.string().nullable().default(null),
      label: z.string(),
      /** Shown while only the first set is recorded. */
      hint: z.string(),
      /** Follows "Now entering: <set>". */
      note: z.string(),
      sides: z.array(z.object({ key: z.string(), label: z.string(), icon: z.string().nullable().default(null), color: z.string(), groups: z.array(z.string()), count: MobileMeasure.nullable().default(null) })),
    })
    .nullable()
    .default(null),
  /** The web's submitted screen: its words once the server has the form, and what to sum up from the answers. */
  done: z
    .object({
      title: z.string(),
      message: z.string(),
      /** The button that starts another one. */
      again: z.string(),
      color: z.string(),
      tint: z.string(),
      /** Questions whose answers are named on the screen; one not answered is left out. */
      facts: z.array(z.string()).default([]),
      items: z.array(z.object({ label: z.string(), color: z.string().nullable().default(null), measure: MobileMeasure })).default([]),
    })
    .nullable()
    .default(null),
  /**
   * A section asked once per item, as many times as a count question says (the patients of a report). The form's
   * own sections hold the first `slots` of them, for app versions that do not know this; the phone makes the rest
   * from `template`, where "{n}" stands for the item's number in every id, label and rule.
   */
  repeats: z
    .array(
      z.object({
        /** The whole-number question that says how many there are. */
        count: z.string(),
        template: MobileGroup,
        slots: z.number().int(),
        max: z.number().int(),
        /** The fewest that may stay once added; 0 lets the last one be taken off. */
        min: z.number().int().default(1),
        /** The button that adds one more. */
        add: z.string(),
        /** The button that takes the last one off; "{n}" is its number. */
        remove: z.string(),
      }),
    )
    .default([]),
});

export const MobileForm = MobileFormSummary.extend({ groups: z.array(MobileGroup), theme: MobileFormTheme.nullable().default(null), design: MobileFormDesign.nullable().default(null) });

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
