/**
 * Complete project data workbook — WHO / Nigeria NTD Programme presentation
 * standard. Colourful, print-ready and self-describing: cover & method, the
 * full community register, LGA and Ward rollups, age & disability
 * disaggregation and a data-quality sheet.
 */
import ExcelJS from "exceljs";
import { DISABILITY_TYPES, pwdTotalFor } from "./disabilityTypes";
import { effectiveDistanceKm, withRecomputedDistances } from "./distance";
import { geoKey } from "./geoCounts";
import { auditPersonnelBanking, exportBankDirectory, personnelBankingRows } from "./personnelBankingExport";

const WHO_DARK = "FF002E5D";
const WHO_BLUE = "FF0077B5";
const BAND = "FFEAF6FC";
const GREEN = "FF007D49";
const AMBER = "FF9A6200";
const RED = "FFB02A35";
const PURPLE = "FF7B4FBF";

const NUM = '#,##0;(#,##0);"–"';
const DEC = '#,##0.0;(#,##0.0);"–"';
// ExcelJS retains style references. Share immutable body styles rather than
// allocating millions of identical border/font objects for large projects.
const BODY_FONT: Partial<ExcelJS.Font> = { name: 'Arial', size: 9 };
const BODY_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'hair', color: { argb: 'FFCCCCCC' } },
  bottom: { style: 'hair', color: { argb: 'FFCCCCCC' } },
  left: { style: 'hair', color: { argb: 'FFCCCCCC' } },
  right: { style: 'hair', color: { argb: 'FFCCCCCC' } },
};
const BODY_TEXT: Partial<ExcelJS.Alignment> = { vertical: 'middle', horizontal: 'left', wrapText: true };
const BODY_NUMBER: Partial<ExcelJS.Alignment> = { vertical: 'middle', horizontal: 'right', wrapText: true };
const BODY_BAND: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BAND } };

const n = (v: unknown) => Number.isFinite(Number(v)) ? Number(v) : 0;
const populationFor = (e: ProjectDataRow, trachoma: boolean) => trachoma
  ? TRACHOMA_AGE_BANDS.reduce((sum, b) => sum + n(e[b.field]), 0) : n(e["estimated_total_population"]);

export interface ProjectDataRow extends Record<string, unknown> {
  state?: string | null | undefined;
  lga?: string | null | undefined;
  ward?: string | null | undefined;
  flhf_name?: string | null | undefined;
  community_name?: string | null | undefined;
  settlement_name?: string | null | undefined;
}

export interface ProjectDataMeta {
  project: string;
  scope: string;
  campaign?: string | undefined;
  exclusions?: { level: "LGA" | "Ward"; state: string; lga: string; ward?: string | undefined }[] | undefined;
  /** "trachoma" when the project's target population uses the Trachoma age groups. */
  ageMode?: "standard" | "trachoma" | undefined;
}

export interface AgeBand { label: string; field: string }
export const STANDARD_AGE_BANDS: AgeBand[] = [
  { label: "0–4 yrs", field: "estimated_children_0_4" },
  { label: "5–14 yrs", field: "estimated_children_5_14" },
  { label: "15+ yrs", field: "estimated_adults_15_plus" },
];
export const TRACHOMA_AGE_BANDS: AgeBand[] = [
  { label: "0–5 months", field: "trachoma_0_5_months" },
  { label: "6 months–6 yrs", field: "trachoma_6m_6y" },
  { label: "7–14 yrs", field: "trachoma_7_14y" },
  { label: "15+ yrs", field: "trachoma_15_plus" },
];
/** Separate, overlapping children cohort: shown beside the bands, never added to them. */
export const TRACHOMA_CHILD_BANDS: AgeBand[] = [
  { label: "Children 5–9 yrs (male)", field: "trachoma_1_9_male" },
  { label: "Children 5–9 yrs (female)", field: "trachoma_1_9_female" },
];
export const ageBandsFor = (mode?: "standard" | "trachoma") =>
  mode === "trachoma" ? [...TRACHOMA_AGE_BANDS, ...TRACHOMA_CHILD_BANDS] : STANDARD_AGE_BANDS;

function titleBlock(ws: ExcelJS.Worksheet, title: string, subtitle: string, span: number) {
  ws.mergeCells(1, 1, 1, span);
  const t = ws.getCell(1, 1);
  t.value = title;
  t.font = { name: "Arial", size: 15, bold: true, color: { argb: "FFFFFFFF" } };
  t.fill = { type: "pattern", pattern: "solid", fgColor: { argb: WHO_DARK } };
  t.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  ws.getRow(1).height = 30;

  ws.mergeCells(2, 1, 2, span);
  const s = ws.getCell(2, 1);
  s.value = subtitle;
  s.font = { name: "Arial", size: 9, italic: true, color: { argb: "FFFFFFFF" } };
  s.fill = { type: "pattern", pattern: "solid", fgColor: { argb: WHO_BLUE } };
  s.alignment = { vertical: "middle", horizontal: "left", indent: 1, wrapText: true };
  ws.getRow(2).height = 32;
}

