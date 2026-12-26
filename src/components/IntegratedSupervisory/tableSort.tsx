import { useMemo, useRef, useSyncExternalStore } from 'react';
import { ArrowDownWideNarrow, ArrowUpWideNarrow, RotateCcw } from 'lucide-react';
import { sortChecklistRows, type SortColumn } from './tableSortValues';
export type { SortColumn } from './tableSortValues';
const subscribe = (fn: () => void) => { window.addEventListener('popstate', fn); window.addEventListener('checklist-sort', fn); return () => { window.removeEventListener('popstate', fn); window.removeEventListener('checklist-sort', fn); }; };
/** URL stores field identifiers only, never names, coordinates or record values. */
export function useTableSort<T>(rows: T[], columns: SortColumn<T>[], id: string, defaultKey = '', defaultDirection: 'asc' | 'desc' = 'asc') {
  const param = `isc-sort-${id}`;
  const query = useSyncExternalStore(subscribe, () => new URLSearchParams(window.location.search).get(param), () => null);
  const raw = query?.split(':');
  const key = raw?.[0] === '' || columns.some(c => c.key === raw?.[0]) ? raw![0] : defaultKey;
  const direction = raw?.[1] === 'asc' || raw?.[1] === 'desc' ? raw[1] : defaultDirection;
  const column = columns.find(c => c.key === key);
  const columnRef = useRef(column); columnRef.current = column;
  const sorted = useMemo(() => columnRef.current ? sortChecklistRows(rows, columnRef.current.value, direction) : rows, [rows, key, direction]);
  const update = (nextKey: string, nextDirection: string) => {
    const url = new URL(window.location.href);
    if (nextKey === defaultKey && nextDirection === defaultDirection) url.searchParams.delete(param);
    else url.searchParams.set(param, `${nextKey}:${nextDirection}`);
    window.history.replaceState(window.history.state, '', url);
    window.dispatchEvent(new Event('checklist-sort'));
  };
  const controls = <div role="group" aria-label={`${id} table sorting`} className="my-2 flex min-w-0 flex-wrap items-center gap-2 rounded-lg border border-current/15 bg-muted/10 p-2 text-xs">
    <span className="inline-flex items-center gap-1 font-semibold">{direction === 'desc' ? <ArrowDownWideNarrow className="h-4 w-4"/> : <ArrowUpWideNarrow className="h-4 w-4"/>} Sort by</span>
    <select aria-label={`Sort ${id} by`} className="min-h-11 min-w-0 max-w-full rounded-md border bg-background px-2 text-foreground" value={key} onChange={e => update(e.target.value, direction)}>
      <option value="">Original order</option>{columns.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
    </select>
    <select aria-label={`Sort ${id} direction`} className="min-h-11 rounded-md border bg-background px-2 text-foreground" value={direction} disabled={!key} onChange={e => update(key!, e.target.value)}><option value="asc">Ascending · A–Z / lowest first</option><option value="desc">Descending · Z–A / highest first</option></select>
    <button type="button" aria-label={`Reset ${id} sorting`} className="inline-flex min-h-11 items-center gap-1 rounded-md px-2 hover:bg-muted/30 focus-visible:outline focus-visible:outline-2" onClick={() => update(defaultKey, defaultDirection)}><RotateCcw className="h-3.5 w-3.5"/>Reset</button>
    <span className="basis-full text-[11px] opacity-75" aria-live="polite">{column ? `${column.label} · ${direction === 'desc' ? 'highest / Z–A first' : 'lowest / A–Z first'}` : 'Original order'} · all {rows.length.toLocaleString()} matching rows · missing values last</span>
  </div>;
  return { rows: sorted, controls, key, direction, toggle: (field: string) => update(field, field === key && direction === 'asc' ? 'desc' : 'asc') };
}
