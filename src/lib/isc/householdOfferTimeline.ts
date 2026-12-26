import { csvCell } from '@/lib/security/csvSafe';
import { offerStatus, type HouseholdRow } from './householdOfferGaps';
export type GapPeriod = 'day' | 'month';
export type GapLevel = 'LGA' | 'Ward' | 'FLHF';
export interface TimeGap {key: string; period: string; scope: string[]; total: number; answered: number; notOffered: number; unknown: number; percent: number|null; previousPercent: number|null; change: number|null}
export function interviewDate(row: HouseholdRow): string|null {
  // Submission date is inherited by all household interviews; never invent interview dates.
  const raw=String(row["_submission_time"] ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}(?:$|T)/.test(raw)) return null;
  const date=raw.slice(0,10), d=new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0,10)===date ? date : null;
}
function previous(period: string, unit: GapPeriod) {
  const d=new Date(`${unit==='month'?period+'-01':period}T00:00:00Z`);
  if(unit==='month') d.setUTCMonth(d.getUTCMonth()-1); else d.setUTCDate(d.getUTCDate()-1);
  return d.toISOString().slice(0,unit==='month'?7:10);
}
export function buildOfferTimeline(rows: HouseholdRow[], unit: GapPeriod, level: GapLevel) {
  const map=new Map<string,TimeGap>(); let undated=0;
  const keys=['State','LGA',...(level!=='LGA'?['Ward']:[]),...(level==='FLHF'?['FLHF']:[])];
  for(const r of rows) {
    const date=interviewDate(r); if(!date){undated++;continue;}
    const period=date.slice(0,unit==='month'?7:10);
    const scope=keys.map(k=>String(r[k]??'').trim()||'Not recorded');
    const key=JSON.stringify([period,...scope.map(s=>s.toLowerCase())]);
    let g=map.get(key); if(!g){g={key,period,scope,total:0,answered:0,notOffered:0,unknown:0,percent:null,previousPercent:null,change:null};map.set(key,g);}
    g.total++; const s=offerStatus(r["Were_you_OFFERED_the_medicine_s"]);
    if(s==='unknown')g.unknown++; else g.answered++;
    if(s==='not-offered')g.notOffered++;
  }
  for(const g of map.values())g.percent=g.answered?100*g.notOffered/g.answered:null;
  for(const g of map.values()){
    const prev=map.get(JSON.stringify([previous(g.period,unit),...g.scope.map(s=>s.toLowerCase())]));
    g.previousPercent=prev?.percent??null;
    g.change=g.percent!==null&&g.previousPercent!==null?g.percent-g.previousPercent:null;
  }
  return {undated,rows:[...map.values()].sort((a,b)=>a.scope.join('\0').localeCompare(b.scope.join('\0'))||a.period.localeCompare(b.period))};
}
export function timelineCsv(rows: TimeGap[], unit: GapPeriod, level: GapLevel, undated: number) {
  const head=['Period (submission date)', 'State','LGA',...(level!=='LGA'?['Ward']:[]),...(level==='FLHF'?['FLHF']:[]),'Not-offered interviews','Answered offer questions','Total interviews','Unknown offer answers','Gap %','Previous calendar period gap %','Change (percentage points)','Period unit','Undated interviews excluded (whole selection)','Basis'];
  const values=rows.map(g=>[g.period,...g.scope,g.notOffered,g.answered,g.total,g.unknown,g.percent?.toFixed(1)??'',g.previousPercent?.toFixed(1)??'',g.change?.toFixed(1)??'',unit,undated,'Recorded interviews; not a census. Missing prior-period evidence is not zero.']);
  return '\ufeff'+[head,...values].map(r=>r.map(csvCell).join(',')).join('\r\n');
}

/** Separate series retain real calendar spacing and gaps, never invent daily zeros. */
export function dailyLgaSeries(rows: TimeGap[]) {
  const groups = new Map<string, { key: string; scope: string[]; rows: TimeGap[]; total: number }>();
  for (const row of rows) {
    const key = JSON.stringify(row.scope.map(s => s.toLowerCase()));
    let group = groups.get(key);
    if (!group) { group = { key, scope: row.scope, rows: [], total: 0 }; groups.set(key, group); }
    group.rows.push(row); group.total += row.notOffered;
  }
  return [...groups.values()].map(group => {
    const ordered = [...group.rows].sort((a, b) => a.period.localeCompare(b.period));
    const points: { timestamp: number; count: number | null; evidence?: TimeGap | undefined }[] = [];
    for (const row of ordered) {
      const timestamp = Date.parse(`${row.period}T00:00:00Z`);
      const last = points[points.length - 1];
      if (last && timestamp - last.timestamp > 86400000) {
        points.push({ timestamp: last.timestamp + 86400000, count: null });
      }
      points.push({ timestamp, count: row.answered ? row.notOffered : null, evidence: row });
    }
    return { ...group, rows: ordered, points };
  }).sort((a, b) => b.total - a.total || a.key.localeCompare(b.key));
}
