// How each purpose-built form is drawn on the phone, taken from its web filler (src/components/Bloomberg, BMZ,
// SeeClear, Sarmaan, EyeReport, IRF, ACSM, SBC): header band, steps, section headings, coloured choice buttons,
// tables of boxes and the live totals and scores. Plain data: the phone app draws it (expo/components/form/design.tsx)
// and carries the pictures named here (expo/assets/special). Keep it in step with the web fillers.
import type { z } from "zod/v4";

import { AVAIL_OPTIONS } from "@/lib/bmz/definition";
import { getCategoryForm } from "@/lib/irf/categoryForms";
import { ACSM_FIELD, AWARENESS_SAMPLE_SIZE, AWARENESS_TARGETS } from "@/lib/sarmaan/acsmChecklist";
import { EQUIP_STATUS_META, EQUIPMENT_ITEMS, GENERAL_QUESTIONS, HR_QUESTIONS, INFRA_QUESTIONS, type EquipStatus, type YesNoQ } from "@/lib/seeclear/definition";

import type { MobileFormDesign, MobileGroupShape, MobileMeasure, MobileQuestionShape, MobileSectionDesign, MobileWidget } from "./mobile";

export type Design = z.input<typeof MobileFormDesign>;
export type Measure = z.input<typeof MobileMeasure>;
export type Widget = z.input<typeof MobileWidget>;
type Section = z.input<typeof MobileSectionDesign>;

/** One set of colours per form, the same in light and dark: the web fillers each have a single look. */
export interface Palette {
  background: string;
  foreground: string;
  card: string;
  primary: string;
  accent: string;
  headerBg: string;
  headerText: string;
  border: string;
}

// Icons are named "ios|android": an SF Symbol and the Material Symbol that stands for it.
const ICON = {
  school: "building.columns|account_balance",
  verify: "checklist|checklist",
  photo: "photo|image",
  camera: "camera|photo_camera",
  person: "person|person",
  people: "person.2|group",
  training: "graduationcap|school",
  care: "stethoscope|stethoscope",
  list: "list.clipboard|assignment",
  comment: "text.bubble|chat",
  building: "building.2|apartment",
  eye: "eye|visibility",
  pin: "mappin.and.ellipse|location_on",
  megaphone: "megaphone|campaign",
  pill: "pills|medication",
  heart: "heart.text.square|monitor_heart",
  doc: "doc.text|description",
  check: "checkmark.seal|verified",
  layers: "square.stack.3d.up|layers",
  gauge: "gauge.with.dots.needle.50percent|speed",
  sliders: "slider.horizontal.3|tune",
  chart: "chart.bar|bar_chart",
  clip: "paperclip|attach_file",
  access: "figure.roll|accessible",
  scissors: "scissors|content_cut",
  glasses: "eyeglasses|eyeglasses",
  arrow: "arrow.right|arrow_forward",
  scan: "eye.circle|visibility",
  sign: "signature|draw",
  sheet: "tablecells|table_chart",
  home: "house|home",
  chat: "bubble.left.and.bubble.right|forum",
  landmark: "building.columns|account_balance",
  community: "person.3|groups",
} as const;

const GREEN = "#16a34a";
const RED = "#dc2626";
const AMBER = "#f59e0b";
const SLATE = "#94a3b8";

export const SEX_COLUMNS = [
  { label: "Male", color: "#2563eb" },
  { label: "Female", color: "#db2777" },
];

// ---------- building blocks the form definitions use ----------

const noteOf = (id: string, label: string, widget: Widget, relevant: string | null = null): MobileQuestionShape => ({
  id,
  name: id,
  type: "note",
  label,
  hint: null,
  required: false,
  relevant,
  options: [],
  cascadeParentId: null,
  min: null,
  max: null,
  step: null,
  unit: null,
  wholeNumber: false,
  calculation: null,
  defaultToday: false,
  widget,
});

/**
 * Number boxes laid out as the web lays them: a row per line, a column per sex or band, with the totals worked out.
 * The boxes stay ordinary questions (checked, saved and sent as before); an older app version lists them one by one.
 */
