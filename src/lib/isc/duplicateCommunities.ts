import { parseGps } from "./checklistGpsQuality";
import { haversineKm } from "@/lib/microplanning/distance";

export interface CommunityVisit {
  id: string; name: string; facility: string; ward: string; lga: string; state: string;
  monitor: string; date: string; gps: unknown;
}
export interface DuplicateVisit extends Omit<CommunityVisit, "gps"> {
  point: { lat: number; lng: number; accuracy: number | null } | null;
}
export interface DuplicateCommunityGroup {
  id: string; name: string; facility: string; ward: string; lga: string; state: string;
  names: string[]; facilities: string[]; visits: DuplicateVisit[];
  match: "exact" | "fuzzy"; similarity: number;
  monitors: string[]; monitorType: "same" | "different" | "unknown";
  missingMonitors: number; missingGps: number; uniquePoints: number;
}
export interface DuplicateCommunityReport { groups: DuplicateCommunityGroup[]; checked: number; excluded: number }
export const COMMUNITY_MATCH_THRESHOLD = 0.88;
export const FACILITY_MATCH_THRESHOLD = 0.85;

export function normalizePlace(value: string): string {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
}
const usable = (s: string) => !!normalizePlace(s) && !/^(na|n a|none|unknown|not recorded|not available|community visit)$/.test(normalizePlace(s));
const facilityKey = (s: string) => normalizePlace(s).replace(/\bprimary health (?:centre|center)\b/g, "phc").replace(/\bhealth center\b/g, "health centre");
const sortedTokens = (s: string) => s.split(" ").sort().join(" ");

/** Normalized edit similarity; numbered places are never merged across different numbers. */
export function placeSimilarity(a: string, b: string): number {
  if (a === b) return 1;
  if (!a || !b || Math.min(a.length, b.length) <= 4) return 0;
  if ((a.match(/\d+/g) ?? []).join("|") !== (b.match(/\d+/g) ?? []).join("|")) return 0;
  const edit = (x: string, y: string) => {
    if (Math.min(x.length, y.length) / Math.max(x.length, y.length) < FACILITY_MATCH_THRESHOLD) return 0;
    let prev = Array.from({ length: y.length + 1 }, (_, i) => i);
    for (let i = 1; i <= x.length; i++) {
      const curr = [i];
      for (let j = 1; j <= y.length; j++) curr[j] = Math.min(curr[j - 1]! + 1, prev[j]! + 1, prev[j - 1]! + (x[i - 1] === y[j - 1] ? 0 : 1));
      prev = curr;
    }
    return 1 - prev[y.length]! / Math.max(x.length, y.length);
  };
  return Math.max(edit(a, b), edit(sortedTokens(a), sortedTokens(b)));
}

/** Collapse exact spellings first; compare unique names only inside complete State/LGA/Ward scopes.
 * Complete-link grouping prevents a chain of weak matches from combining unrelated places.
 */
export function analyseDuplicateCommunities(inputs: readonly CommunityVisit[]): DuplicateCommunityReport {
  type Variant = { name: string; facility: string; visits: CommunityVisit[] };
  const scopes = new Map<string, Map<string, Variant>>();
  let excluded = 0;
  for (const v of inputs) {
    if (![v.name, v.facility, v.ward, v.lga, v.state].every(usable)) { excluded++; continue; }
    const scope = JSON.stringify([v.state, v.lga, v.ward].map(normalizePlace));
    const variants = scopes.get(scope) ?? new Map<string, Variant>(); scopes.set(scope, variants);
    const name = normalizePlace(v.name), facility = facilityKey(v.facility), key = JSON.stringify([name, facility]);
    const variant = variants.get(key) ?? { name, facility, visits: [] }; variants.set(key, variant); variant.visits.push(v);
  }
  const groups: DuplicateCommunityGroup[] = [];
  for (const [scope, variants] of scopes) {
    const clusters: { variants: Variant[]; similarity: number }[] = [];
    for (const v of [...variants.values()].sort((a, b) => b.visits.length - a.visits.length || a.name.localeCompare(b.name) || a.facility.localeCompare(b.facility))) {
      let best: (typeof clusters)[number] | undefined, score = 0;
      for (const c of clusters) {
        let minimum = 1, valid = true;
        for (const existing of c.variants) {
          const community = placeSimilarity(v.name, existing.name), facility = placeSimilarity(v.facility, existing.facility);
          if (community < COMMUNITY_MATCH_THRESHOLD || facility < FACILITY_MATCH_THRESHOLD) { valid = false; break; }
          minimum = Math.min(minimum, community, facility);
        }
        if (valid && minimum > score) { best = c; score = minimum; }
      }
      if (best) { best.variants.push(v); best.similarity = Math.min(best.similarity, score); }
      else clusters.push({ variants: [v], similarity: 1 });
    }
    for (const c of clusters) {
      const visits = c.variants.flatMap((v) => v.visits).map(({ gps, ...v }) => ({ ...v, point: parseGps(gps) }));
      if (visits.length < 2) continue;
      visits.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
      const first = c.variants[0]!.visits[0];
      const monitors = [...new Map(visits.filter((v) => usable(v.monitor)).map((v) => [normalizePlace(v.monitor), v.monitor])).values()];
      const missingMonitors = visits.filter((v) => !usable(v.monitor)).length;
      groups.push({ id: `${scope}|${c.variants[0]!.name}|${c.variants[0]!.facility}`, name: first!.name, facility: first!.facility,
        ward: first!.ward, lga: first!.lga, state: first!.state, visits,
        names: [...new Set(visits.map((v) => v.name))], facilities: [...new Set(visits.map((v) => v.facility))],
        match: c.variants.length > 1 ? "fuzzy" : "exact", similarity: c.similarity,
        monitors, missingMonitors, monitorType: monitors.length > 1 ? "different" : missingMonitors ? "unknown" : "same",
        missingGps: visits.filter((v) => !v.point).length,
        uniquePoints: new Set(visits.filter((v) => v.point).map((v) => `${v.point!.lat}|${v.point!.lng}`)).size,
      });
    }
  }
  groups.sort((a, b) => b.visits.length - a.visits.length || a.id.localeCompare(b.id));
  return { groups, checked: inputs.length - excluded, excluded };
}

/** All visit pairs remain reachable without materializing n² rows, even for large repeat groups. */
export function communityDistancePage(visits: readonly DuplicateVisit[], page = 1, size = 20) {
  const total = visits.length * (visits.length - 1) / 2;
  let index = Math.min(Math.max(0, (page - 1) * size), Math.max(0, total - 1));
  let a = 0;
  while (a < visits.length - 1 && index >= visits.length - a - 1) { index -= visits.length - a - 1; a++; }
  let b = a + 1 + index;
  const rows: { a: DuplicateVisit; b: DuplicateVisit; metres: number | null }[] = [];
  while (a < visits.length - 1 && rows.length < size) {
    const x = visits[a], y = visits[b];
    rows.push({ a: x!, b: y!, metres: x!.point && y!.point ? haversineKm(x!.point.lat, x!.point.lng, y!.point.lat, y!.point.lng) * 1000 : null });
    b++; if (b >= visits.length) { a++; b = a + 1; }
  }
  return { rows, total };
}
export const formatCommunityDistance = (metres: number | null) => metres == null ? "Not calculable · GPS missing" : metres === 0 ? "0 m · same coordinates" : metres < 1000 ? `${metres < 1 ? metres.toFixed(2) : metres.toFixed(1)} m` : `${(metres / 1000).toFixed(2)} km`;
