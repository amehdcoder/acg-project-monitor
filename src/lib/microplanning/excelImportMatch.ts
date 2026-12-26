// Fuzzy Excel → microplan field matching and record matching for uploads.
export type ImportFieldKind = "text" | "number" | "boolean";
export interface ImportField { field: string; label: string; kind: ImportFieldKind; group: string; required?: boolean | undefined; aliases: string[] }

const f = (field: string, label: string, kind: ImportFieldKind, group: string, aliases: string[] = [], required = false): ImportField =>
  ({ field, label, kind, group, aliases, required });

export const IMPORT_FIELDS: ImportField[] = [
  f("state", "State", "text", "Location", ["state name", "statename"], true),
  f("lga", "LGA", "text", "Location", ["local government", "local government area", "lga name"], true),
  f("ward", "Ward", "text", "Location", ["ward name", "political ward"], true),
  f("flhf_name", "Name of FLHF", "text", "Location", ["flhf", "health facility", "facility", "facility name", "phc", "hf name"], true),
  f("community_name", "Name of Community", "text", "Location", ["community", "village", "community village", "locality"], true),
  f("settlement_name", "Name of Settlements", "text", "Location", ["settlement", "hamlet", "settlements", "unguwa"]),
  f("year_of_microplanning", "Year of Microplanning", "number", "Planning", ["year", "microplan year"]),
  f("population_source", "Source of Population Data", "text", "Planning", ["population source", "data source"]),
  f("campaign_type", "Campaign Type", "text", "Planning", ["campaign", "mda type"]),
  f("flhf_incharge_name", "Name of FLHF In-charge", "text", "Contacts", ["in charge", "incharge", "oic"]),
  f("flhf_incharge_phone", "Phone Number of FLHF In-charge", "text", "Contacts", ["incharge phone", "oic phone"]),
  f("community_leader_name", "Name of Community Leader", "text", "Contacts", ["community leader", "village head", "leader"]),
  f("community_leader_phone", "Phone Number of Community Leader", "text", "Contacts", ["leader phone"]),
  f("settlement_mai_unguwa", "Name of Mai Unguwa", "text", "Contacts", ["mai unguwa"]),
  f("cdd_names", "Name(s) of CDD", "text", "Contacts", ["cdd", "cdd name", "drug distributor"]),
  f("cdd_phone_numbers", "Phone Number(s) of CDD(s)", "text", "Contacts", ["cdd phone"]),
  f("cdd_from_community", "Is CDD from Community/Settlement", "boolean", "Contacts", ["cdd from community"]),
  f("number_of_households", "Number of HHs", "number", "Population", ["households", "hh", "no of households", "number of households", "hhs"]),
  f("estimated_total_population", "Estimated Total Population", "number", "Population", ["total population", "population", "pop", "total pop"]),
  f("estimated_children_0_4", "Children 0 - 4 Years", "number", "Population", ["0 4", "under 5", "children under five", "0 4 years"]),
  f("estimated_children_5_14", "Children 5 - 14 Years", "number", "Population", ["5 14", "school age", "5 14 years"]),
  f("estimated_adults_15_plus", "Adults 15+ Years", "number", "Population", ["15 above", "adults", "15 plus", "15 years and above"]),
  f("trachoma_0_5_months", "Trachoma: 0-5 Months", "number", "Trachoma ages", ["0 5 months"]),
  f("trachoma_6m_6y", "Trachoma: 6 Months - 6 Years", "number", "Trachoma ages", ["6 months 6 years", "6m 6y"]),
  f("trachoma_7_14y", "Trachoma: 7 - 14 Years", "number", "Trachoma ages", ["7 14", "7 14 years"]),
  f("trachoma_15_plus", "Trachoma: 15+ Years", "number", "Trachoma ages", ["trachoma 15", "trachoma adults"]),
  f("community_distance_to_flhf_km", "Distance of Community to FLHF (KM)", "number", "Access", ["distance", "community distance", "distance km"]),
  f("settlement_distance_to_flhf_km", "Distance of Settlement to FLHF (KM)", "number", "Access", ["settlement distance"]),
  f("terrain_type", "Type of Terrain", "text", "Access", ["terrain"]),
  f("accessibility", "Accessibility", "text", "Access", ["access", "hard to reach"]),
  f("security_clearance", "Security Clearance", "text", "Access", ["security", "insecurity"]),
  f("community_latitude", "Community Latitude", "number", "GPS", ["latitude", "lat", "gps latitude", "y"]),
  f("community_longitude", "Community Longitude", "number", "GPS", ["longitude", "lng", "lon", "long", "gps longitude", "x"]),
  f("flhf_latitude", "FLHF Latitude", "number", "GPS", ["facility latitude", "hf lat"]),
  f("flhf_longitude", "FLHF Longitude", "number", "GPS", ["facility longitude", "hf long"]),
  f("settlement_latitude", "Settlement Latitude", "number", "GPS", ["settlement lat"]),
  f("settlement_longitude", "Settlement Longitude", "number", "GPS", ["settlement long"]),
  f("notes", "Notes", "text", "Other", ["remarks", "comments", "comment"]),
];