function headerRow(ws: ExcelJS.Worksheet, rowIdx: number, labels: string[], fill = WHO_BLUE) {
  const row = ws.getRow(rowIdx);
  labels.forEach((l, i) => {
    const c = row.getCell(i + 1);
    c.value = l;
    c.font = { name: "Arial", size: 9, bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fill } };
    c.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    c.border = { bottom: { style: "medium", color: { argb: WHO_DARK } } };
  });
  row.height = 44;
  ws.views = [{ state: "frozen", ySplit: rowIdx, xSplit: labels.length > 6 ? 2 : 0, showGridLines: false }];
  ws.autoFilter = { from: { row: rowIdx, column: 1 }, to: { row: rowIdx, column: labels.length } };
}

function styleBody(ws: ExcelJS.Worksheet, firstRow: number, lastRow: number, cols: number) {
  for (let r = firstRow; r <= lastRow; r++) {
    const row = ws.getRow(r);
    for (let c = 1; c <= cols; c++) {
      const cell = row.getCell(c);
      cell.font = BODY_FONT;
      cell.alignment = typeof cell.value === 'number' ? BODY_NUMBER : BODY_TEXT;
      if (typeof cell.value === 'number') cell.numFmt = Number.isInteger(cell.value) ? NUM : DEC;
      cell.border = BODY_BORDER;
      if ((r - firstRow) % 2 === 1) cell.fill = BODY_BAND;
    }
    let lines = 1;
    row.eachCell((cell, col) => {
      const width = ws.getColumn(col).width || 20;
      lines = Math.max(lines, Math.ceil(String(cell.value ?? '').length / Math.max(8, width - 3)));
    });
    row.height = Math.max(27, Math.min(180, lines * 13 + 10));
  }
  if (ws.autoFilter && typeof ws.autoFilter === 'object' && 'from' in ws.autoFilter) {
    ws.autoFilter = { from: { row: firstRow - 1, column: 1 }, to: { row: Math.max(firstRow - 1, lastRow), column: cols } };
  }
}

function totalRow(ws: ExcelJS.Worksheet, rowIdx: number, values: (string | number)[], fill = WHO_DARK) {
  const row = ws.getRow(rowIdx);
  values.forEach((v, i) => {
    const c = row.getCell(i + 1);
    c.value = typeof v === 'number' ? { formula: rowIdx > 5 ? `SUM(${c.address.replace(/\d+$/, '')}5:${c.address.replace(/\d+$/, '')}${rowIdx - 1})` : '0', result: v } : v;
    c.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fill } };
    if (typeof v === "number") c.numFmt = NUM;
    c.border = { top: { style: "medium" } };
  });
  row.height = 20;
}

/* ── aggregation ─────────────────────────────────────────────────────── */

export interface AggRow {
  key: string;
  state: string;
  lga: string;
  ward?: string | undefined;
  records: number;
  wards: number;
  flhfs: number;
  communities: number;
  settlements: number;
  households: number;
  population: number;
  age0_4: number;
  age5_14: number;
  age15p: number;
  pwd: number;
  /** Values for each band of ageBandsFor(mode), in order. */
  ages: number[];
  avgDistanceKm: number | null;
}

interface Bucket {
  state: string; lga: string; ward?: string | undefined;
  wards: Set<string>; flhfs: Set<string>; communities: Set<string>; settlements: Set<string>;
  records: number; households: number; population: number;
  age0_4: number; age5_14: number; age15p: number; pwd: number; ages: number[];
  dist: number[];
}

const emptyBucket = (state: string, lga: string, ward: string | undefined, bands: number): Bucket => ({
  state, lga, ward,
  wards: new Set(), flhfs: new Set(), communities: new Set(), settlements: new Set(),
  records: 0, households: 0, population: 0, age0_4: 0, age5_14: 0, age15p: 0, pwd: 0, ages: new Array(bands).fill(0), dist: [],
});

const finalise = (key: string, b: Bucket): AggRow => ({
  key,
  state: b.state,
  lga: b.lga,
  ward: b.ward,
  records: b.records,
  wards: b.wards.size,
  flhfs: b.flhfs.size,
  communities: b.communities.size,
  settlements: b.settlements.size,
  households: b.households,
  population: b.population,
  age0_4: b.age0_4,
  age5_14: b.age5_14,
  age15p: b.age15p,
  pwd: b.pwd,
  ages: b.ages,
  avgDistanceKm: b.dist.length ? b.dist.reduce((s, d) => s + d, 0) / b.dist.length : null,
});

