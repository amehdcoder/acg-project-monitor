import { MdaExportGate } from "./MdaLensBoundary";
import { useMemo, useState } from 'react';
import { CalendarDays, Download, TrendingUp } from 'lucide-react';
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { buildOfferTimeline, dailyLgaSeries, timelineCsv } from '@/lib/isc/householdOfferTimeline';
import type { HouseholdRow } from '@/lib/isc/householdOfferGaps';
import { TablePagination, usePagedRows } from './tablePagination';
import { CHECKLIST_COLORS, CHECKLIST_TOOLTIP_STYLE } from './charts/ChecklistCharts';
import { Chart3DDot } from './charts/chart3d';
const dayLabel = (timestamp: number) => new Date(timestamp).toISOString().slice(0, 10).split('-').reverse().slice(0, 2).join('/');

export default function HouseholdOfferTimeline({ respondents }: { respondents: HouseholdRow[] }) {
  const [search, setSearch] = useState('');
  const timeline = useMemo(() => buildOfferTimeline(respondents, 'day', 'LGA'), [respondents]);
  const series = useMemo(() => dailyLgaSeries(timeline.rows), [timeline]);
  const filtered = useMemo(() => series.filter(g => g.scope.join(' ').toLowerCase().includes(search.toLowerCase())), [series, search]);
  const pager = usePagedRows(filtered, 6);
  const reportRows = useMemo(() => filtered.flatMap(g => g.rows), [filtered]);
  const domain = useMemo(() => {
    let min = Infinity, max = -Infinity, count = 1;
    for (const row of timeline.rows) {
      const time = Date.parse(`${row.period}T00:00:00Z`);
      min = Math.min(min, time); max = Math.max(max, time); count = Math.max(count, row.notOffered);
    }
    if (!Number.isFinite(min)) min = max = Date.UTC(2026, 0, 1);
    return { dates: [min === max ? min - 43200000 : min, min === max ? max + 43200000 : max] as [number, number], count: Math.ceil(count * 1.15) };
  }, [timeline]);
  const download = () => {
    const url = URL.createObjectURL(new Blob([timelineCsv(reportRows, 'day', 'LGA', timeline.undated)], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = 'medicine-offer-trends-lga-day.csv';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000);
  };
  return <section aria-labelledby="offer-timeline-title" className="min-w-0 space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h3 id="offer-timeline-title" className="flex items-center gap-2 font-display text-lg font-semibold"><CalendarDays className="h-5 w-5 text-primary"/>Daily medicine-offer gaps by LGA</h3><p className="mt-1 text-xs text-muted-foreground">One LGA. One clear trendline. Shared dates and count scales for fair comparison.</p></div>
      <MdaExportGate><Button variant="outline" onClick={download} disabled={!reportRows.length}><Download className="mr-2 h-4 w-4"/>Download daily LGA report (CSV)</Button></MdaExportGate>
    </div>
    <Input aria-label="Search LGA trends" placeholder="Find an LGA or State…" value={search} onChange={e => setSearch(e.target.value)}/>
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-muted/30 px-4 py-3 text-xs text-muted-foreground"><span><strong className="text-foreground">{filtered.length.toLocaleString()} LGAs</strong> · largest total not-offered counts first</span><span>Daily dates · DD/MM · {timeline.rows.length ? `${timeline.rows.reduce((a,r)=>r.period<a?r.period:a,timeline.rows[0]!.period)} → ${timeline.rows.reduce((a,r)=>r.period>a?r.period:a,timeline.rows[0]!.period)}` : 'No dated evidence'}</span></div>
    <div className="grid min-w-0 gap-4 xl:grid-cols-2">
      {pager.pageRows.map(g => {
        const seriesIndex = series.indexOf(g);
        const color = CHECKLIST_COLORS[seriesIndex % CHECKLIST_COLORS.length];
        const gradientId = `offer-gap-depth-${seriesIndex}`;
        return <article key={g.key} aria-label={`Daily medicine gaps for ${g.scope[1]}, ${g.scope[0]}`} className="min-w-0 overflow-hidden rounded-2xl border bg-card shadow-xs" style={{ borderTop: `4px solid ${color}` }}>
          <div className="flex items-start justify-between gap-3 p-4"><div className="min-w-0"><h4 className="break-words font-display text-base font-bold">{g.scope[1]}</h4><p className="mt-1 text-xs text-muted-foreground">{g.scope[0]} State · {g.rows.length} recorded days</p></div><div className="shrink-0 text-right"><p className="text-2xl font-bold tabular-nums" style={{ color }}>{g.total.toLocaleString()}</p><p className="text-[10px] text-muted-foreground">not-offered interviews</p></div></div>
          <div className="checklist-chart-3d px-2" role="img" aria-label={`${g.scope[1]} daily trend: ${g.rows.map(r=>`${r.period}: ${r.answered?r.notOffered:'no answered evidence'}`).join('; ')}`}>
            <ResponsiveContainer width="100%" height={255}>
              <ComposedChart data={g.points} margin={{ top: 18, right: 26, bottom: 34, left: 2 }}>
                <defs><linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity={0.32}/><stop offset="72%" stopColor={color} stopOpacity={0.07}/><stop offset="100%" stopColor={color} stopOpacity={0.01}/></linearGradient></defs>
                <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 5"/>
                <XAxis dataKey="timestamp" type="number" scale="time" domain={domain.dates} ticks={(g.rows.length<=5?g.rows.map(r=>Date.parse(`${r.period}T00:00:00Z`)):undefined)!} tickFormatter={dayLabel} minTickGap={32} tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} tickLine={false} axisLine={{stroke:'hsl(var(--border))'}} height={46} label={{value:'Submission date (day)',position:'insideBottom',offset:-12,fontSize:10,fontWeight:600,fill:'hsl(var(--muted-foreground))'}}/>
                <YAxis domain={[0, domain.count]} allowDecimals={false} width={46} tick={{fontSize:10,fill:'hsl(var(--muted-foreground))'}} tickLine={false} axisLine={false}/>
                <Tooltip contentStyle={CHECKLIST_TOOLTIP_STYLE} labelFormatter={v=>new Date(Number(v)).toISOString().slice(0,10)} formatter={(v:any)=>[Number(v).toLocaleString(),'Not-offered interviews']}/>
                <Area type="linear" dataKey="count" stroke="none" fill={`url(#${gradientId})`} connectNulls={false} isAnimationActive={false}/>
                <Line type="linear" dataKey="count" stroke={color} strokeWidth={3.5} dot={<Chart3DDot r={3}/>} activeDot={{r:5,fill:color,stroke:'hsl(var(--card))',strokeWidth:2}} connectNulls={false} isAnimationActive={false} style={{filter:'drop-shadow(0 5px 3px hsl(var(--foreground) / .18))'}}/>
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="flex items-center gap-2 border-t bg-muted/20 px-4 py-3 text-[11px] text-muted-foreground"><TrendingUp className="h-3.5 w-3.5 shrink-0" style={{color}}/>Daily counts, not cumulative · gaps in the line mean missing answered evidence.</div>
        </article>;
      })}
    </div>
    {!filtered.length && <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">No dated household evidence matches this LGA selection.</p>}
    <TablePagination page={pager.page} pageSize={6} total={filtered.length} onPage={pager.setPage}/>
    <p className="text-xs leading-relaxed text-muted-foreground">Recorded submission dates—not assumed treatment dates. {timeline.undated.toLocaleString()} interviews with missing/invalid dates excluded. Zero counts are shown only when offer questions were answered. Repeat interviews remain separate; sample sizes can change. Dashboard filters apply. Downloads include every matching LGA across all pages, without household names.</p>
  </section>;
}
