/**
 * Recognises TF / TT prevalence results in an uploaded spreadsheet (for example a
 * Tropical Data "Key Results" workbook) without a fixed template: finds the header
 * row, the columns for State, LGA, survey type, date, TF and TT, the unit
 * (proportion or percent) and turns each usable line into one LGA survey.
 */
import { areaKey, editDistance, type TrachomaSurvey } from "./trachomaAnalysis";

export type Cell = unknown;
export type ColumnRole = "state" | "lga" | "type" | "date" | "year" | "tf" | "tfLow" | "tfHigh" | "tt" | "rounds" | "eu" | "source";
export const ROLE_LABEL: Record<ColumnRole, string> = {
  state: "State", lga: "LGA", type: "Survey type", date: "Survey date", year: "Survey year", tf: "TF prevalence",
  tfLow: "TF 95% CI low", tfHigh: "TF 95% CI high", tt: "TT prevalence", rounds: "MDA rounds", eu: "Evaluation unit", source: "Source",
};
export type Scale = "proportion" | "percent";

export interface ImportedSurvey extends TrachomaSurvey { rowNumber: number; rawLga: string }
export interface DetectedColumn { role: ColumnRole; col: number; header: string }
export interface SurveyImport {
  headerRow: number | null; // 1-based
  columns: DetectedColumn[];
  scale: Scale;
  rows: ImportedSurvey[];
  skipped: { rowNumber: number; reason: string }[];
  warnings: string[];
}
export interface ImportOptions {
  scale?: Scale | undefined;
  defaultState?: string | undefined;
  fileLabel?: string | undefined;
  states?: string[] | undefined;
  lgasForState?: ((state: string) => string[]) | undefined;
}

const text = (v: Cell) => (v == null || v instanceof Date ? "" : String(v)).replace(/\s+/g, " ").trim();
const norm = (v: Cell) => text(v).toLowerCase().replace(/[^a-z0-9]/g, "");

export function classifyHeader(raw: string): ColumnRole | null {
  const t = raw.toLowerCase().replace(/\s+/g, " ").trim();
  if (!t) return null;
  if (/enumerat|examin|cluster|households|water|latrine|sanitation|population/.test(t)) return null;
  const isCi = /\bci\b|confidence|limit|bound|\blcl\b|\bucl\b|\blower\b|\bupper\b/.test(t);
  const hasTt = /\btt\b|trichiasis/.test(t), hasTf = /\btf\b|follicular/.test(t);
  if (hasTf && !hasTt) {
    if (isCi) return /low|lcl/.test(t) ? "tfLow" : /upp|high|ucl/.test(t) ? "tfHigh" : null;
    return "tf";
  }
  if (hasTt) return isCi ? null : "tt";
  if (/admin ?3|ward|sub-?district|woreda/.test(t)) return null;
  if (/admin ?1/.test(t)) return "state";
  if (/admin ?2/.test(t)) return "lga";
  if (/\blga\b|local gov|district/.test(t)) return "lga";
  if (/\bstate\b|region|province/.test(t)) return "state";
  if (/survey type|type of survey|^type\b|methodology/.test(t)) return "type";
  if (/\bdate\b|complet/.test(t)) return "date";
  if (/\byear\b(?!-)/.test(t) && !/olds/.test(t)) return "year";
  if (/\brounds?\b/.test(t)) return "rounds";
  if (/^eu\b|evaluation unit/.test(t)) return "eu";
  if (/source|reference/.test(t)) return "source";
  return null;
}

function detectColumns(grid: Cell[][]): { headerRow: number; columns: DetectedColumn[] } | null {
  let best: { headerRow: number; columns: DetectedColumn[]; score: number } | null = null;
  const limit = Math.min(grid.length, 120);
  for (let r = 0; r < limit; r++) {
    const row = grid[r] ?? [];
    // Group labels in up to two rows above (merged cells keep their text in the first column only).
    const above = [r - 1, r - 2].filter((i) => i >= 0).map((i) => {
      const src = grid[i] ?? []; const out: string[] = []; let carry = "";
      for (let c = 0; c < Math.max(row.length, src.length); c++) { const v = text(src[c]); if (v) carry = v.length <= 40 ? v : ""; out[c] = v || carry; }
      return out;
    });
    const seen = new Map<ColumnRole, DetectedColumn[]>();
    for (let c = 0; c < Math.max(row.length, grid[r - 1]?.length ?? 0); c++) {
      const own = text(row[c]);
      if (typeof row[c] === "number") continue;
      // A heading that spans two rows (e.g. "LGA" above an empty cell) is read from the row above.
      const upper = r > 0 && typeof grid[r - 1]?.[c] !== "number" ? text(grid[r - 1]?.[c]) : "";
      const label = own || upper;
      if (!label) continue;
      let role = classifyHeader(label);
      if (!role && own) for (const a of above) { if (a[c] && (role = classifyHeader(`${a[c]} ${own}`))) break; }
      if (!role) continue;
      if (!seen.has(role)) seen.set(role, []);
      seen.get(role)!.push({ role, col: c, header: label });
    }
    if (!seen.has("lga") || !(seen.has("tf") || seen.has("tt"))) continue;
    const score = seen.size;
    if (!best || score > best.score) best = { headerRow: r, columns: [...seen.values()].flat(), score };
  }
  return best && { headerRow: best.headerRow, columns: best.columns };
}