export const normHeader = (s: unknown) =>
  String(s ?? "").toLowerCase().replace(/\*+/g, "").replace(/[_\-/().:+]/g, " ").replace(/\s+/g, " ")
    .replace(/\b(name of|number of|no of|estimated|est|the)\b/g, " ").replace(/\s+/g, " ").trim();

const bigrams = (s: string) => { const out: string[] = []; const t = s.replace(/\s/g, ""); for (let i = 0; i < t.length - 1; i++) out.push(t.slice(i, i + 2)); return out; };
export function similarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const A = bigrams(a), B = bigrams(b); if (!A.length || !B.length) return 0;
  const m = new Map<string, number>(); A.forEach((x) => m.set(x, (m.get(x) || 0) + 1));
  let hit = 0; for (const x of B) { const c = m.get(x) || 0; if (c > 0) { hit++; m.set(x, c - 1); } }
  const dice = (2 * hit) / (A.length + B.length);
  const ta = new Set(a.split(" ")), tb = b.split(" ");
  const tok = tb.filter((t) => ta.has(t)).length / Math.max(ta.size, tb.length);
  return Math.max(dice, tok);
}

export interface ColumnSuggestion { header: string; index: number; field: string | null; score: number }

/** Best one-to-one header→field assignment (greedy by score). */
export function suggestColumnMapping(headers: string[], minScore = 0.62): ColumnSuggestion[] {
  const cands: { i: number; field: string; score: number }[] = [];
  headers.forEach((h, i) => {
    const nh = normHeader(h); if (!nh) return;
    for (const fd of IMPORT_FIELDS) {
      const names = [fd.label, fd.field.replace(/_/g, " "), ...fd.aliases].map(normHeader);
      let s = Math.max(...names.map((n) => similarity(nh, n)));
      // Lat/lng and trachoma cues must agree to avoid cross-matches.
      if (/trachoma/.test(nh) !== fd.field.startsWith("trachoma")) s *= 0.6;
      if (/settlement/.test(nh) !== fd.field.startsWith("settlement")) s *= 0.8;
      if (/(flhf|facility|hf)/.test(nh) !== fd.field.startsWith("flhf")) s *= 0.8;
      if (s >= minScore) cands.push({ i, field: fd.field, score: s });
    }
  });
  cands.sort((a, b) => b.score - a.score);
  const usedI = new Set<number>(), usedF = new Set<string>();
  const out: ColumnSuggestion[] = headers.map((h, i) => ({ header: String(h ?? ""), index: i, field: null, score: 0 }));
  for (const c of cands) {
    if (usedI.has(c.i) || usedF.has(c.field)) continue;
    usedI.add(c.i); usedF.add(c.field); out[c.i]!.field = c.field; out[c.i]!.score = c.score;
  }
  return out;
}

export function findHeaderRow(rows: unknown[][], scan = 15): number {
  let best = 0, bestHits = -1;
  for (let r = 0; r < Math.min(rows.length, scan); r++) {
    const hits = suggestColumnMapping((rows[r] || []).map((c) => String(c ?? ""))).filter((s) => s.field).length;
    if (hits > bestHits) { bestHits = hits; best = r; }
  }
  return best;
}

const toNumber = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(/,/g, "").trim());
  return Number.isFinite(n) ? n : null;
};

export interface ParsedRow { rowNumber: number; data: Record<string, any>; errors: string[]; warnings: string[] }