/** Per-LGA and per-Ward rollups computed with the dashboard's composite keys. */
export function buildProjectAggregates(entries: ProjectDataRow[], ageMode: "standard" | "trachoma" = "standard") {
  const bands = ageBandsFor(ageMode);
  const lgaMap = new Map<string, Bucket>();
  const wardMap = new Map<string, Bucket>();

  for (const e of entries || []) {
    const s = geoKey(e?.state);
    const l = geoKey(e?.lga);
    const w = geoKey(e?.ward);
    const f = geoKey((e as any)?.flhf_name);
    const c = geoKey((e as any)?.community_name);
    const st = geoKey((e as any)?.settlement_name);
    const lKey = `${s}||${l}`;
    const wKey = `${s}||${l}||${w}`;

    const push = (map: Map<string, Bucket>, key: string, mk: () => Bucket) => {
      if (!map.has(key)) map.set(key, mk());
      const b = map.get(key);
      if (!b) return;
      if (w) b.wards.add(w);
      if (f) b.flhfs.add(`${w}||${f}`);
      if (c) b.communities.add(`${w}||${f}||${c}`);
      if (st) b.settlements.add(`${w}||${f}||${c}||${st}`);
      b.records += 1;
      b.households += n((e as any).number_of_households);
      b.population += populationFor(e, ageMode === 'trachoma');
      b.age0_4 += n((e as any).estimated_children_0_4);
      b.age5_14 += n((e as any).estimated_children_5_14);
      b.age15p += n((e as any).estimated_adults_15_plus);
      bands.forEach((band, i) => { b.ages[i]! += n((e as any)[band.field]); });
      b.pwd += pwdTotalFor(e as any);
      const d = effectiveDistanceKm(e as any);
      if (typeof d === "number" && Number.isFinite(d)) b.dist.push(d);
    };

    if (l) push(lgaMap, lKey, () => emptyBucket(String(e?.state ?? "").trim(), String(e?.lga ?? "").trim(), undefined, bands.length));
    if (l && w) push(wardMap, wKey, () => emptyBucket(String(e?.state ?? "").trim(), String(e?.lga ?? "").trim(), String(e?.ward ?? "").trim(), bands.length));
  }

  const byName = (a: AggRow, b: AggRow) =>
    a.state.localeCompare(b.state) || a.lga.localeCompare(b.lga) || (a.ward ?? "").localeCompare(b.ward ?? "");

  const lgas = Array.from(lgaMap, ([k, b]) => finalise(k, b)).sort(byName);
  const wards = Array.from(wardMap, ([k, b]) => finalise(k, b)).sort(byName);

  const totals = lgas.reduce(
    (t, r) => ({
      records: t.records + r.records,
      wards: t.wards + r.wards,
      flhfs: t.flhfs + r.flhfs,
      communities: t.communities + r.communities,
      settlements: t.settlements + r.settlements,
      households: t.households + r.households,
      population: t.population + r.population,
      age0_4: t.age0_4 + r.age0_4,
      age5_14: t.age5_14 + r.age5_14,
      age15p: t.age15p + r.age15p,
      pwd: t.pwd + r.pwd,
      ages: t.ages.map((v, i) => v + r.ages[i]!),
    }),
    { records: 0, wards: 0, flhfs: 0, communities: 0, settlements: 0, households: 0, population: 0, age0_4: 0, age5_14: 0, age15p: 0, pwd: 0, ages: new Array(bands.length).fill(0) as number[] },
  );

  return { lgas, wards, totals };
}

/* ── workbook ────────────────────────────────────────────────────────── */

const LABEL = (k: string) => k.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\b(Lga|Cdd|Flhf|Gps|Pwd|Id|Uuid)\b/g, word => word.toUpperCase());
const HIDDEN = new Set(["user_id", "project_id", "created_by", "updated_by", "idempotency_key"]);