function toNumber(v: Cell): { value: number; percentSign: boolean } | null {
  if (typeof v === "number") return Number.isFinite(v) ? { value: v, percentSign: false } : null;
  const t = text(v);
  if (!t) return null;
  const m = t.replace(/,/g, ".").match(/-?\d+(\.\d+)?/);
  if (!m || /^(n\/?a|na|nd|-+)$/i.test(t)) return null;
  return { value: Number(m[0]), percentSign: t.includes("%") };
}

function yearOf(v: Cell): number | null {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.getUTCFullYear();
  if (typeof v === "number") {
    if (v >= 1990 && v <= 2100 && Number.isInteger(v)) return v;
    if (v > 20000 && v < 80000) return new Date(Math.round((v - 25569) * 86400_000)).getUTCFullYear(); // Excel serial date
    return null;
  }
  const m = text(v).match(/(19|20)\d{2}/);
  return m ? Number(m[0]) : null;
}
const dateLabel = (v: Cell) => (v instanceof Date && !Number.isNaN(v.getTime()) ? v.toISOString().slice(0, 10)
  : typeof v === "number" && v > 20000 && v < 80000 ? new Date(Math.round((v - 25569) * 86400_000)).toISOString().slice(0, 10) : text(v));

export function surveyTypeOf(v: Cell): string {
  const t = text(v).toLowerCase();
  if (/base/.test(t)) return "baseline";
  if (/surveil|\btss\b|pre-?valid/.test(t)) return "surveillance";
  if (/impact|\btis\b/.test(t)) return "impact";
  return "other";
}

/** Returns the official spelling when exactly one candidate is the same name or a near spelling of it. */
export function matchName(name: string, candidates: string[]): string {
  const k = norm(name);
  if (!k) return name.trim();
  const exact = candidates.find((c) => norm(c) === k);
  if (exact) return exact;
  const tolerance = k.length >= 6 ? 2 : k.length >= 4 ? 1 : 0;
  let best: string | null = null, bestD = Infinity, tie = false;
  for (const c of candidates) {
    const d = editDistance(k, norm(c));
    if (d < bestD) { best = c; bestD = d; tie = false; } else if (d === bestD) tie = true;
  }
  return best && bestD <= tolerance && !tie ? best : name.trim();
}

const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;