export function parseRows(rows: unknown[][], headerRow: number, mapping: Record<number, string | null>): ParsedRow[] {
  const byField = new Map(IMPORT_FIELDS.map((x) => [x.field, x]));
  const out: ParsedRow[] = [];
  for (let r = headerRow + 1; r < rows.length; r++) {
    const row = rows[r] || [];
    if (!row.some((c) => c !== null && c !== undefined && String(c).trim() !== "")) continue;
    const data: Record<string, any> = {}; const errors: string[] = []; const warnings: string[] = [];
    for (const [idxStr, field] of Object.entries(mapping)) {
      if (!field) continue; const fd = byField.get(field)!; const raw = row[Number(idxStr)];
      if (raw === null || raw === undefined || String(raw).trim() === "") continue;
      if (fd.kind === "number") {
        const n = toNumber(raw);
        if (n === null) { warnings.push(`${fd.label}: "${raw}" is not a number`); continue; }
        if (n < 0) { errors.push(`${fd.label} cannot be negative`); continue; }
        data[field] = n;
      } else if (fd.kind === "boolean") data[field] = /^(yes|y|true|1)$/i.test(String(raw).trim());
      else data[field] = String(raw).trim();
    }
    for (const fd of IMPORT_FIELDS) if (fd.required && !data[fd.field]) errors.push(`Missing ${fd.label}`);
    for (const [la, lo] of [["community_latitude", "community_longitude"], ["flhf_latitude", "flhf_longitude"], ["settlement_latitude", "settlement_longitude"]]) {
      const a = data[la!], o = data[lo!];
      if (a != null && (a < 2 || a > 15)) { warnings.push(`${la!.replace(/_/g, " ")} outside Nigeria — ignored`); delete data[la!]; delete data[lo!]; }
      else if (o != null && (o < 2 || o > 15.5)) { warnings.push(`${lo!.replace(/_/g, " ")} outside Nigeria — ignored`); delete data[la!]; delete data[lo!]; }
    }
    if (data["estimated_total_population"] == null) {
      const t = ["trachoma_0_5_months", "trachoma_6m_6y", "trachoma_7_14y", "trachoma_15_plus"].map((k) => data[k]);
      const s = ["estimated_children_0_4", "estimated_children_5_14", "estimated_adults_15_plus"].map((k) => data[k]);
      if (t.some((v) => v != null)) data["estimated_total_population"] = t.reduce((a, v) => a + (v || 0), 0);
      else if (s.some((v) => v != null)) data["estimated_total_population"] = s.reduce((a, v) => a + (v || 0), 0);
    }
    out.push({ rowNumber: r + 1, data, errors, warnings });
  }
  return out;
}

const placeNorm = (s: unknown) => String(s ?? "").toLowerCase().replace(/\b(lga|ward|phc|bhc|hp|health post|primary health (care|centre|center)|clinic|community|village)\b/g, " ")
  .replace(/[^a-z0-9]+/g, " ").trim();

export const placeKey = (e: any) =>
  [e.lga, e.ward, e.flhf_name, e.community_name, e.settlement_name].map(placeNorm).join("|");

export interface RecordMatch { existingId: string | null; score: number }

// Numbers in a place name identify distinct places ("Unguwa 2" vs "Unguwa 3").
const placeNumbers = (s: unknown) => (placeNorm(s).match(/\d+/g) ?? []).join(" ");

/**
 * Fuzzy-match an uploaded row to an existing dashboard record in the same project.
 * Records in `claimed` were already matched by another uploaded row and are never
 * matched again, so two different places in one file cannot collapse into one record.
 */
