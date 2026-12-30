// A form's own design from its web filler: the steps its sections are shown in and the figures worked out as the
// person types (totals, scores, rates). Pure: the drawing is in components/form/design.tsx.
// The shapes mirror src/lib/api-schemas/mobile.ts (MobileFormDesign, MobileWidget, MobileMeasure).
import { isEmpty, plainText, type FormGroup, type FormQuestion } from "./logic";
import { answerText } from "./overview";
import type { Responses } from "./skipLogic";

export interface Measure {
  /** sum, ratio, share or points; anything else (a newer form) counts as nothing. */
  kind: string;
  ids?: string[] | undefined;
  over?: string[] | undefined;
  value?: string | null | undefined;
  terms?: { id: string; points?: Record<string, number | undefined> | undefined; steps?: { from: number; points: number }[] | undefined; max: number; skip?: string[] | undefined }[] | undefined;
}

export interface Widget {
  /** table, stats, meter, bars, banner or heading; anything else is drawn as the note it stands for. */
  kind: string;
  title?: string | null | undefined;
  note?: string | null | undefined;
  color?: string | null | undefined;
  tint?: string | null | undefined;
  icon?: string | null | undefined;
  columns?: { label: string; color?: string | null | undefined }[] | undefined;
  rows?: { label: string; cells: string[] }[] | undefined;
  items?: { label: string; color?: string | null | undefined; target?: number | null | undefined; measure: Measure }[] | undefined;
  measure?: Measure | null | undefined;
  bands?: { from: number; label: string; color: string }[] | undefined;
}

export interface SectionDesign {
  icon?: string | null | undefined;
  color?: string | null | undefined;
  tint?: string | null | undefined;
  badge?: string | null | undefined;
  subtitle?: string | null | undefined;
  style?: string | undefined;
  score?: Measure | null | undefined;
  /** A picture by name, drawn beside the heading. */
  image?: string | null | undefined;
}

/** Two sets of the same sections filled in one at a time (the web's facility and outreach switch). */
export interface Arms {
  /** The section holding the yes/no question and its detail: drawn as the switch, never as a section. */
  group: string;
  question: string;
  on?: string | undefined;
  off?: string | undefined;
  detail?: string | null | undefined;
  label: string;
  hint: string;
  note: string;
  sides: { key: string; label: string; icon?: string | null | undefined; color: string; groups: string[]; count?: Measure | null | undefined }[];
}

/** The web's submitted screen: its words, and the answers and figures that sum the form up. */
export interface Done {
  title: string;
  message: string;
  again: string;
  color: string;
  tint: string;
  facts?: string[] | undefined;
  items?: { label: string; color?: string | null | undefined; measure: Measure }[] | undefined;
}

export interface FormDesign {
  /** Sections asked once per item, as many times as a count question says: lib/forms/repeats.ts. */
  repeats?: import("./repeats").Repeat[] | undefined;
  arms?: Arms | null | undefined;
  done?: Done | null | undefined;
  header: {
    from: string;
    to: string;
    ink: string;
    accent: string;
    eyebrow?: string | null | undefined;
    title: string;
    subtitle?: string | null | undefined;
    caption?: string | null | undefined;
    image?: string | null | undefined;
    imageMode?: string | undefined;
    leftLogo?: string | null | undefined;
    rightLogo?: string | null | undefined;
    icon?: string | null | undefined;
  };
  stepper: { kind: string; done: string; doneInk: string; active: string; activeInk: string; idle: string; idleInk: string; shape?: string | null | undefined };
  steps: { label: string; icon?: string | null | undefined; groups: string[] }[];
  watermark?: string | null | undefined;
  nextLabel?: string | undefined;
  nextColor?: string | null | undefined;
  finishColor?: string | null | undefined;
}

export interface Page {
  label: string;
  icon: string | null;
  groups: FormGroup[];
}

/**
 * The screens a form is filled in over. Without a design every section that shows is a screen of its own; with one,
 * the web form's steps, each holding the sections that show. A section named in no step keeps a screen of its own,
 * so nothing a newer form adds can go missing.
 */
export function pagesOf(shown: FormGroup[], design: FormDesign | null | undefined): Page[] {
  if (!design) return shown.map((group) => ({ label: group.label, icon: null, groups: [group] }));
  const placed = new Set(design.steps.flatMap((step) => step.groups));
  const pages: Page[] = [];
  for (const step of design.steps) {
    const groups = shown.filter((group) => step.groups.includes(group.id));
    if (groups.length) pages.push({ label: step.label, icon: step.icon ?? null, groups });
  }
  for (const group of shown) if (!placed.has(group.id)) pages.push({ label: group.label, icon: null, groups: [group] });
  return pages;
}

/** The screen a section is on. */
export const pageOfGroup = (pages: Page[], groupId: string): number => Math.max(0, pages.findIndex((page) => page.groups.some((group) => group.id === groupId)));

/** Whether the second set is being recorded too. */
export const armsHeld = (arms: Arms | null | undefined, answers: Responses, keyOf: (id: string) => string = (id) => id): boolean =>
  !!arms && String(answers[keyOf(arms.question)] ?? "") === (arms.on ?? "yes");

