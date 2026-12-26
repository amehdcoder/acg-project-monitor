/**
 * Planning units for the Communities KPI: every unique settlement, plus every
 * community that has no settlement recorded under it. A community with
 * settlements is represented by its settlements (never counted twice).
 */
export interface SettlementUnitRow {
  state?: string | null | undefined; lga?: string | null | undefined; ward?: string | null | undefined;
  flhf_name?: string | null | undefined; community_name?: string | null | undefined; settlement_name?: string | null | undefined;
  project_id?: string | null | undefined;
  community_latitude?: number | null | undefined; community_longitude?: number | null | undefined;
  settlement_latitude?: number | null | undefined; settlement_longitude?: number | null | undefined;
  community_lat_override?: number | null | undefined; community_lng_override?: number | null | undefined;
  settlement_lat_override?: number | null | undefined; settlement_lng_override?: number | null | undefined;
  extra_metadata?: unknown;
}

const norm = (v?: string | null) => (v ?? "").toString().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
  .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function countSettlementUnits(rows: SettlementUnitRow[]) {
  const settlements = new Set<string>();
  const withSettlements = new Set<string>();
  const allCommunities = new Set<string>();
  for (const r of rows) {
    const community = norm(r.community_name);
    const settlement = norm(r.settlement_name);
    if (!community && !settlement) continue;
    const ck = communityKey(r);
    allCommunities.add(ck);
    if (settlement) {
      settlements.add(ck + "|" + settlement);
      withSettlements.add(ck);
    }
  }
  let communitiesWithoutSettlements = 0;
  allCommunities.forEach(k => { if (!withSettlements.has(k)) communitiesWithoutSettlements++; });
  return {
    uniqueSettlements: settlements.size,
    communitiesWithoutSettlements,
    communities: allCommunities.size,
    total: settlements.size + communitiesWithoutSettlements,
  };
}

const communityKey = (r: SettlementUnitRow) => [r.project_id, r.state, r.lga, r.ward, r.flhf_name, r.community_name].map(norm).join("|");

function validPoint(lat: unknown, lng: unknown): [number, number] | null {
  if (typeof lat !== "number" || typeof lng !== "number" || !Number.isFinite(lat) || !Number.isFinite(lng)
    || Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) return null;
  return [lat, lng];
}

/** Settlement-owned GPS first; legacy community evidence remains usable, but
 * a nested settlement must never inherit its parent's location. No FLHF GPS. */
function planningPoint(r: SettlementUnitRow): [number, number] | null {
  const metadata = r.extra_metadata as { ame_microplan?: { kind?: string | undefined } | undefined } | null;
  const nested = metadata?.ame_microplan?.kind === "settlement";
  const own = validPoint(r.settlement_lat_override, r.settlement_lng_override)
    ?? validPoint(r.settlement_latitude, r.settlement_longitude);
  if (nested) return own;
  const community = validPoint(r.community_lat_override, r.community_lng_override)
    ?? validPoint(r.community_latitude, r.community_longitude);
  return norm(r.settlement_name) ? own ?? community : community;
}

/** Reconcile records against unique planning units using the very same scope.
 * Parent/repeat records are retained, not relabelled as extra unique places. */
export function summarizeSettlementUnits(rows: SettlementUnitRow[]) {
  const units = countSettlementUnits(rows);
  const settlementCommunities = new Set<string>();
  for (const row of rows) if (norm(row.settlement_name)) settlementCommunities.add(communityKey(row));
  const locatedUnits = new Set<string>();
  const positions = new Set<string>();
  let unnamedRecords = 0, geotaggedRecords = 0, supportingRecords = 0, repeatedUnitRecords = 0;
  const seenUnits = new Set<string>();
  for (const row of rows) {
    const ck = communityKey(row), settlement = norm(row.settlement_name), community = norm(row.community_name);
    const point = planningPoint(row);
    if (point) geotaggedRecords++;
    if (!community && !settlement) { unnamedRecords++; continue; }
    if (!settlement && settlementCommunities.has(ck)) { supportingRecords++; continue; }
    const key = settlement ? `${ck}|${settlement}` : ck;
    if (seenUnits.has(key)) repeatedUnitRecords++;
    seenUnits.add(key);
    if (point) {
      locatedUnits.add(key);
      positions.add(JSON.stringify(point));
    }
  }
  return {
    ...units, records: rows.length, unnamedRecords, supportingRecords, repeatedUnitRecords,
    geotaggedRecords, geotaggedUnits: locatedUnits.size, unitsWithoutGps: units.total - locatedUnits.size,
    uniqueGpsPositions: positions.size,
    geotaggedPct: units.total ? locatedUnits.size / units.total * 100 : 0,
  };
}