export function parseSurveySheet(grid: Cell[][], opts: ImportOptions = {}): SurveyImport {
  const out: SurveyImport = { headerRow: null, columns: [], scale: opts.scale ?? "percent", rows: [], skipped: [], warnings: [] };
  const found = detectColumns(grid);
  if (!found) { out.warnings.push("No LGA column with a TF or TT prevalence column was recognised."); return out; }
  out.headerRow = found.headerRow + 1;
  out.columns = found.columns;
  const cols = (role: ColumnRole) => found.columns.filter((c) => c.role === role).map((c) => c.col);
  const first = (row: Cell[], role: ColumnRole): Cell => { for (const c of cols(role)) if (row[c] != null && text(row[c]) !== "" || row[c] instanceof Date) return row[c]; return null; };
  const data = grid.slice(found.headerRow + 1).map((row, i) => ({ row: row ?? [], rowNumber: found.headerRow + 2 + i }));

  // Unit: a "%" sign means percent; otherwise prevalences that never exceed 1 are proportions.
  let scale = opts.scale;
  if (!scale) {
    let pctSign = false, maxTf = -1, maxTt = -1;
    for (const { row } of data) {
      const tf = toNumber(first(row, "tf")), tt = toNumber(first(row, "tt"));
      if (tf) { maxTf = Math.max(maxTf, tf.value); pctSign ||= tf.percentSign; }
      if (tt) { maxTt = Math.max(maxTt, tt.value); pctSign ||= tt.percentSign; }
    }
    scale = pctSign ? "percent" : maxTf >= 0 ? (maxTf <= 1 ? "proportion" : "percent") : maxTt >= 0 && maxTt <= 0.1 ? "proportion" : "percent";
  }
  out.scale = scale;
  const k = scale === "proportion" ? 100 : 1;
  if (!cols("state").length && !opts.defaultState) out.warnings.push("No State column was recognised — enter the State these LGAs belong to.");
  if (!cols("date").length && !cols("year").length) out.warnings.push("No survey date or year column was recognised.");
  if (!cols("type").length) out.warnings.push("No survey type column was recognised — surveys are stored as “Other”.");

  const byKey = new Map<string, ImportedSurvey>();
  for (const { row, rowNumber } of data) {
    const rawLga = text(first(row, "lga"));
    const tfN = toNumber(first(row, "tf")), ttN = toNumber(first(row, "tt"));
    if (!rawLga) { if (tfN || ttN) out.skipped.push({ rowNumber, reason: "No LGA name" }); continue; }
    if (!tfN && !ttN) { out.skipped.push({ rowNumber, reason: `${rawLga}: no TF or TT value` }); continue; }
    const year = yearOf(first(row, "year")) ?? yearOf(first(row, "date"));
    if (year == null || year < 1990 || year > 2100) { out.skipped.push({ rowNumber, reason: `${rawLga}: no usable survey year` }); continue; }
    const rawState = text(first(row, "state")) || (opts.defaultState ?? "").trim();
    const state = opts.states ? matchName(rawState, opts.states) : rawState;
    const lga = opts.lgasForState && state ? matchName(rawLga, opts.lgasForState(state)) : rawLga;
    const tf = tfN ? round(tfN.value * k, 2) : null, tt = ttN ? round(ttN.value * k, 3) : null;
    const lo = toNumber(first(row, "tfLow")), hi = toNumber(first(row, "tfHigh")), rounds = toNumber(first(row, "rounds"));
    const bad = ([["TF", tf], ["TT", tt]] as const).find(([, v]) => v != null && (v < 0 || v > 100));
    if (bad) { out.skipped.push({ rowNumber, reason: `${rawLga}: ${bad[0]} ${bad[1]}% is outside 0–100%` }); continue; }
    const rawType = text(first(row, "type")), eu = text(first(row, "eu")), when = dateLabel(first(row, "date")), src = text(first(row, "source"));
    const source = [src || opts.fileLabel, eu && `EU ${eu}`, rawType, when && `fieldwork completed ${when}`].filter(Boolean).join(" · ") || null;
    const rec: ImportedSurvey = {
      rowNumber, rawLga, state, lga, survey_year: year, survey_type: surveyTypeOf(rawType),
      tf_prevalence: tf, tt_prevalence: tt,
      tf_ci_low: lo ? round(Math.min(100, Math.max(0, lo.value * k)), 2) : null,
      tf_ci_high: hi ? round(Math.min(100, Math.max(0, hi.value * k)), 2) : null,
      mda_rounds_since: rounds && Number.isInteger(rounds.value) && rounds.value >= 0 && rounds.value <= 30 ? rounds.value : null,
      source, notes: norm(lga) !== norm(rawLga) ? `Listed as “${rawLga}” in the uploaded file.` : null,
    };
    const key = `${areaKey(state, lga)}|${year}|${rec.survey_type}`;
    if (byKey.has(key)) out.skipped.push({ rowNumber: byKey.get(key)!.rowNumber, reason: `${rawLga} ${year}: replaced by a later line for the same survey type and year (row ${rowNumber})` });
    byKey.set(key, rec);
  }
  out.rows = [...byKey.values()];
  return out;
}

/** Parses every sheet and keeps the one with the most recognised surveys. */
export function parseSurveyWorkbook(sheets: { name: string; grid: Cell[][] }[], opts: ImportOptions = {}): SurveyImport & { sheet: string | null } {
  let best: (SurveyImport & { sheet: string | null }) | null = null;
  for (const sh of sheets) {
    const r = parseSurveySheet(sh.grid, opts);
    if (!best || r.rows.length > best.rows.length) best = { ...r, sheet: sh.name };
  }
  return best ?? { ...parseSurveySheet([], opts), sheet: null };
}