/** The set a section belongs to; null for a section shown whichever set is open. */
export const sideOf = (arms: Arms | null | undefined, groupId: string): string | null => arms?.sides.find((side) => side.groups.includes(groupId))?.key ?? null;

/** Whether a screen holds sections of the sets, and so offers the switch. */
export const hasSides = (groups: { id: string }[], arms: Arms | null | undefined): boolean => !!arms && groups.some((group) => sideOf(arms, group.id) !== null);

/**
 * The sections of a screen to draw: never the one the switch stands for, and with both sets recorded only the open
 * set's. The other set's answers stay as they are: the two never share a box.
 */
export function sectionsFor<T extends { id: string }>(groups: T[], arms: Arms | null | undefined, held: boolean, open: string | null): T[] {
  if (!arms) return groups;
  return groups.filter((group) => {
    if (group.id === arms.group) return false;
    const side = sideOf(arms, group.id);
    return !held || side === null || side === open;
  });
}

/** The answers named on the submitted screen, in words; one left empty is left out. */
export function factsOf(done: Done | null | undefined, groups: FormGroup[], answers: Responses, keyOf: (id: string) => string = (id) => id): { label: string; answer: string }[] {
  const questions = new Map<string, FormQuestion>(groups.flatMap((group) => group.questions.map((question) => [question.id, question] as const)));
  const out: { label: string; answer: string }[] = [];
  for (const id of done?.facts ?? []) {
    const question = questions.get(id);
    const answer = question ? answerText(question, answers[keyOf(id)]) : null;
    if (question && answer) out.push({ label: plainText(question.label), answer });
  }
  return out;
}

/** Register availability defaults to on, matching the web switch and the saved row. */
export const switchIsOn = (value: unknown): boolean => value !== "no";

const numberOf = (value: unknown): number => {
  const n = typeof value === "number" ? value : Number(String(value ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};

export interface Figure {
  /** The figure itself: a total, or a percentage for a ratio, a share or a score. */
  value: number;
  /** For a score: the points earned and the most that could be. */
  score: number;
  max: number;
  percent: boolean;
}

/** One figure from the answers so far. `keyOf` gives the answer a question id is kept under. */
export function measure(m: Measure, answers: Responses, keyOf: (id: string) => string = (id) => id): Figure {
  const read = (id: string) => answers[keyOf(id)];
  const total = (ids: string[] | undefined) => (ids ?? []).reduce((all, id) => all + numberOf(read(id)), 0);
  if (m.kind === "sum") {
    const value = total(m.ids);
    return { value, score: value, max: 0, percent: false };
  }
  if (m.kind === "ratio") {
    const top = total(m.ids);
    const bottom = total(m.over);
    return { value: bottom > 0 ? Math.round((top / bottom) * 100) : 0, score: top, max: bottom, percent: true };
  }
  if (m.kind === "share") {
    const answered = (m.ids ?? []).filter((id) => !isEmpty(read(id)));
    const hits = answered.filter((id) => String(read(id)) === m.value).length;
    return { value: answered.length ? Math.round((hits / answered.length) * 100) : 0, score: hits, max: answered.length, percent: true };
  }
  if (m.kind !== "points") return { value: 0, score: 0, max: 0, percent: false };
  let score = 0;
  let max = 0;
  for (const term of m.terms ?? []) {
    const answer = read(term.id);
    const text = Array.isArray(answer) ? "" : isEmpty(answer) ? "" : String(answer);
    if ((term.skip ?? []).includes(text) && !Array.isArray(answer)) continue;
    max += term.max;
    if (term.steps?.length) {
      const ticked = Array.isArray(answer) ? answer.length : 0;
      // The highest step reached decides the points.
      let earned = 0;
      for (const step of [...term.steps].sort((x, y) => x.from - y.from)) if (ticked >= step.from) earned = step.points;
      score += earned;
    } else score += term.points?.[text] ?? 0;
  }
  return { value: max > 0 ? Math.round((score / max) * 100) : 0, score, max, percent: true };
}

/** The band a score falls in: the highest one it reaches. */
export function bandOf(bands: { from: number; label: string; color: string }[] | undefined, value: number): { label: string; color: string } | null {
  let found: { label: string; color: string } | null = null;
  for (const band of [...(bands ?? [])].sort((a, b) => a.from - b.from)) if (value >= band.from) found = band;
  return found;
}

/** "ios|android" as the two symbol names. */
export function iconNames(icon: string | null | undefined): { ios: string; android: string } | null {
  if (!icon) return null;
  const [ios, android] = icon.split("|");
  return ios ? { ios, android: android || ios } : null;
}

/** The questions whose boxes a table draws: they are not listed again below it. */
export function cellOwners(groups: FormGroup[]): Map<string, string> {
  const owners = new Map<string, string>();
  for (const group of groups) for (const question of group.questions) for (const row of question.widget?.rows ?? []) for (const cell of row.cells) owners.set(cell, question.id);
  return owners;
}
