export interface SortColumn<T> { key: string; label: string; value: (row: T) => string | number | null | undefined }
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const missing = (v: unknown) => v == null || (typeof v === 'number' && !Number.isFinite(v)) || (typeof v === 'string' && (!v.trim() || ['—', 'Not recorded', 'Name not recorded'].includes(v)));
/** Extract once per row; stable ties, numeric comparison and missing-last in both directions. */
export function sortChecklistRows<T>(rows: T[], value: SortColumn<T>['value'], direction: 'asc' | 'desc'): T[] {
  return rows.map((row, index) => ({ row, index, value: value(row) })).sort((a, b) => {
    const am = missing(a.value), bm = missing(b.value);
    if (am || bm) return am === bm ? a.index - b.index : am ? 1 : -1;
    const comparison = typeof a.value === 'number' && typeof b.value === 'number' ? a.value - b.value : collator.compare(String(a.value), String(b.value));
    return comparison * (direction === 'desc' ? -1 : 1) || a.index - b.index;
  }).map(v => v.row);
}