export function matchExisting(data: Record<string, any>, existing: any[], index?: Map<string, any[]>, claimed?: Set<string>): RecordMatch {
  const free = (e: any) => !claimed?.has(e.id);
  const exact = (index ? index.get(`k|${placeKey(data)}`) ?? [] : existing.filter((e) => placeKey(e) === placeKey(data))).find(free);
  if (exact) return { existingId: exact.id, score: 1 };
  const pool = index?.get(`w|${placeNorm(data["ward"])}`) ?? index?.get(`l|${placeNorm(data["lga"])}`) ?? existing;
  const commNum = placeNumbers(data["community_name"]), settNum = placeNumbers(data["settlement_name"]);
  let best: RecordMatch = { existingId: null, score: 0 };
  for (const e of pool) {
    if (!free(e) || placeNumbers(e.community_name) !== commNum || placeNumbers(e.settlement_name) !== settNum) continue;
    const geo = similarity(placeNorm(e.lga), placeNorm(data["lga"])) * similarity(placeNorm(e.ward), placeNorm(data["ward"]));
    if (geo < 0.7) continue;
    const comm = similarity(placeNorm(e.community_name), placeNorm(data["community_name"]));
    const sa = placeNorm(e.settlement_name), sb = placeNorm(data["settlement_name"]);
    const sett = !sa && !sb ? 1 : !sa || !sb ? 0 : similarity(sa, sb);
    const fac = similarity(placeNorm(e.flhf_name), placeNorm(data["flhf_name"]));
    const score = geo * (0.5 * comm + 0.35 * sett + 0.15 * fac);
    if (comm >= 0.75 && sett >= 0.8 && score > best.score) best = { existingId: e.id, score };
  }
  return best.score >= 0.75 ? best : { existingId: null, score: best.score };
}

export const buildWardIndex = (existing: any[]) => {
  const m = new Map<string, any[]>();
  const add = (k: string, e: any) => (m.get(k) || m.set(k, []).get(k)!).push(e);
  for (const e of existing) { add(`w|${placeNorm(e.ward)}`, e); add(`l|${placeNorm(e.lga)}`, e); add(`k|${placeKey(e)}`, e); }
  return m;
};

export interface ReviewedImportRow extends ParsedRow {
  action: "create" | "update" | "skip";
  matchId: string | null;
  score: number;
}

/** Build the complete review off the main thread; omitted GPS/notes stay intact. */
export function buildImportReview(
  rows: unknown[][],
  headerRow: number,
  mapping: Record<number, string | null>,
  existing: any[],
): ReviewedImportRow[] {
  const parsed = parseRows(rows, headerRow, mapping);
  const index = buildWardIndex(existing);
  const byId = new Map(existing.map((entry) => [entry.id, entry]));
  // A row is "repeated" only when the same place appears again in the file.
  const seenPlaces = new Set<string>();
  const repeated = parsed.map((row) => {
    if (row.errors.length) return false;
    const key = placeKey(row.data);
    if (seenPlaces.has(key)) return true;
    seenPlaces.add(key); return false;
  });
  // Exact place matches claim their records first; fuzzy matches then use only
  // records no other uploaded row has claimed.
  const claimed = new Set<string>();
  const matches: (RecordMatch | null)[] = parsed.map((row, i) => {
    if (row.errors.length || repeated[i]) return null;
    const exact = (index.get(`k|${placeKey(row.data)}`) ?? []).find((e) => !claimed.has(e.id));
    if (!exact) return null;
    claimed.add(exact.id);
    return { existingId: exact.id, score: 1 };
  });
  parsed.forEach((row, i) => {
    if (row.errors.length || repeated[i] || matches[i]) return;
    const match = matchExisting(row.data, existing, index, claimed);
    if (match.existingId) claimed.add(match.existingId);
    matches[i] = match;
  });

  return parsed.map((row, i) => {
    if (row.errors.length) return { ...row, action: "skip", matchId: null, score: 0 };
    if (repeated[i]) return { ...row, action: "skip", errors: ["Repeated in this file"], matchId: null, score: 0 };
    const match = matches[i] ?? { existingId: null, score: 0 };
    const previous = match.existingId ? byId.get(match.existingId) : undefined;
    const data = { ...row.data };
    for (const slot of ["community", "settlement", "flhf"]) {
      for (const suffix of ["latitude", "longitude", "lat_override", "lng_override"]) {
        const key = `${slot}_${suffix}`;
        if (data[key] == null && previous?.[key] != null) data[key] = previous[key];
      }
    }
    if (data["notes"] == null && previous?.notes) data["notes"] = previous.notes;
    return {
      ...row,
      data,
      action: match.existingId ? "update" : "create",
      matchId: match.existingId,
      score: match.score,
    };
  });
}

export function countImportReview(rows: ReviewedImportRow[]) {
  const counts = { create: 0, update: 0, skip: 0, warn: 0 };
  for (const row of rows) {
    if (row.action !== "skip") counts[row.action] += 1;
    else counts.skip += 1;
    if (row.warnings.length) counts.warn += 1;
  }
  return counts;
}
