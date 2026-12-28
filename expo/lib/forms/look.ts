// A form's own look, as set in the web Form Builder (src/lib/formTheme.ts), in what the phone draws with.
// Pure: the component side is components/form/look.tsx.

export interface FormThemeColors {
  background: string;
  foreground: string;
  card: string;
  primary: string;
  accent: string;
  headerBg: string;
  headerText: string;
  border: string;
}

export interface FormTheme {
  /** A value this build does not know falls back to comfortable. */
  density: string;
  radius: number;
  light: FormThemeColors;
  dark: FormThemeColors;
}

export interface FormLook {
  /** Space between questions, in points: the web's 0.5rem, 1rem and 1.75rem. */
  gap: number;
  /** Corner radius of question cards and note cards; null keeps the app's own. */
  radius: number | null;
  /** Colours that replace the app's inside the form; null keeps the app's own. */
  colors: {
    background: string;
    foreground: string;
    card: string;
    primary: string;
    primaryForeground: string;
    border: string;
    muted: string;
    mutedForeground: string;
    input: string;
    headerBg: string;
    headerText: string;
  } | null;
}

const GAP = { compact: 8, comfortable: 16, spacious: 28 } as const;

type Rgb = [number, number, number];

function rgb(hex: string): Rgb | null {
  let h = hex.trim().replace(/^#/, "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  if (!/^[0-9a-f]{6}$/i.test(h)) return null;
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

const toHex = ([r, g, b]: Rgb): string => `#${[r, g, b].map((n) => Math.round(n).toString(16).padStart(2, "0")).join("")}`;

/** "#0b6bbf" as "11 107 191", the form the app's colour tokens are written in. */
export function channels(hex: string): string {
  const parts = rgb(hex);
  return parts ? parts.join(" ") : "0 0 0";
}

/** `share` of `over` laid on `base`. */
export function mix(base: string, over: string, share: number): string {
  const a = rgb(base);
  const b = rgb(over);
  if (!a || !b) return base;
  return toHex([0, 1, 2].map((i) => a[i]! + (b[i]! - a[i]!) * share) as Rgb);
}

/** The web's rule for picking readable text on a colour. */
export function isLight(hex: string): boolean {
  const parts = rgb(hex);
  return !!parts && (0.299 * parts[0] + 0.587 * parts[1] + 0.114 * parts[2]) / 255 > 0.6;
}

/** The app's standard look for a form with no theme of its own. */
export const STANDARD_LOOK: FormLook = { gap: GAP.comfortable, radius: null, colors: null };

export function formLook(theme: FormTheme | null | undefined, dark: boolean): FormLook {
  if (!theme) return STANDARD_LOOK;
  const c = dark ? theme.dark : theme.light;
  return {
    gap: (GAP as Record<string, number>)[theme.density] ?? GAP.comfortable,
    radius: theme.radius,
    colors: {
      background: c.background,
      foreground: c.foreground,
      card: c.card,
      primary: c.primary,
      primaryForeground: isLight(c.primary) ? "#0f172a" : "#ffffff",
      border: c.border,
      // The web keeps its own grey for hints; on a form's own background that grey may not read, so it is made
      // from the form's text colour instead.
      muted: mix(c.card, c.foreground, 0.08),
      mutedForeground: mix(c.foreground, c.card, 0.35),
      input: mix(c.card, c.foreground, 0.06),
      headerBg: c.headerBg,
      headerText: c.headerText,
    },
  };
}

// Note cards: the web's six soft palettes (FormNote.tsx), each with a dark counterpart. A note keeps its colour:
// it is picked from the note's id.
export interface NoteColors {
  background: string;
  accent: string;
  ink: string;
}

const NOTES: { light: NoteColors; dark: NoteColors }[] = [
  { light: { background: "#fdeaf0", accent: "#e23670", ink: "#6f2a41" }, dark: { background: "#33141f", accent: "#f0739b", ink: "#fbd5e1" } },
  { light: { background: "#f8ebfc", accent: "#b93ccd", ink: "#632e6b" }, dark: { background: "#2c1432", accent: "#d37ee2", ink: "#f1d6f6" } },
  { light: { background: "#fef0ea", accent: "#e8652f", ink: "#7a3f29" }, dark: { background: "#35190e", accent: "#f2906a", ink: "#fbdccf" } },
  { light: { background: "#f0ecfc", accent: "#8254d4", ink: "#473172" }, dark: { background: "#1f1836", accent: "#a98be6", ink: "#e1d8f8" } },
  { light: { background: "#e8f8f8", accent: "#30a0a6", ink: "#245a60" }, dark: { background: "#0f2c2f", accent: "#5cc4ca", ink: "#cdeef0" } },
  { light: { background: "#fef6dd", accent: "#ecaa13", ink: "#775522" }, dark: { background: "#33270a", accent: "#f2c14e", ink: "#fbecc4" } },
];

export function noteColors(seed: string, dark: boolean): NoteColors {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  const pair = NOTES[hash % NOTES.length]!;
  return dark ? pair.dark : pair.light;
}