function addPersonnelSheets(wb: ExcelJS.Workbook, rows: ProjectDataRow[], subtitle: string) {
  const people = personnelBankingRows(rows);
  const banks = exportBankDirectory(people.map(p => p.bank));
  const audit = auditPersonnelBanking(people, banks);
  const directory = wb.addWorksheet('Nigeria Bank Directory', { properties: { tabColor: { argb: WHO_BLUE } } });
  directory.columns = [{ width: 52 }, { width: 18 }, { width: 18 }, { width: 62 }, { width: 24, hidden: true }];
  titleBlock(directory, 'Nigeria Bank Reference — Institutions & Available Codes', 'Reference only; listing is not confirmation of current licensing or account ownership.', 4);
  headerRow(directory, 4, ['Institution / captured bank', 'Payment directory code', '3-digit checksum code', 'Source / reference date', 'Matching key']);
  banks.forEach((b, i) => { directory.getRow(i + 5).values = [b.name, b.code, b.checksumCode, b.source, b.key]; });
  styleBody(directory, 5, banks.length + 4, 5);
  directory.getColumn(2).numFmt = '@'; directory.getColumn(3).numFmt = '@';
  wb.definedNames.add(`'Nigeria Bank Directory'!$A$5:$A$${banks.length + 4}`, 'NigerianBanks');
  const bankRange = `'Nigeria Bank Directory'!$A$5:$E$${banks.length + 4}`;
  const ws = wb.addWorksheet('CDDs & Health Workers', { properties: { tabColor: { argb: GREEN } } });
  const labels = ['No.', 'Role', 'State', 'LGA', 'Ward', 'Health facility', 'Community', 'Settlement', 'Personnel name', 'Phone', 'Account scope', 'Account name', 'Account number', 'Bank / institution', 'Checksum bank code', 'Number format', 'Detail completeness', 'NUBAN checksum', 'Shared-account review', 'Ownership verification', 'Additional review notes', 'Source record ID', 'Reference bank key'];
  ws.columns = labels.map((_, i) => ({ width: [7, 25, 18, 20, 22, 30, 27, 27, 30, 21, 38, 32, 23, 42, 18, 19, 25, 36, 38, 35, 48, 38, 24][i]!, hidden: i === 22 }));
  titleBlock(ws, 'CDDs & Health Workers — Personnel and Banking Review', subtitle, labels.length);
  ws.mergeCells(3, 1, 3, labels.length);
  ws.getCell('A3').value = 'CONFIDENTIAL · Reported assignments, not a payroll approval. Green = local check passed; amber = review; red = invalid/mismatch. Facility accounts are not inferred to be personal accounts. No data is sent to a bank.';
  ws.getCell('A3').font = { name: 'Arial', size: 10, color: { argb: WHO_DARK }, bold: true };
  ws.getCell('A3').alignment = { wrapText: true, vertical: 'middle' }; ws.getRow(3).height = 30;
  headerRow(ws, 4, labels, GREEN);
  labels.forEach((_, i) => { ws.getCell(4, i + 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: i < 11 ? WHO_BLUE : i < 15 ? WHO_DARK : GREEN } }; });
  const last = people.length + 4;
  people.forEach((p, i) => {
    const r = i + 5; const a = audit[i];
    ws.getRow(r).values = [i + 1, p.role, p.state, p.lga, p.ward, p.facility, p.community, p.settlement, p.person, p.phone, p.accountType, p.accountName, p.accountNumber, p.bank, '', '', '', '', '', 'Not bank-verified', a!.notes, p.sourceId];
    const formula = (col: number, value: string, result: string) => { ws.getCell(r, col).value = { formula: value, result }; };
    formula(15, `IFERROR(IF(VLOOKUP(N${r},${bankRange},3,FALSE)="","",VLOOKUP(N${r},${bankRange},3,FALSE)&""),"")`, a!.bank?.checksumCode || '');
    formula(23, `IFERROR(VLOOKUP(N${r},${bankRange},5,FALSE),N${r})`, a!.bank?.key || p.bank);
    const valid = `AND(ISTEXT(M${r}),LEN(M${r})=10,IFERROR(TEXT(VALUE(M${r}),"0000000000")=M${r},FALSE),M${r}<>"0000000000")`;
    formula(16, `IF(M${r}="","Missing",IF(${valid},"Pass","Invalid"))`, a!.format);
    const hasLetter = Array.from('abcdefghijklmnopqrstuvwxyz', letter => `ISNUMBER(SEARCH("${letter}",L${r}))`).join(',');
    formula(17, `IF(OR(L${r}="",M${r}="",N${r}=""),"Incomplete",IF(OR(LEN(L${r})<2,LEN(L${r})>150,LOWER(L${r})="unknown",LOWER(L${r})="none",LOWER(L${r})="n/a",LOWER(L${r})="na",LOWER(L${r})="test",NOT(OR(${hasLetter}))),"Review account name","Complete"))`, a!.complete);
    const seed = `O${r}&LEFT(M${r},9)`;
    const weighted = Array.from({ length: 12 }, (_, k) => `VALUE(MID(${seed},${k + 1},1))*${[3, 7, 3][k % 3]}`).join('+');
    formula(18, `IF(P${r}<>"Pass","Not checked",IF(LEN(O${r})<>3,"Code unavailable / not supported",IFERROR(IF(MOD(10-MOD(${weighted},10),10)=VALUE(RIGHT(M${r},1)),"Pass (checksum only)","Bank / number mismatch"),"Not checked")))`, a!.checksum);
    formula(19, `IF(OR(M${r}="",N${r}=""),"No repeat",IF(COUNTIFS($M$5:$M$${last},M${r},$W$5:$W$${last},W${r},$L$5:$L$${last},"<>"&L${r})>0,"Conflicting account names",IF(COUNTIFS($M$5:$M$${last},M${r},$W$5:$W$${last},W${r})>1,"Repeated assignment — review","No repeat")))`, a!.duplicate);
    for (const c of [10, 12, 13, 14, 22]) ws.getCell(r, c).numFmt = '@';
    ws.getCell(r, 13).dataValidation = { type: 'custom', allowBlank: true, formulae: [`OR(M${r}="",${valid})`], showErrorMessage: true, errorStyle: 'stop', errorTitle: 'Invalid Nigerian account number', error: 'Enter exactly 10 digits as text, preserving leading zeros; all zeros are not allowed.', showInputMessage: true, promptTitle: 'Reported account number', prompt: '10 digits. Local format/checksum checks do not verify ownership.' };
    ws.getCell(r, 12).dataValidation = { type: 'textLength', operator: 'between', formulae: [2, 150], allowBlank: true, showErrorMessage: true, errorStyle: 'stop', error: 'Account names must contain 2–150 characters.' };
    ws.getCell(r, 14).dataValidation = { type: 'list', formulae: ['NigerianBanks'], allowBlank: true, showErrorMessage: true, errorStyle: 'warning', error: 'Bank is not in this dated reference. Confirm the institution and code independently.' };
  });
  styleBody(ws, 5, last, labels.length);
  for (let r = 5; r <= last; r++) {
    ws.getCell(r, 2).font = { name: 'Arial', size: 9, bold: true, color: { argb: people[r - 5]!.role === 'CDD' ? GREEN : WHO_BLUE } };
    for (let c = 15; c <= 20; c++) ws.getCell(r, c).font = { name: 'Arial', size: 9, color: { argb: WHO_DARK } };
  }
  if (people.length) {
    const palette: [string, string][] = [['Pass', GREEN], ['Pass (checksum only)', GREEN], ['Complete', GREEN], ['Invalid', RED], ['Bank / number mismatch', RED], ['Conflicting account names', RED], ['Missing', AMBER], ['Incomplete', AMBER], ['Review account name', AMBER], ['Repeated assignment — review', AMBER], ['Code unavailable / not supported', AMBER], ['Not bank-verified', AMBER]];
    palette.forEach(([status, color], priority) => ws.addConditionalFormatting({ ref: `P5:T${last}`, rules: [{ type: 'expression', formulae: [`P5="${status}"`], priority: priority + 1, style: { font: { bold: true, color: { argb: color } }, fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: BAND } } } }] }));
  }
  return { people, audit };
}

