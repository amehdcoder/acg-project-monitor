import {useEffect,useState,useRef} from 'react';
import {useDeviceSession} from '@/hooks/useDeviceSession';
import MicroplanEntryForm, {type MicroplanFormData} from '@/components/Microplanning/MicroplanEntryForm';
import {Button} from '@/components/ui/button';
import {LogOut,MapPinned,RefreshCw} from 'lucide-react';
import {saveSavedEntry,listSavedEntries,deleteSavedEntries,markSyncState,type SavedFormEntry} from '@/lib/savedForms';
import {deviceUserId,checkDeviceMicroplanRepeats} from '@/lib/deviceSession';
import {readRepeatMatches,repeatUnit,type RepeatUnit} from '@/lib/microplanning/repeatEntry';
import {settleRepeats,useRepeatPrompt} from '@/components/Microplanning/MicroplanRepeatPrompt';
import {syncDeviceRecords} from '@/lib/deviceSync';
import {getAllStates} from '@/lib/nigeriaAdminData';
import {prefetchGrid3State} from '@/lib/grid3NigeriaData';
import {toast} from 'sonner';
import type {SettlementEntry} from '@/lib/microplanning/settlementEntry';

export default function DeviceMicroplanShell(){
 const {session,leave}=useDeviceSession();
 const [entries,setEntries]=useState<SavedFormEntry[]>([]);
 const [busy,setBusy]=useState(false);
 const [formKey,setFormKey]=useState(0);
 const [preparing,setPreparing]=useState(true);
 const shellRef=useRef<HTMLDivElement>(null);
 const repeatPrompt=useRepeatPrompt();
 const project:any=session?.bundle?.project;
 const microplanScope=session?.bundle?.microplanning?.scope ?? {states:project?.scope_states||[],lgas:project?.scope_lgas||[],wards:project?.scope_wards||[]};
 useEffect(()=>{
  const viewport=window.visualViewport;
  const resize=()=>shellRef.current?.style.setProperty('--microplan-viewport-height',`${viewport?.height ?? window.innerHeight}px`);
  resize();viewport?.addEventListener('resize',resize);window.addEventListener('resize',resize);
  return()=>{viewport?.removeEventListener('resize',resize);window.removeEventListener('resize',resize);};
 },[]);
 const load=async()=>{if(session) setEntries((await listSavedEntries(deviceUserId(session.deviceId))).filter(e=>e.projectId===session.projectId && e.settings["kind"]==='microplan'));};
 useEffect(()=>{
  if(!session)return;
  void load(); const timer=window.setInterval(()=>void load(),3000);
  let cancelled=false;
  const scope=microplanScope;
  const states=scope?.states.length ? scope.states : scope?.lgas.length ? [...new Set(scope.lgas.map((v: string)=>v.split('|')[0]!))] : scope?.wards.length ? [...new Set(scope.wards.map((v: string)=>v.split('|')[0]!))] : getAllStates();
  void (async()=>{for(const state of states){if(cancelled || !navigator.onLine)break;await prefetchGrid3State(state);} if(!cancelled)setPreparing(false);})();
  return()=>{cancelled=true;window.clearInterval(timer);};
 },[session?.projectId]);
 if(!session)return null;
 // Each entry is kept on this device under its own id and sent when there is a connection.
 // With a connection the server says at once whether a place is already on the dashboard; without one it says so when the entry is sent.
 const findRepeats=async(units:RepeatUnit[])=>{
  if(!navigator.onLine)return [];
  try{return readRepeatMatches(await checkDeviceMicroplanRepeats(session.token,units));}catch{return [];}
 };
 const keep=async(rows:(MicroplanFormData & {id?:string})[],saved:string)=>{
  // Declined unless it is a correction (saved over the earlier entry) or a different place with a similar name.
  const settled=await settleRepeats(rows.map(row=>repeatUnit(row as unknown as Record<string,unknown>,row.id)),findRepeats,repeatPrompt.ask);
  if(!settled)throw new Error('cancelled');
  if(settled.answer)rows=rows.map(row=>({...row,ame_repeat:settled.answer}));
  setBusy(true);
  try{
   const now=new Date().toISOString();
   const ids:string[]=[];
   for(const data of rows){
    const id=data.id ?? crypto.randomUUID();ids.push(id);
    await saveSavedEntry({id,userId:deviceUserId(session.deviceId),formId:`microplan:${session.projectId}`,formName:'Microplan Entry',formDescription:'',projectId:session.projectId,questions:[],groups:[],geofence:null,settings:{kind:'microplan'},responses:data,submissionData:data,gps:null,status:'finalized',createdAt:now,updatedAt:now,finalizedAt:now,submissionId:id,offline:!navigator.onLine,syncState:'queued',displayName:[data.community_name,data.settlement_name].filter(Boolean).join(' / ')});
   }
   localStorage.removeItem(`microplan:draft:device:${session.deviceId}:${session.projectId}:new`);
   // The settlement cards are kept beside the draft; left behind, the next blank form would reopen with them and save them twice.
   localStorage.removeItem(`microplan:draft:device:${session.deviceId}:${session.projectId}:new:settlements`);
   toast.success(saved);setFormKey(v=>v+1);
   // Saving here is the collector's own send: this workspace has no separate list to pick entries from.
   void syncDeviceRecords(ids).then(load);await load();
  }catch(error){toast.error('Could not save on this device. Free some storage and try again.');throw error;}finally{setBusy(false);}
 };
 const save=(data:MicroplanFormData)=>keep([data],'Microplan saved on this device');
 // A community recorded by its settlements: its own entry, then one per settlement, each with the mark the dashboard reads.
 const saveSettlements=(rows:SettlementEntry[])=>keep(rows as unknown as (MicroplanFormData & {id:string})[],`Community and ${rows.length-1} settlement${rows.length===2?'':'s'} saved on this device`);
 // Entries filled without a connection that the server then declined because their place is already on the dashboard.
 const declined=entries.filter(e=>e.status==='finalized' && /^(already_on_dashboard|recorded_by_settlements)/.test(e.lastSyncError ?? ''));
 const correctable=declined.filter(e=>(e.lastSyncError ?? '').startsWith('already_on_dashboard'));
 const sendAsCorrections=async()=>{
  for(const entry of correctable){
   const data={...(entry.submissionData ?? entry.responses),ame_repeat:'correction'};
   await saveSavedEntry({...entry,responses:data,submissionData:data,updatedAt:new Date().toISOString()});
   await markSyncState(entry.id,'queued',{lastSyncError:null,nextAttemptAt:null});
  }
  await syncDeviceRecords(correctable.map(e=>e.id));await load();
 };
 const discardDeclined=async()=>{await deleteSavedEntries(declined.map(e=>e.id),deviceUserId(session.deviceId));await load();};
 return <div ref={shellRef} className="microplan-device-shell flex flex-col bg-background">
  <header className="shrink-0 border-b bg-card px-4 py-3 flex flex-wrap items-center justify-between gap-2">
   <div className="flex items-center gap-2"><MapPinned className="h-6 w-6 text-primary"/><div><h1 className="font-bold text-base">{session.projectName}</h1><p className="text-xs text-muted-foreground">{session.label} · {preparing?'Preparing location lists…':'Location lists prepared'}</p></div></div>
   <Button variant="ghost" size="sm" onClick={leave}><LogOut className="mr-1 h-4 w-4"/>Leave project</Button>
  </header>
  <main className="min-h-0 min-w-0 flex-1 flex flex-col w-full max-w-6xl mx-auto px-3 pt-3">
   <MicroplanEntryForm key={formKey} projectId={session.projectId} scopeOverride={microplanScope} accountFree onSubmit={save} onSubmitSettlements={saveSettlements} onCancel={()=>setFormKey(v=>v+1)} isSubmitting={busy}/>
  </main>
  {declined.length>0 && <div role="alert" className="shrink-0 border-t border-amber-300 bg-amber-50 px-4 py-2 text-xs text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-100">
   <p className="font-semibold">{declined.length} saved entr{declined.length===1?'y was':'ies were'} not accepted: already on the dashboard for the same facility, year, campaign and type of MDA.</p>
   <p className="mt-0.5 break-words">{[...new Set(declined.map(e=>e.displayName).filter(Boolean))].slice(0,6).join('; ')}</p>
   <div className="mt-1.5 flex flex-wrap gap-2">
    {correctable.length>0 && <Button size="sm" className="h-8" onClick={()=>void sendAsCorrections()}>Send as corrections</Button>}
    <Button size="sm" variant="outline" className="h-8" onClick={()=>{if(window.confirm('Remove these entries from this device? They are not on the dashboard.'))void discardDeclined();}}>Remove them</Button>
   </div>
  </div>}
  {repeatPrompt.dialog}
  <footer className="shrink-0 border-t bg-card px-4 py-2 flex items-center justify-between gap-3 text-xs">
   <span className="min-w-0">{entries.filter(e=>e.status==='sent').length} synced · {entries.filter(e=>e.status==='finalized').length} pending</span>
   <Button variant="ghost" size="sm" className="shrink-0" onClick={()=>void syncDeviceRecords(entries.filter(e=>e.status==='finalized').map(e=>e.id)).then(load)}><RefreshCw className="mr-1 h-3 w-3"/>Sync</Button>
  </footer>
 </div>;
}