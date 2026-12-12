import { useMemo, useState } from 'react';
import { Home, ArrowUpRight, ShieldAlert, Download } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { buildHouseholdOfferGaps, householdOfferGapCsv, gapBand, type HouseholdRow, type OfferGapGroup } from '@/lib/isc/householdOfferGaps';
import { FLAT_COLUMNS, displayCell } from './checklistSchema';
import { TablePagination, usePagedRows } from './tablePagination';
import HouseholdOfferTimeline from './HouseholdOfferTimeline';
const tone = (p: number) => p >= 50 ? 'hsl(var(--destructive))' : p >= 25 ? 'hsl(var(--chart-highlight))' : 'hsl(var(--health-teal))';
function Evidence({ group }: { group: OfferGapGroup }) {
  const pager = usePagedRows(group.rows, 10);
  return <><div className="max-h-[60dvh] overflow-auto rounded-lg border"><table className="w-full text-xs"><caption className="sr-only">Full household questionnaire details</caption><thead className="sticky top-0 z-10 bg-primary text-primary-foreground"><tr><th className="p-3 text-left">Household interview</th><th className="p-3 text-left">Full questionnaire · question and answer</th></tr></thead><tbody>{pager.pageRows.map((r,i)=><tr key={i} className="border-t align-top even:bg-muted/30"><th className="min-w-[150px] p-3 text-left font-medium">{String(r.Name_of_Respondent || r.respondent_label || `Interview ${(pager.page-1)*10+i+1}`)}<Badge variant="outline" className="mt-2 block">Not offered medicines</Badge></th><td className="min-w-[260px] p-3"><table className="w-full"><tbody>{FLAT_COLUMNS.map(c=><tr key={c.key} className="border-b last:border-0"><th className="w-1/2 p-2 text-left font-medium text-muted-foreground">{c.label}</th><td className="break-words p-2">{displayCell(c,r)}</td></tr>)}</tbody></table></td></tr>)}</tbody></table></div><TablePagination page={pager.page} pageSize={10} total={group.rows.length} onPage={pager.setPage}/></>;
}
export default function HouseholdOfferGaps({ respondents }: { respondents: HouseholdRow[] }) {
  const groups=useMemo(()=>buildHouseholdOfferGaps(respondents),[respondents]);
  const [search,setSearch]=useState(''); const [selected,setSelected]=useState<string|null>(null);
  const filtered=useMemo(()=>groups.filter(g=>g.scope.join(' ').toLowerCase().includes(search.toLowerCase())),[groups,search]);
  const pager=usePagedRows(filtered,20); const active=groups.find(g=>g.key===selected);
  const total=groups.reduce((s,g)=>s+g.rows.length,0);
  const report=useMemo(()=>new Blob([householdOfferGapCsv(filtered)],{type:'text/csv;charset=utf-8'}),[filtered]);
  const downloadReport=()=>{
    const url=URL.createObjectURL(report); const link=document.createElement('a');
    link.href=url; link.download=`community-household-medicine-gaps-${new Date().toISOString().slice(0,10)}.csv`;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  };
  return <Card className="min-w-0 overflow-hidden" style={{contain:'inline-size layout paint'}}>
    <header className="bg-gradient-to-r from-primary to-primary/90 p-5 text-primary-foreground"><div className="flex flex-wrap items-center gap-2"><Home className="h-5 w-5"/><h3 className="font-display text-lg font-bold">Households not offered medicines</h3></div><p className="mt-2 text-sm">Community-level gaps · select a community to review its household questionnaires.</p></header>
    <div className="space-y-4 p-4"><div className="grid grid-cols-2 gap-3"><div className="rounded-xl border bg-primary/5 p-3"><p className="text-xs text-muted-foreground">Communities with recorded gaps</p><p className="text-2xl font-bold text-primary">{groups.length.toLocaleString()}</p></div><div className="rounded-xl border bg-destructive/5 p-3"><p className="text-xs text-muted-foreground">Not-offered household interviews</p><p className="text-2xl font-bold text-destructive">{total.toLocaleString()}</p></div></div>
    <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-muted-foreground">Report includes all {filtered.length.toLocaleString()} matching communities across every page, grouped by LGA → Ward → FLHF. Dashboard filters and this search apply.</p><Button variant="outline" onClick={downloadReport} disabled={!filtered.length}><Download className="mr-2 h-4 w-4"/>Download community report (CSV)</Button></div>
    <Input aria-label="Search household medicine gaps" placeholder="Search State, LGA, ward, FLHF or community…" value={search} onChange={e=>setSearch(e.target.value)}/>
    <p className="text-xs leading-relaxed text-muted-foreground"><ShieldAlert className="mr-1 inline h-4 w-4"/>Colour guide: higher gap ≥50%, moderate 25–&lt;50%, lower &lt;25% of answered offer questions. Display bands only—not official campaign targets. Missing/unrecognised answers are excluded from percentages; partial offers are not counted as no offer.</p>
    <div className="overflow-x-auto rounded-lg border"><table className="w-full min-w-[850px] text-xs"><caption className="sr-only">Community household medicine gaps by LGA, Ward, FLHF and community</caption><thead className="bg-primary text-primary-foreground"><tr>{['LGA / State','Ward','FLHF','Community','Not offered','Answered / interviewed','Unknown','Gap / priority','Household evidence'].map(h=><th key={h} className="p-3 text-left">{h}</th>)}</tr></thead><tbody>{pager.pageRows.map(g=><tr key={g.key} className="border-t" style={{background:g.percent>=50?"hsl(var(--destructive) / 0.05)":g.percent>=25?"hsl(var(--chart-highlight) / 0.08)":"hsl(var(--health-teal) / 0.05)"}}><td className="p-3 font-medium">{g.scope[1]}<p className="text-muted-foreground">{g.scope[0]}</p></td><td className="p-3">{g.scope[2]}</td><td className="p-3">{g.scope[3]}</td><td className="p-3"><Button variant="link" className="h-auto p-0 text-left" onClick={()=>setSelected(g.key)}>{g.scope[4]}</Button></td><td className="p-3 text-lg font-bold tabular-nums" style={{color:tone(g.percent)}}>{g.rows.length}</td><td className="p-3 tabular-nums">{g.answered} / {g.total}</td><td className="p-3">{g.unknown}</td><td className="p-3"><span className="font-bold" style={{color:tone(g.percent)}}>{g.percent.toFixed(1)}%</span><div className="my-1 h-1.5 w-24 overflow-hidden rounded-full bg-muted"><div className="h-full" style={{width:`${g.percent}%`,background:tone(g.percent)}}/></div><span>{gapBand(g.percent)}</span></td><td className="p-3"><Button variant="outline" size="sm" onClick={()=>setSelected(g.key)} aria-label={`View household questionnaires for ${g.scope[4]} in ${g.scope[2]}, ${g.scope[3]}, ${g.scope[1]}, ${g.scope[0]}`}>View households <ArrowUpRight className="ml-1 h-4 w-4"/></Button></td></tr>)}</tbody></table>{!filtered.length&&<p className="p-8 text-center text-sm text-muted-foreground">No communities with explicitly not-offered household interviews in this selection.</p>}</div>
    <TablePagination page={pager.page} pageSize={20} total={filtered.length} onPage={pager.setPage}/><p className="text-xs text-muted-foreground">Recorded household interviews, not a census or a deduplicated household count. Repeat visits remain separate evidence. Existing dashboard filters apply; no records are changed.</p></div>
    <div className="px-4 pb-4"><HouseholdOfferTimeline respondents={respondents}/></div>
    <Dialog open={!!active} onOpenChange={open=>!open&&setSelected(null)}><DialogContent className="max-h-[92dvh] max-w-[96vw] overflow-y-auto sm:max-w-5xl"><DialogHeader><DialogTitle>Household questionnaires · {active?.scope[4]}</DialogTitle><DialogDescription>{active?.scope.join(' → ')} · {active?.rows.length} not-offered household interviews. All recorded questionnaire fields are shown; “—” means not recorded.</DialogDescription></DialogHeader>{active&&<Evidence key={active.key} group={active}/>}</DialogContent></Dialog>
  </Card>;
}