export function table(id: string, title: string, columns: { label: string; color?: string | null }[], rows: { label: string; cells: MobileQuestionShape[] }[], extra: { relevant?: string | null; color?: string | null; tint?: string | null; icon?: string | null; note?: string | null } = {}): MobileQuestionShape[] {
  const relevant = extra.relevant ?? null;
  return [
    noteOf(
      id,
      title,
      {
        kind: "table",
        title,
        note: extra.note ?? null,
        color: extra.color ?? null,
        tint: extra.tint ?? null,
        icon: extra.icon ?? null,
        columns: columns.map((column) => ({ label: column.label, color: column.color ?? null })),
        rows: rows.map((row) => ({ label: row.label, cells: row.cells.map((cell) => cell.id) })),
      },
      relevant,
    ),
    ...rows.flatMap((row) => row.cells.map((cell) => ({ ...cell, appearance: "cell", relevant: cell.relevant ?? relevant }))),
  ];
}

export const sum = (ids: string[]): Measure => ({ kind: "sum", ids });
export const stats = (id: string, label: string, items: { label: string; color: string; measure: Measure }[], relevant: string | null = null): MobileQuestionShape => noteOf(id, label, { kind: "stats", items }, relevant);
export const banner = (id: string, text: string, color: string, tint: string, relevant: string | null = null): MobileQuestionShape => noteOf(id, text, { kind: "banner", color, tint }, relevant);
export const heading = (id: string, text: string, color: string, tint: string, icon: string | null = null, note: string | null = null): MobileQuestionShape => noteOf(id, text, { kind: "heading", title: text, color, tint, icon, note });

// ---------- decorating the questions ----------

const TONES: Record<string, string> = { yes: GREEN, no: RED, partly: AMBER, "n/a": SLATE };

/** Short choices become the web's buttons, each in its colour; short tick lists become chips. */
function buttons(question: MobileQuestionShape, tones: Record<string, string>, fallback: string): MobileQuestionShape {
  if (question.appearance || question.cascadeParentId) return question;
  const options = question.options ?? [];
  if (question.type === "select_one" && options.length >= 2 && options.length <= 4 && options.every((option) => option.label.length <= 30)) {
    const wide = options.some((option) => option.label.length > 20);
    return {
      ...question,
      appearance: "buttons",
      columns: wide && options.length > 2 ? 1 : options.length === 4 ? 4 : options.length,
      options: options.map((option) => ({ ...option, tone: option.tone ?? tones[option.label.trim().toLowerCase()] ?? fallback })),
    };
  }
  if (question.type === "select_multiple" && options.length >= 2 && options.length <= 12) return { ...question, appearance: "chips", tone: question.tone ?? fallback };
  return question;
}

const section = (groups: MobileGroupShape[], id: string | RegExp, design: Section): void => {
  for (const group of groups) if (typeof id === "string" ? group.id === id : id.test(group.id)) group.design = { ...design, ...(group.design ?? {}) };
};
const question = (groups: MobileGroupShape[], id: string, change: Partial<MobileQuestionShape>): void => {
  for (const group of groups) group.questions = group.questions.map((item) => (item.id === id ? { ...item, ...change } : item));
};
const ids = (groups: MobileGroupShape[], groupId: string, type = "select_one"): string[] => groups.find((group) => group.id === groupId)?.questions.filter((item) => item.type === type).map((item) => item.id) ?? [];

const yesNoScore = (prefix: string, questions: YesNoQ[]): Measure => ({ kind: "points", terms: questions.map((item) => ({ id: `${prefix}${item.key}`, points: { [item.good]: 1 }, max: 1 })) });

/** The BMZ compliance index, term for term as `computeCompliance` scores it (src/lib/bmz/definition.ts). */
export const BMZ_COMPLIANCE: Measure = {
  kind: "points",
  terms: [
    { id: "trained_eye_care", points: { yes: 2 }, max: 2 },
    { id: "refresher_status", points: { done: 2, not_due: 1 }, max: 2 },
    { id: "activities", steps: [{ from: 1, points: 1 }, { from: 3, points: 2 }], max: 2 },
    { id: "screening_kits", points: Object.fromEntries(AVAIL_OPTIONS.map((option) => [option.value, option.score])), max: 2 },
    { id: "eye_poster", points: Object.fromEntries(AVAIL_OPTIONS.map((option) => [option.value, option.score])), max: 2 },
    { id: "register_updated", points: { yes: 2 }, max: 2 },
    { id: "referrals_evidence", points: { yes: 2 }, max: 2 },
  ],
};
export const BMZ_BANDS = [
  { from: 0, label: "Critical", color: "#dc2626" },
  { from: 40, label: "Weak", color: "#f97316" },
  { from: 60, label: "Fair", color: "#f59e0b" },
  { from: 80, label: "Strong", color: "#16a34a" },
];

