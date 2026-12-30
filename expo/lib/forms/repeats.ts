// A section asked once per item, as many times as a count question says (the patients of a daily report). The
// form's own sections hold the first of them; the rest are made here from the form's template, where "{n}" stands
// for the item's number. Pure. Mirrors `repeats` of MobileFormDesign in src/lib/api-schemas/mobile.ts.
import type { FormDesign } from "./design";
import type { FormGroup } from "./logic";
import type { Responses } from "./skipLogic";

export interface Repeat {
  /** The whole-number question that says how many there are. */
  count: string;
  template: FormGroup;
  /** How many the form's own sections hold. */
  slots: number;
  max: number;
  /** The fewest that may stay once added (1 unless the form says otherwise). */
  min?: number | undefined;
  add: string;
  remove: string;
}

const MARK = "{n}";

/** The same text, list or object with every "{n}" replaced by the item's number. */
export function numbered<T>(value: T, n: number): T {
  const walk = (item: unknown): unknown =>
    typeof item === "string"
      ? item.split(MARK).join(String(n))
      : Array.isArray(item)
        ? item.map(walk)
        : item && typeof item === "object"
          ? Object.fromEntries(Object.entries(item).map(([key, inner]) => [key, walk(inner)]))
          : item;
  return walk(value) as T;
}

/** How many items the answers ask for: a whole number from 0 to the most the form carries. */
export function repeatCount(repeat: Repeat, answers: Responses): number {
  const asked = Number(String(answers[repeat.count] ?? "").trim());
  if (!Number.isInteger(asked) || asked < 0) return 0;
  return Math.min(asked, repeat.max);
}

/** Changes whenever the sections `withRepeats` gives would. */
export const repeatKey = (design: FormDesign | null | undefined, answers: Responses): string =>
  (design?.repeats ?? []).map((repeat) => Math.max(repeat.slots, repeatCount(repeat, answers))).join(",");

// One section per template and number, so a section stays the same object while the person types.
const made = new WeakMap<FormGroup, Map<number, FormGroup>>();
function sectionOf(repeat: Repeat, n: number): FormGroup {
  let kept = made.get(repeat.template);
  if (!kept) made.set(repeat.template, (kept = new Map()));
  let section = kept.get(n);
  if (!section) kept.set(n, (section = numbered(repeat.template, n)));
  return section;
}

/**
 * The form's sections with every item the answers ask for, and the design with a screen of its own for each item,
 * as KoboCollect fills a repeated group: the step the items were on keeps its other sections, and each item follows
 * it under the same name. A form without repeats comes back as it was given.
 */
export function withRepeats<D extends FormDesign | null | undefined>(groups: FormGroup[], design: D, answers: Responses): { groups: FormGroup[]; design: D } {
  if (!design?.repeats?.length) return { groups, design };
  let out = groups;
  let steps = design.steps;
  for (const repeat of design.repeats) {
    const count = Math.max(repeat.slots, repeatCount(repeat, answers));
    const more = Array.from({ length: count - repeat.slots }, (_, at) => sectionOf(repeat, repeat.slots + at + 1));
    const have = new Set(out.map((group) => group.id));
    const fresh = more.filter((group) => !have.has(group.id));
    if (fresh.length) {
      // After the last section of its kind the form has, so the items stay in order.
      let after = -1;
      for (let n = repeat.slots; n >= 1 && after < 0; n--) after = out.findIndex((group) => group.id === numbered(repeat.template.id, n));
      out = after < 0 ? [...out, ...fresh] : [...out.slice(0, after + 1), ...fresh, ...out.slice(after + 1)];
    }
    const items = Array.from({ length: count }, (_, at) => numbered(repeat.template.id, at + 1));
    const own = new Set(items);
    steps = steps.flatMap((step) => {
      if (!step.groups.some((id) => own.has(id))) return [step];
      const rest = step.groups.filter((id) => !own.has(id));
      return [...(rest.length ? [{ ...step, groups: rest }] : []), ...items.map((id) => ({ ...step, groups: [id] }))];
    });
  }
  return { groups: out, design: { ...design, steps } };
}

/** The repeat a section is the last shown item of, with that item's number; null for any other section. */
export function lastItemOf(design: FormDesign | null | undefined, groupId: string, answers: Responses): { repeat: Repeat; count: number } | null {
  for (const repeat of design?.repeats ?? []) {
    const count = repeatCount(repeat, answers);
    if (count >= 1 && groupId === numbered(repeat.template.id, count)) return { repeat, count };
  }
  return null;
}
