import { csvCell } from '@/lib/security/csvSafe';
export type HouseholdRow = Record<string, unknown>;
export const OFFER_FIELD = 'Were_you_OFFERED_the_medicine_s';
const normalize = (v: unknown) => String(v ?? '').trim().toLowerCase().replace(/[_\s]+/g, ' ');
export function offerStatus(value: unknown): 'not-offered' | 'offered' | 'unknown' {
  const v = normalize(value);
  if (v === 'not offered any required 1' || v === 'not offered any required') return 'not-offered';
  if (['offered all required 1', 'offered all required', 'offered (but not all required)'].includes(v)) return 'offered';
  return 'unknown';
}
export function gapBand(percent: number): 'Higher gap' | 'Moderate gap' | 'Lower gap' {
  return percent >= 50 ? 'Higher gap' : percent >= 25 ? 'Moderate gap' : 'Lower gap';
}
export interface OfferGapGroup {
  key: string; scope: string[]; total: number; answered: number; unknown: number; rows: HouseholdRow[]; percent: number;
}
export function buildHouseholdOfferGaps(rows: HouseholdRow[]): OfferGapGroup[] {
  const groups = new Map<string, OfferGapGroup>();
  for (const row of rows) {
    const scope = ['State', 'LGA', 'Ward', 'FLHF', 'COMMUNITIES'].map(k => String(row[k] ?? '').trim() || 'Not recorded');
    const key = JSON.stringify(scope.map(normalize));
    let g = groups.get(key);
    if (!g) { g = {key, scope, total: 0, answered: 0, unknown: 0, rows: [], percent: 0}; groups.set(key, g); }
    g.total++;
    const status = offerStatus(row[OFFER_FIELD]);
    if (status === 'unknown') g.unknown++; else g.answered++;
    if (status === 'not-offered') g.rows.push(row);
  }
  return [...groups.values()].filter(g => g.rows.length).map(g => ({...g, percent: 100 * g.rows.length / g.answered}))
    .sort((a,b) => b.rows.length - a.rows.length || a.scope.join('\0').localeCompare(b.scope.join('\0')));
}

/** One community per row, ordered by administrative hierarchy; no household identities. */
export function householdOfferGapCsv(groups: OfferGapGroup[]): string {
  const headers = ['State', 'LGA', 'Ward', 'FLHF', 'Community', 'Not-offered household interviews', 'Answered offer questions', 'Total household interviews', 'Unknown or missing offer answers', 'Not-offered percentage of answered questions', 'Gap band (display only)', 'Count basis'];
  const rows = [...groups].sort((a,b) => a.scope.join('\0').localeCompare(b.scope.join('\0'))).map(g => [
    ...g.scope, g.rows.length, g.answered, g.total, g.unknown, g.percent.toFixed(1), gapBand(g.percent),
    'Recorded interviews; repeat visits remain separate; not unique households or a census',
  ]);
  return '\ufeff' + [headers, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n');
}