/** See Clear equipment, as `scoreEquipment` scores it: two points an item, items not applicable or unanswered left out. */
export const SEECLEAR_EQUIPMENT: Measure = {
  kind: "points",
  terms: EQUIPMENT_ITEMS.map((item) => ({ id: `eq_${item.key}`, points: Object.fromEntries((Object.keys(EQUIP_STATUS_META) as EquipStatus[]).map((status) => [status, EQUIP_STATUS_META[status].score])), max: 2, skip: ["na", ""] })),
};

const awareness = (column: string): Measure => ({ kind: "share", value: "Yes", ids: Array.from({ length: AWARENESS_SAMPLE_SIZE }, (_, at) => `aw_${at + 1}_${column}`) });

const irfOf = (code: string) => (code.startsWith("irf_") ? getCategoryForm(code.slice(4)) : undefined);

/** Adds each form's drawing to its questions and sections. The questions, their rules and their names are untouched. */
export function decorate(code: string, groups: MobileGroupShape[]): MobileGroupShape[] {
  const each = (tones: Record<string, string>, fallback: string) => {
    for (const group of groups) group.questions = group.questions.map((item) => buttons(item, tones, fallback));
  };
  if (code === "bloomberg") {
    each(TONES, "#2563eb");
    const card = (icon: string): Section => ({ icon, color: "#1f6feb", style: "card" });
    section(groups, "school", card(ICON.school));
    section(groups, "verification", card(ICON.verify));
    section(groups, "evidence", card(ICON.photo));
    question(groups, "register_available", { appearance: "switch" });
  } else if (code === "bmz") {
    each(TONES, "#0f6b52");
    const card = (icon: string): Section => ({ icon, color: "#0f6b52", style: "card" });
    section(groups, "identification", card(ICON.person));
    section(groups, "training", card(ICON.training));
    section(groups, "service", card(ICON.care));
    section(groups, "output", card(ICON.list));
    section(groups, "challenges", card(ICON.list));
    section(groups, "comment", card(ICON.comment));
    section(groups, "signoff", { color: "#0f6b52", style: "card" });
    for (const id of ["screening_kits", "eye_poster"]) question(groups, id, { columns: 1, options: AVAIL_OPTIONS.map((option) => ({ label: option.label, value: option.value, parentValue: null, tone: option.color })) });
  } else if (code === "seeclear") {
    each(TONES, "#2563eb");
    const card = (icon: string, score: Measure | null = null): Section => ({ icon, color: "#2563eb", style: "card", score });
    section(groups, "profile", card(ICON.verify));
    section(groups, "facility", card(ICON.building));
    section(groups, "focal", card(ICON.person));
    section(groups, "team", card(ICON.people));
    section(groups, "general", card(ICON.verify, yesNoScore("gen_", GENERAL_QUESTIONS)));
    section(groups, "hr", card(ICON.people, yesNoScore("", HR_QUESTIONS)));
    section(groups, "infra", card(ICON.building, yesNoScore("", INFRA_QUESTIONS)));
    section(groups, "equipment", card(ICON.care, SEECLEAR_EQUIPMENT));
    section(groups, "review", card(ICON.camera));
    section(groups, "findings", card(ICON.list));
    section(groups, "signoff", card(ICON.sign));
    for (const item of EQUIPMENT_ITEMS) {
      question(groups, `eq_${item.key}`, {
        appearance: "buttons",
        columns: 2,
        options: (Object.keys(EQUIP_STATUS_META) as EquipStatus[]).map((status) => ({ label: EQUIP_STATUS_META[status].label, value: status, parentValue: null, tone: EQUIP_STATUS_META[status].color })),
      });
    }
  } else if (code === "sarmaan") {
    each({ yes: "#22A55A", no: "#E25555", partly: "#F0A020", "n/a": "#94A3B8" }, "#22A55A");
    const badge = (letter: string, color: string, tint: string, icon: string | null = null, subtitle: string | null = null): Section => ({ badge: letter, color, tint, icon, subtitle, style: "badge" });
    section(groups, "acsm_location_teams", badge("A", "#2F6FE6", "#EAF1FE"));
    section(groups, "acsm_iec", badge("B", "#22A55A", "#E7F6EE"));
    section(groups, "acsm_mobilization", badge("C", "#F0A020", "#FDF3E3"));
    section(groups, "acsm_awareness", badge("D", "#7C5CFF", "#EFEBFE", null, "Sample of 5 caregivers"));
    section(groups, "acsm_drug", badge("E", "#12B5A5", "#E4F7F4", ICON.pill));
    section(groups, "acsm_safety", badge("F", "#E25555", "#FCEBEB", ICON.heart));
    section(groups, "acsm_documentation", badge("G", "#2F6FE6", "#EAF1FE", ICON.doc));
    section(groups, "acsm_summary", badge("H", "#0A2540", "#E9EEF4", ICON.verify));
  } else if (code === "eye_daily" || code === "eye_wg") {
    each(TONES, code === "eye_wg" ? "#7c3aed" : "#0a628f");
    const tone = (color: string, icon: string): Section => ({ icon, color, tint: "#d6e9f5", style: "card" });
    section(groups, "who", tone("#0a628f", ICON.building));
    section(groups, /^(wg|wg_p\d+|patient)$/, tone("#7c3aed", ICON.access));
    // The figures by age and sex stand as tables of their own, as the web draws them.
    section(groups, "csom", tone("#0f756d", ICON.scan));
    section(groups, "signoff", tone("#e9590c", ICON.sign));
    if (code === "eye_daily") {
      // The web's running totals, facility and outreach together.
      const boxes = (pattern: RegExp) => groups.filter((group) => pattern.test(group.id)).flatMap((group) => group.questions.filter((item) => item.appearance === "cell" && !item.id.startsWith("pwd_")).map((item) => item.id));
      const review = groups.find((group) => group.id === "signoff");
      review?.questions.unshift(
        stats("eye_totals", "Totals for the day", [
          { label: "Consulted", color: "#0a628f", measure: sum(boxes(/^(out_)?consult$/)) },
          { label: "Surgeries", color: "#0f756d", measure: sum(boxes(/^(out_)?surgery_/)) },
          { label: "Lenses", color: "#7c3aed", measure: sum(boxes(/^(out_)?lenses_/)) },
          { label: "Glasses", color: "#e9590c", measure: sum(boxes(/^(out_)?glasses_/)) },
        ]),
      );
    }
  } else if (code === "acsm" || code === "sbc") {
    each({ yes: "#34d399", no: "#f87171" }, "#22d3ee");
    const panel = (badge: string, icon: string, subtitle: string | null = null, color = "#22d3ee"): Section => ({ badge, icon, color, subtitle, style: "panel" });
    // The web's own section titles.
    const name = (id: string, label: string) => {
      for (const group of groups) if (group.id === id) group.label = label;
    };
    if (code === "acsm") {
      name("indicator", "Thematic Area & Indicator");
      name("reporting", "Reporting Context");
      name("results", "Measurement");
      name("narrative", "Narrative & Evidence");
      section(groups, "indicator", panel("1", ICON.layers, "Pick the advocacy results area, then the indicator you are reporting against.", "#34d399"));
      section(groups, "reporting", panel("2", ICON.pin, "When and where this report applies."));
      section(groups, "results", panel("3", ICON.gauge, "Target vs achieved value for this indicator."));
      section(groups, "breakdown", panel("4", ICON.sliders, "Break the achieved value down using the dimensions relevant to this indicator."));
      section(groups, "narrative", panel("5", ICON.doc, "Qualitative context strengthens the figures."));
    } else {
      name("indicator", "Indicator Details");
      name("reporting", "Reporting Context");
      name("results", "Measurement");
      name("engagement", "Communication & Engagement Details");
      name("narrative", "Narrative & Qualitative Reporting");
      section(groups, "indicator", panel("1", ICON.chart));
      section(groups, "reporting", { icon: ICON.pin, color: "#22d3ee", style: "panel", subtitle: "When and where this report applies." });
      section(groups, "results", { icon: ICON.gauge, color: "#22d3ee", style: "panel", subtitle: "Target vs achieved value." });
      section(groups, "engagement", panel("2", ICON.comment));
      section(groups, "breakdown", { icon: ICON.sliders, color: "#22d3ee", style: "panel", subtitle: "Who was reached." });
      section(groups, "narrative", panel("3", ICON.doc));
    }
  } else {
    const form = irfOf(code);
    if (form) {
      each({ yes: "#22A55A", no: "#E25555" }, form.color);
      for (const group of groups) if (group.id === "reporting") group.label = "Reporting Identity";
      for (const group of groups) if (group.id === "evidence") group.label = "Activity Pictures & Consent";
      section(groups, "reporting", { icon: ICON.sheet, color: form.color, style: "panel", subtitle: form.perMinistry ? "Choose the reporting category and location for this visit." : "Confirm the LGA-level location for this visit." });
      section(groups, /^activity_/, { color: form.color, style: "panel" });
      section(groups, "evidence", { icon: ICON.camera, color: "#f43f5e", style: "panel", subtitle: "Each picture needs its signed consent form." });
    }
  }
  return groups;
}