export function buildProjectDataWorkbook(entries: ProjectDataRow[], meta: ProjectDataMeta) {
  const locationOrder = ['state', 'lga', 'ward', 'flhf_name', 'community_name', 'settlement_name'];
  const rows = (entries || []).map((r) => withRecomputedDistances(r as any)).sort((a: ProjectDataRow, b: ProjectDataRow) => {
    for (const key of locationOrder) {
      const order = String(a[key] ?? '').localeCompare(String(b[key] ?? ''), 'en', { numeric: true, sensitivity: 'base' });
      if (order) return order;
    }
    return String(a["id"] ?? '').localeCompare(String(b["id"] ?? ''));
  });
  const bands = ageBandsFor(meta.ageMode);
  const trachoma = meta.ageMode === "trachoma";
  const sumBands = trachoma ? TRACHOMA_AGE_BANDS : STANDARD_AGE_BANDS;
  const { lgas, wards, totals } = buildProjectAggregates(rows as ProjectDataRow[], meta.ageMode);
  const stamp = new Date().toLocaleString();
  const subtitle = `${meta.project} · ${meta.scope}${meta.campaign ? ` · ${meta.campaign}` : ""} · Generated ${stamp}`;

  const wb = new ExcelJS.Workbook();
  wb.creator = "Amehnities — NTD Geo Microplanning";
  wb.created = new Date();
  wb.calcProperties.fullCalcOnLoad = true;

  /* Cover & Method */
  const cover = wb.addWorksheet("Cover & Method", { properties: { tabColor: { argb: WHO_DARK } } });
  cover.columns = [{ width: 42 }, { width: 78 }];
  titleBlock(cover, "Complete Project Data — NTD Geo Microplanning Register", subtitle, 2);
  const facts: [string, string | number][] = [
    ["Project", meta.project],
    ["Reporting scope", meta.scope],
    ["Campaign type", meta.campaign || "All campaigns"],
    ["Presentation", "WHO-inspired public-health reporting; not a WHO-certified template"],
    ["Confidentiality", "Contains reported personnel and banking data. Share only with authorized programme staff."],
    ["Banking checks", "Format, completeness, available 3-digit NUBAN checksum and repeated accounts. Other institution codes need independent verification; no account existence or ownership check."],
    ["Bank reference dates", `${bankReferenceDates()}; snapshot, not a live licensing check`],
    ["Geography counting rule", "Blank-excluding composite keys (State ‖ LGA ‖ Ward ‖ Facility ‖ Community ‖ Settlement)"],
    ["Age disaggregation", trachoma
      ? "Trachoma age groups: 0–5 months, 6 months–6 years, 7–14 years, 15+ years; children 5–9 years by sex reported separately (overlapping cohort, not added to the age groups)"
      : "0–4 years, 5–14 years, 15+ years as captured in the microplan"],
    ["Disability disaggregation", DISABILITY_TYPES.map((d) => d.label).join(", ")],
    ["Distance metric", "Haversine great-circle distance, recomputed from current GPS at export time"],
    ["Records exported", rows.length],
    ["States", new Set(lgas.map((r) => geoKey(r.state)).filter(Boolean)).size],
    ["LGAs", lgas.length],
    ["Wards", totals.wards],
    ["Health facilities", totals.flhfs],
    ["Communities", totals.communities],
    ["Settlements", totals.settlements],
    ["Households", totals.households],
    ["Total estimated population", totals.population],
    ["Persons with disability", totals.pwd],
    ["Archived geographies excluded", meta.exclusions?.length ?? 0],
    ["Generated", stamp],
  ];
  let r = 4;
  for (const [k, v] of facts) {
    const a = cover.getCell(r, 1);
    const b = cover.getCell(r, 2);
    a.value = k;
    a.font = { name: "Arial", size: 10, bold: true, color: { argb: WHO_DARK } };
    a.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BAND } };
    b.value = v as any;
    b.font = { name: "Arial", size: 10 };
    if (typeof v === "number") b.numFmt = NUM;
    for (const cell of [a, b]) cell.border = { top: { style: "hair" }, bottom: { style: "hair" }, left: { style: "hair" }, right: { style: "hair" } };
    r += 1;
  }
  if (meta.exclusions?.length) {
    r += 1;
    const h = cover.getCell(r, 1);
    h.value = "Archived (excluded) geographies";
    h.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    h.fill = { type: "pattern", pattern: "solid", fgColor: { argb: AMBER } };
    r += 1;
    for (const x of meta.exclusions) {
      cover.getCell(r, 1).value = x.level;
      cover.getCell(r, 2).value = [x.state, x.lga, x.ward].filter(Boolean).join(" › ");
      r += 1;
    }
  }

  /* LGA Summary */
  const lgaHeaders = ["State", "LGA", "Records", "Wards", "Health Facilities", "Communities", "Settlements", "Households", "Total Population", ...bands.map((b) => b.label), "Persons with Disability", "Avg. Distance to FLHF (km)"];
  const lgaWs = wb.addWorksheet("LGA Summary", { properties: { tabColor: { argb: WHO_BLUE } } });
  lgaWs.columns = lgaHeaders.map((h, i) => ({ width: i < 2 ? 22 : Math.max(12, Math.min(24, h.length + 4)) }));
  titleBlock(lgaWs, "Coverage & Population Summary by LGA", subtitle, lgaHeaders.length);
  headerRow(lgaWs, 4, lgaHeaders);
  lgas.forEach((row, i) => {
    lgaWs.getRow(5 + i).values = [
      row.state, row.lga, row.records, row.wards, row.flhfs, row.communities, row.settlements,
      row.households, row.population, ...row.ages, row.pwd,
      row.avgDistanceKm == null ? "" : Number(row.avgDistanceKm.toFixed(1)),
    ];
  });
  styleBody(lgaWs, 5, 4 + lgas.length, lgaHeaders.length);
  for (let i = 0; i < lgas.length; i++) {
    for (let c = 3; c <= lgaHeaders.length; c++) lgaWs.getRow(5 + i).getCell(c).numFmt = c === lgaHeaders.length ? DEC : NUM;
  }
  totalRow(lgaWs, 5 + lgas.length, [
    "TOTAL", "", totals.records, totals.wards, totals.flhfs, totals.communities, totals.settlements,
    totals.households, totals.population, ...totals.ages, totals.pwd, "",
  ]);

  /* Ward Summary */
  const wardHeaders = ["State", "LGA", "Ward", "Records", "Health Facilities", "Communities", "Settlements", "Households", "Total Population", ...bands.map((b) => b.label), "Persons with Disability", "Avg. Distance to FLHF (km)"];
  const wardWs = wb.addWorksheet("Ward Summary", { properties: { tabColor: { argb: GREEN } } });
  wardWs.columns = wardHeaders.map((h, i) => ({ width: i < 3 ? 22 : Math.max(12, Math.min(24, h.length + 4)) }));
  titleBlock(wardWs, "Coverage & Population Summary by Ward", subtitle, wardHeaders.length);
  headerRow(wardWs, 4, wardHeaders, GREEN);
  wards.forEach((row, i) => {
    wardWs.getRow(5 + i).values = [
      row.state, row.lga, row.ward, row.records, row.flhfs, row.communities, row.settlements,
      row.households, row.population, ...row.ages, row.pwd,
      row.avgDistanceKm == null ? "" : Number(row.avgDistanceKm.toFixed(1)),
    ];
  });
  styleBody(wardWs, 5, 4 + wards.length, wardHeaders.length);
  for (let i = 0; i < wards.length; i++) {
    for (let c = 4; c <= wardHeaders.length; c++) wardWs.getRow(5 + i).getCell(c).numFmt = c === wardHeaders.length ? DEC : NUM;
  }
  totalRow(wardWs, 5 + wards.length, [
    "TOTAL", "", "", wards.reduce((s, x) => s + x.records, 0),
    wards.reduce((s, x) => s + x.flhfs, 0), wards.reduce((s, x) => s + x.communities, 0),
    wards.reduce((s, x) => s + x.settlements, 0), wards.reduce((s, x) => s + x.households, 0),
    wards.reduce((s, x) => s + x.population, 0), ...bands.map((_, b) => wards.reduce((s, x) => s + x.ages[b]!, 0)),
    wards.reduce((s, x) => s + x.pwd, 0), "",
  ], GREEN);

  /* Age & Disability disaggregation */
  const disHeaders = ["State", "LGA", "Ward", "Community / Settlement", "Total Population", ...bands.map((b) => b.label), ...DISABILITY_TYPES.map((d) => d.label), "Total PWD"];
  const disWs = wb.addWorksheet("Age & Disability", { properties: { tabColor: { argb: PURPLE } } });
  disWs.columns = disHeaders.map((h, i) => ({ width: i < 4 ? 24 : Math.max(12, Math.min(22, h.length + 3)) }));
  titleBlock(disWs, "Age & Disability Disaggregation — Inclusive MDA Planning", subtitle, disHeaders.length);
  headerRow(disWs, 4, disHeaders, PURPLE);
  rows.forEach((e: any, i) => {
    disWs.getRow(5 + i).values = [
      e.state ?? "", e.lga ?? "", e.ward ?? "",
      e.settlement_name || e.community_name || "",
    populationFor(e, trachoma), ...bands.map((b) => n(e[b.field])),
      ...DISABILITY_TYPES.map((d) => n(e[d.field])),
      pwdTotalFor(e),
    ];
  });
  styleBody(disWs, 5, 4 + rows.length, disHeaders.length);
  for (let i = 0; i < rows.length; i++) {
    for (let c = 5; c <= disHeaders.length; c++) disWs.getRow(5 + i).getCell(c).numFmt = NUM;
  }

  /* Complete register — every captured field */
  const keys: string[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    for (const k of Object.keys(row || {})) {
      if (HIDDEN.has(k) || k.startsWith("__") || seen.has(k)) continue;
      seen.add(k);
      keys.push(k);
    }
  }
  const lead = ["state", "lga", "ward", "flhf_name", "community_name", "settlement_name"].filter((k) => seen.has(k));
  const tail = new Set(['id', 'created_at', 'updated_at', 'external_ref', 'notes', 'cdd_details']);
  const ordered = [...lead, ...keys.filter((k) => !lead.includes(k) && !tail.has(k)), ...keys.filter(k => tail.has(k))];
  if (!ordered.length) ordered.push('state', 'lga', 'ward', 'flhf_name', 'community_name', 'settlement_name');
  const regHeaders = ordered.map(LABEL);
  const reg = wb.addWorksheet("Complete Register", { properties: { tabColor: { argb: AMBER } } });
  reg.columns = regHeaders.map((h) => ({ width: Math.max(14, Math.min(30, h.length + 4)) }));
  titleBlock(reg, "Complete Project Register — every captured microplan record", subtitle, regHeaders.length);
  headerRow(reg, 4, regHeaders, WHO_DARK);
  rows.forEach((e: any, i) => {
    reg.getRow(5 + i).values = ordered.map((k) => {
      const v = e?.[k];
      if (v == null) return "";
      if (/^(year|planning_year|campaign_year)$/.test(k)) return String(v);
      return typeof v === "object" ? JSON.stringify(v) : (v as any);
    });
  });
  styleBody(reg, 5, 4 + rows.length, regHeaders.length);
  ordered.forEach((k, i) => {
    const col = reg.getColumn(i + 1);
    if (/account_number|phone|^id$/.test(k)) col.numFmt = '@';
    else if (/latitude|longitude/.test(k)) col.numFmt = '0.000000';
    else if (/distance.*km/.test(k)) col.numFmt = DEC;
  });
  const { people, audit } = addPersonnelSheets(wb, rows, subtitle);

  /* Data quality */
  const missing = (pred: (e: any) => boolean) => rows.filter(pred).length;
  const dq = wb.addWorksheet("Data Quality", { properties: { tabColor: { argb: RED } } });
  dq.columns = [{ width: 52 }, { width: 16 }, { width: 14 }];
  titleBlock(dq, "Data Quality & Completeness Checks", subtitle, 3);
  headerRow(dq, 4, ["Check", "Records affected", "% of total"], RED);
  const checks: [string, number][] = [
    ["Missing ward name", missing((e) => !geoKey(e.ward))],
    ["Missing health facility name", missing((e) => !geoKey(e.flhf_name))],
    ["Missing community and settlement name", missing((e) => !geoKey(e.community_name) && !geoKey(e.settlement_name))],
    ["Missing estimated total population", missing((e) => !n(e.estimated_total_population))],
    ["Missing household count", missing((e) => !n(e.number_of_households))],
    ["Households greater than estimated population", missing((e) => n(e.number_of_households) > n(e.estimated_total_population) && n(e.estimated_total_population) > 0)],
    ["Age bands do not sum to total population", missing((e) => {
      const tot = n(e.estimated_total_population);
      const sum = sumBands.reduce((t, b) => t + n(e[b.field]), 0);
      return tot > 0 && sum > 0 && Math.abs(sum - tot) > 1;
    })],
    ["No GPS coordinates for community or settlement", missing((e) => !e.community_latitude && !e.settlement_latitude)],
    ["No computable distance to health facility", missing((e) => effectiveDistanceKm(e) == null)],
  ];
  checks.forEach(([label, count], i) => {
    const row = dq.getRow(5 + i);
    row.values = [label, count, { formula: `IFERROR(B${5 + i}/${rows.length || 1},0)`, result: rows.length ? count / rows.length : 0 }];
    row.getCell(2).numFmt = NUM;
    row.getCell(3).numFmt = "0.0%";
    const tone = count === 0 ? GREEN : count / Math.max(1, rows.length) > 0.1 ? RED : AMBER;
    row.getCell(2).font = { name: "Arial", size: 9, bold: true, color: { argb: tone } };
  });
  styleBody(dq, 5, 4 + checks.length, 3);
  checks.forEach(([, count], i) => { dq.getCell(i + 5, 2).font = { name: 'Arial', size: 9, bold: true, color: { argb: count === 0 ? GREEN : RED } }; });

  const bankingQuality = wb.addWorksheet('Banking Quality', { properties: { tabColor: { argb: AMBER } } });
  bankingQuality.columns = [{ width: 53 }, { width: 21 }, { width: 26 }, { width: 75 }];
  titleBlock(bankingQuality, 'Personnel Banking — Quality & Verification Summary', 'Denominator: exported personnel / facility assignment rows; not unique people or approved payees.', 4);
  headerRow(bankingQuality, 4, ['Review indicator', 'Assignments affected', '% of assignments', 'Interpretation / required action'], WHO_DARK);
  const bankChecks: [string, number, string, string][] = [
    ['Missing account number', 16, 'Missing', 'Obtain the reported account number before any payment.'],
    ['Invalid account number format', 16, 'Invalid', 'Correct the format; exactly 10 digits as text, not all zeros.'],
    ['Incomplete banking details', 17, 'Incomplete', 'Obtain account name, account number and bank.'],
    ['Account name needs review', 17, 'Review account name', 'Confirm a meaningful account title with the institution.'],
    ['Bank / account checksum mismatch', 18, 'Bank / number mismatch', 'Confirm both the recorded bank and account number.'],
    ['Checksum unavailable / unsupported', 18, 'Code unavailable / not supported', 'Public payment codes are not always CBN checksum codes; verify independently.'],
    ['Conflicting account names', 19, 'Conflicting account names', 'Same bank/account with different reported names; investigate, never auto-correct.'],
    ['Repeated account assignments', 19, 'Repeated assignment — review', 'May be legitimate repeat assignments; not proof of duplicate payments.'],
    ['Ownership not bank-verified', 20, 'Not bank-verified', 'All accounts require authorized bank confirmation before payment.'],
  ];
  const auditField: Record<number, 'format' | 'complete' | 'checksum' | 'duplicate'> = { 16: 'format', 17: 'complete', 18: 'checksum', 19: 'duplicate' };
  bankChecks.forEach(([label, col, status, action], i) => {
    const r = i + 5; const letter = ({ 16: 'P', 17: 'Q', 18: 'R', 19: 'S', 20: 'T' } as Record<number, string>)[col];
    const count = col === 20 ? people.length : audit.filter(a => a[auditField[col]!] === status).length;
    bankingQuality.getRow(r).values = [label, { formula: people.length ? `COUNTIF('CDDs & Health Workers'!${letter}5:${letter}${people.length + 4},"${status}")` : '0', result: count }, { formula: `IFERROR(B${r}/${people.length || 1},0)`, result: people.length ? count / people.length : 0 }, action];
    bankingQuality.getCell(r, 2).numFmt = NUM; bankingQuality.getCell(r, 3).numFmt = '0.0%';
  });
  styleBody(bankingQuality, 5, 4 + bankChecks.length, 4);

  const dictionary = wb.addWorksheet('Field Guide', { properties: { tabColor: { argb: WHO_BLUE } } });
  dictionary.columns = [{ width: 38 }, { width: 44 }, { width: 66 }];
  titleBlock(dictionary, 'Complete Register — Field Guide', 'Original captured values are retained; empty cells mean not recorded, not measured zero.', 3);
  headerRow(dictionary, 4, ['Captured field key', 'Export column', 'Format / interpretation']);
  ordered.forEach((k, i) => { dictionary.getRow(i + 5).values = [k, LABEL(k), /account_number|phone/.test(k) ? 'Text; leading zeros retained. Reported only, not externally verified.' : /latitude|longitude/.test(k) ? 'Decimal degrees; original and corrected GPS are separate fields.' : /trachoma_1_9/.test(k) ? 'Separate overlapping child cohort; never added to the four population age bands.' : /details|metadata/.test(k) ? 'Structured source evidence retained as JSON.' : 'Captured source value; no missing-value imputation.']; });
  styleBody(dictionary, 5, ordered.length + 4, 3);
  for (const sheet of wb.worksheets) {
    sheet.properties.defaultRowHeight = 27;
    if (!sheet.views.length) sheet.views = [{ state: 'normal', showGridLines: false }];
    const visibleWidth = sheet.columns.reduce((width, column) => width + (column.hidden ? 0 : column.width || 20), 0);
    sheet.pageSetup = { paperSize: 9, orientation: sheet.columnCount > 5 ? 'landscape' : 'portrait', fitToPage: true, fitToWidth: Math.max(1, Math.ceil(visibleWidth / (sheet.columnCount > 5 ? 155 : 120))), fitToHeight: 0, horizontalCentered: true, margins: { left: 0.3, right: 0.3, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 }, printTitlesRow: '1:4', ...(sheet.columnCount > 5 ? { printTitlesColumn: 'A:B' } : {}), printArea: `A1:${sheet.getColumn(sheet.columnCount).letter}${sheet.rowCount}` };
    sheet.headerFooter.oddFooter = '&LAmehnities · Confidential programme data&CWHO-inspired microplanning report&RPage &P of &N';
  }
  cover.eachRow(row => { row.eachCell(cell => { cell.alignment = { vertical: 'middle', wrapText: true }; }); if (row.number > 3) row.height = Math.max(30, Math.min(85, Math.ceil(String(row.getCell(2).value ?? '').length / 65) * 15 + 12)); });
  return wb;
}

function bankReferenceDates() { return 'Institution list: 14 Nov 2026 · available payment codes: 2 Dec 2026'; }

export async function prepareProjectDataWorkbook(entries: ProjectDataRow[], meta: ProjectDataMeta) {
  const wb = buildProjectDataWorkbook(entries, meta);

  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const slug = (s: string) => s.replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "Project";
  const fileName = `NTD-Microplan-Complete-Data-${slug(meta.project)}-${new Date().toISOString().slice(0, 10)}.xlsx`;
  return { blob, fileName };
}

export function downloadPreparedProjectWorkbook({ blob, fileName }: { blob: Blob; fileName: string }) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return fileName;
}

export async function exportProjectDataWorkbook(entries: ProjectDataRow[], meta: ProjectDataMeta) {
  return downloadPreparedProjectWorkbook(await prepareProjectDataWorkbook(entries, meta));
}