// ---------- the page: header band, steps ----------

const NAVY_STEPPER = { kind: "numbered", done: "#2dd4a8", doneInk: "#0c2340", active: "#2563eb", activeInk: "#ffffff", idle: "#ffffff26", idleInk: "#ffffff99" } as const;

const IRF_ICONS: Record<string, string> = { Landmark: ICON.landmark, Megaphone: ICON.megaphone, Home: ICON.home, MessagesSquare: ICON.chat };

export function specialPalette(code: string): Palette | null {
  if (code === "bloomberg" || code === "seeclear") return { background: "#f4f6fb", foreground: "#0c2340", card: "#ffffff", primary: "#2563eb", accent: "#1f6feb", headerBg: "#0c2340", headerText: "#ffffff", border: "#dbe3ef" };
  if (code === "bmz") return { background: "#f1f6f4", foreground: "#0b3d2e", card: "#ffffff", primary: "#0f6b52", accent: "#14b8a6", headerBg: "#0b3d2e", headerText: "#ffffff", border: "#d5e3de" };
  if (code === "sarmaan") return { background: "#F4F8FC", foreground: "#0A2540", card: "#ffffff", primary: "#22A55A", accent: "#12B5A5", headerBg: "#0A2540", headerText: "#ffffff", border: "#D5DEEA" };
  if (code === "eye_daily") return { background: "#e6f1f9", foreground: "#1f2937", card: "#ffffff", primary: "#0a628f", accent: "#f5b800", headerBg: "#07395a", headerText: "#ffffff", border: "#c7dcea" };
  if (code === "eye_wg") return { background: "#e6f1f9", foreground: "#1f2937", card: "#ffffff", primary: "#7c3aed", accent: "#f5b800", headerBg: "#07395a", headerText: "#ffffff", border: "#c7dcea" };
  if (code === "acsm" || code === "sbc") return { background: "#0a1628", foreground: "#e6eefb", card: "#0f1f38", primary: "#22d3ee", accent: "#3b82f6", headerBg: "#0a1628", headerText: "#e6eefb", border: "#1c3a5e" };
  const form = irfOf(code);
  if (form) return { background: "#0b1220", foreground: "#e6eefb", card: "#111c2e", primary: form.color, accent: form.color, headerBg: "#0c2340", headerText: "#ffffff", border: "#22314a" };
  return null;
}

type Done = NonNullable<Design["done"]>;
type Figures = NonNullable<Done["items"]>;

/** The figures a section already shows as the person types, to sum the form up once it is finalized. */
const figuresOf = (groups: MobileGroupShape[], questionId: string): Figures => {
  const widget = groups.flatMap((group) => group.questions).find((item) => item.id === questionId)?.widget;
  if (!widget) return [];
  if (widget.measure) return [{ label: widget.title ?? "Score", color: widget.color ?? null, measure: widget.measure }];
  return (widget.items ?? []).map((item) => ({ label: item.label, color: item.color ?? null, measure: item.measure }));
};
const scoresOf = (groups: MobileGroupShape[], color: string): Figures => groups.flatMap((group) => (group.design?.score ? [{ label: group.label, color, measure: group.design.score }] : []));

/**
 * The web's words once a form is submitted (its submitted screen, or the notice it shows), with the answers and
 * figures that sum the form up. The phone shows them once the server has the form.
 */
function doneOf(code: string, groups: MobileGroupShape[]): Done {
  const green = { color: "#22A55A", tint: "#E2F5EC" };
  if (code === "bloomberg") return { title: "Validation submitted", message: "It is now on the dashboard.", again: "New validation", color: "#16a34a", tint: "#dcfce7", facts: ["school", "school_lga", "date_of_visit"], items: figuresOf(groups, "enrolment_totals") };
  if (code === "bmz") return { title: "Checklist submitted", message: "The monitoring checklist has been recorded.", again: "New checklist", color: "#0f6b52", tint: "#d5efe6", facts: ["bmz_lga", "date_of_visit"], items: [{ label: "Compliance index", color: "#0f6b52", measure: BMZ_COMPLIANCE }] };
  if (code === "seeclear") return { title: "Checklist submitted", message: "The monitoring visit has been recorded.", again: "New checklist", color: "#16a34a", tint: "#dcfce7", facts: ["facility_name", "lga", "date_of_visit"], items: scoresOf(groups, "#2563eb") };
  if (code === "sarmaan") return { title: "Checklist submitted", message: "Thank you. Your supervision has been recorded.", again: "New checklist", ...green, facts: [ACSM_FIELD.lga, ACSM_FIELD.ward, ACSM_FIELD.supervisionDate], items: [...figuresOf(groups, "deployment"), ...figuresOf(groups, "awareness_summary")] };
  if (code === "eye_daily") return { title: "Daily report submitted", message: "The day's figures have been recorded for this facility.", again: "New daily report", color: "#0f756d", tint: "#d9f1ee", facts: ["facility", "facility_name", "report_date", "outreach_community"], items: figuresOf(groups, "eye_totals") };
  if (code === "eye_wg") return { title: "Screening submitted", message: "The disability screening has been recorded for this facility.", again: "New screening", color: "#7c3aed", tint: "#ede9fe", facts: ["facility", "facility_name", "report_date"], items: [] };
  if (code === "acsm" || code === "sbc") return { title: "Report submitted", message: "The dashboard has been updated.", again: "Submit another", color: "#34d399", tint: "#123a3a", facts: ["state", "lga"], items: [] };
  return { title: "Report submitted", message: "Your indicator report has been recorded and the dashboard has been updated in real time.", again: "Submit another", ...green, facts: ["state", "lga", "date_reported"], items: [] };
}

/** The most patients one daily report carries: what one request and one screen of a phone hold comfortably. */
export const EYE_WG_MAX = 500;
/** Stands for an item's number in a section the phone repeats. */
export const REPEAT_N = "{n}";

/** The first patient's section with the mark where the patient's number goes, look and all. */
function numbered(first: MobileGroupShape): MobileGroupShape {
  const mark = (text: string) => text.replace(/^wg_p1$/, `wg_p${REPEAT_N}`).replace(/^wg1_/, `wg${REPEAT_N}_`).replace(/Patient 1\b/g, `Patient ${REPEAT_N}`).replace(/>= 1$/, `>= ${REPEAT_N}`);
  const walk = (value: unknown): unknown => (typeof value === "string" ? mark(value) : Array.isArray(value) ? value.map(walk) : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, walk(item)])) : value);
  return walk(first) as MobileGroupShape;
}

/** The web filler's page for one form, given the form's sections in order. */
export function specialDesign(code: string, sections: MobileGroupShape[]): Design | null {
  const design = pageOf(code, sections);
  return design ? { ...design, done: doneOf(code, sections) } : null;
}

function pageOf(code: string, sections: MobileGroupShape[]): Design | null {
  const groupIds = sections.map((item) => item.id);
  const one = () => sections.map((item) => ({ label: item.label, groups: [item.id] }));
  if (code === "bloomberg") {
    return {
      header: { from: "#0c2340", to: "#163a63", ink: "#ffffff", accent: "#ffffffb3", eyebrow: "Bloomberg School Eye Health Project", title: "New Validation", subtitle: "School Enrolment Validation", leftLogo: "bloomberg" },
      stepper: NAVY_STEPPER,
      steps: [
        { label: "School", groups: ["school"] },
        { label: "Verify", groups: ["verification"] },
        { label: "Enrolment", groups: ["primary", "jss", "sss"] },
        { label: "Evidence", groups: ["evidence"] },
      ],
      nextLabel: "Continue",
      nextColor: "#2563eb",
      finishColor: "#16a34a",
    };
  }
  if (code === "bmz") {
    return {
      header: { from: "#0b3d2e", to: "#0f6b52", ink: "#ffffff", accent: "#14b8a6", title: "Jigawa State Inclusive Eye Health BMZ Project", subtitle: "Monitoring Checklist — Ambassadors, TBAs & CHEWs", icon: ICON.eye, rightLogo: "hands" },
      stepper: { kind: "numbered", done: "#2dd4a8", doneInk: "#0b3d2e", active: "#ffffff", activeInk: "#0b3d2e", idle: "#ffffff26", idleInk: "#ffffff99" },
      steps: [
        { label: "Identification", groups: ["identification"] },
        { label: "Service Delivery", groups: ["training", "service"] },
        { label: "Challenges & Output", groups: ["output", "challenges"] },
        { label: "Sign-off & Review", groups: ["comment", "signoff"] },
      ],
      nextColor: "#0f6b52",
      finishColor: "#0f6b52",
    };
  }
  if (code === "seeclear") {
    return {
      header: { from: "#0c2340", to: "#163a63", ink: "#ffffff", accent: "#ffffffb3", title: "Plateau Comprehensive and Inclusive Eye Health Project", subtitle: "Monitoring, Evaluation and Learning Checklist", leftLogo: "coat", rightLogo: "hands" },
      stepper: NAVY_STEPPER,
      steps: [
        { label: "Facility Profile", groups: ["profile", "facility", "focal", "team"] },
        { label: "Checklist", groups: ["general", "hr", "infra", "equipment"] },
        { label: "Review & Submit", groups: ["review", "findings", "signoff"] },
      ],
      nextColor: "#0c2340",
      finishColor: "#0c2340",
    };
  }
  if (code === "sarmaan") {
    return {
      header: { from: "#F2FBF5", to: "#EAF6FF", ink: "#0A2540", accent: "#22A55A", title: "SARMAAN ACSM & MDA SUPERVISION CHECKLIST", subtitle: "Mass Drug Administration by CDDs", caption: "Azithromycin for children 1–59 months", image: "sarmaan", imageMode: "card", icon: ICON.pill },
      stepper: { kind: "segments", done: "#22A55A", doneInk: "#ffffff", active: "#22A55A", activeInk: "#0A2540", idle: "#DCE5EF", idleInk: "#64748B" },
      steps: one(),
      nextColor: "#22A55A",
      finishColor: "#22A55A",
    };
  }
  if (code === "eye_daily" || code === "eye_wg") {
    const of = (pattern: RegExp) => groupIds.filter((id) => pattern.test(id));
    const steps =
      code === "eye_wg"
        ? [
            { label: "Facility & date", icon: ICON.building, groups: ["who"] },
            { label: "Patients · WG-SS", icon: ICON.access, groups: ["patient", "wg"] },
          ]
        : [
            { label: "Facility & date", icon: ICON.building, groups: ["who"] },
            { label: "Patients · WG-SS", icon: ICON.access, groups: of(/^wg(_p\d+)?$/) },
            { label: "Consultations", icon: ICON.care, groups: of(/^(arms|(out_)?consult|pwd)$/) },
            { label: "Screening", icon: ICON.scan, groups: of(/^(out_)?screen_/) },
            { label: "Surgeries", icon: ICON.scissors, groups: of(/^(out_)?surgery_/) },
            { label: "Refraction & glasses", icon: ICON.glasses, groups: of(/^(out_)?(lenses|glasses)_/) },
            { label: "Referrals in / out", icon: ICON.arrow, groups: of(/^(out_)?refer_/) },
            { label: "CSOM episode", icon: ICON.scan, groups: ["csom"] },
            { label: "Review & sign-off", icon: ICON.sign, groups: ["signoff"] },
          ];
    // What the web counts as one set's entries: persons consulted, screenings, surgeries and glasses.
    const entries = (prefix: string): Measure =>
      sum(sections.filter((item) => new RegExp(`^${prefix}(consult|screen_.+|surgery_.+|glasses_.+)$`).test(item.id)).flatMap((item) => item.questions.filter((question) => question.appearance === "cell").map((question) => question.id)));
    const arms: Design["arms"] =
      code === "eye_daily"
        ? {
            group: "arms",
            question: "outreach",
            on: "yes",
            off: "no",
            detail: "outreach_community",
            label: "Community outreach also held today",
            hint: "Recording routine facility activities. Tick the box to record outreach separately for the same day.",
            note: "report totals combine both",
            sides: [
              { key: "facility", label: "Facility (routine)", icon: ICON.building, color: "#0a628f", groups: of(/^(consult|screen_.+|surgery_.+|lenses_.+|glasses_.+|refer_in|refer_out)$/), count: entries("") },
              { key: "outreach", label: "Outreach (community)", icon: ICON.community, color: "#e9590c", groups: of(/^out_/), count: entries("out_") },
            ],
          }
        : null;
    // The patients of a report: the form's own sections hold the first ones, and the phone makes as many more as are
    // entered from the first one's section, drawn exactly like it.
    const first = sections.find((item) => item.id === "wg_p1");
    const repeats: Design["repeats"] =
      code === "eye_daily" && first
        ? [{ count: "wg_count", template: numbered(first), slots: sections.filter((item) => /^wg_p\d+$/.test(item.id)).length, max: EYE_WG_MAX, add: "Add another patient", remove: `Remove patient ${REPEAT_N}` }]
        : [];
    return {
      arms,
      repeats,
      header: { from: "#07395a", to: "#07395a", ink: "#ffffff", accent: "#f5b800", eyebrow: "State Ministry of Health · Primary Eye Care", title: code === "eye_wg" ? "Patient Disability Screening (WG-SS)" : "Eye Health Daily Facility Report", image: "eye", imageMode: "backdrop" },
      stepper: { kind: "chips", done: "#ffffff26", doneInk: "#ffffff", active: "#f5b800", activeInk: "#1f2937", idle: "#ffffff1a", idleInk: "#ffffffcc" },
      steps,
      nextColor: code === "eye_wg" ? "#7c3aed" : "#0a628f",
      finishColor: "#0f756d",
    };
  }
  if (code === "acsm" || code === "sbc") {
    return {
      header: {
        from: "#0a1628",
        to: "#0f1f38",
        ink: "#e6eefb",
        accent: "#8aa2c4",
        title: code === "acsm" ? "ACSM Indicator Reporting Form" : "SBC Indicator Reporting Form",
        subtitle: code === "acsm" ? "Advocacy, Communication & Social Mobilization" : "Report data for Social & Behaviour Change indicators",
        icon: ICON.doc,
      },
      stepper: { kind: "segments", done: "#22d3ee", doneInk: "#06121f", active: "#22d3ee", activeInk: "#e6eefb", idle: "#1c3a5e", idleInk: "#8aa2c4" },
      steps: one(),
      nextColor: "#22d3ee",
      finishColor: "#22d3ee",
    };
  }
  const form = irfOf(code);
  if (!form) return null;
  return {
    header: { from: "#0c2340", to: "#1a4a6e", ink: "#ffffff", accent: "#ffffffb3", title: form.name, subtitle: form.description, icon: IRF_ICONS[form.icon] ?? ICON.doc },
    stepper: { kind: "segments", done: form.color, doneInk: "#ffffff", active: form.color, activeInk: "#ffffff", idle: "#22314a", idleInk: "#8aa2c4" },
    steps: one(),
    watermark: "irf",
    nextColor: form.color,
    finishColor: form.color,
  };
}

export { AWARENESS_TARGETS, awareness };
