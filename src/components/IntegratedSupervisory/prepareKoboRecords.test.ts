import { afterEach, expect, it, vi } from 'vitest';
import { prepareKoboRecords } from './prepareKoboRecords';
import { flattenAll, buildDataDictionary, validateDataDictionary } from './koboSchema';
afterEach(()=>{vi.unstubAllGlobals();vi.useRealTimers();});
it('prepares every row in a worker for large full-feed downloads',async()=>{
 class WorkerStub {onmessage:any;onerror:any;terminate=vi.fn();postMessage({results,survey}:any){const flatResults=flattenAll(results,survey);const columns=buildDataDictionary(flatResults,survey);queueMicrotask(()=>this.onmessage({data:{flatResults,columns,validation:validateDataDictionary(columns,[])}}));}}
 vi.stubGlobal('Worker',WorkerStub);
 const input=Array.from({length:510},(_,i)=>({_id:i,'group/State':'Kano'}));
 const output=await prepareKoboRecords(input,[]);
 expect(output.flatResults).toHaveLength(510);expect(output.flatResults[509]!["_id"]).toBe(509);
 expect(output.columns.map(c=>c.key)).toContain('group/State');
});
it('retains data when worker start fails and falls back to yielded batches',async()=>{
 vi.stubGlobal('Worker',class {constructor(){throw new Error('unavailable');}});
 const input=Array.from({length:501},(_,i)=>({_id:i}));
 const output=await prepareKoboRecords(input,[]);
 expect(output.flatResults).toEqual(flattenAll(input,[]));
});
it('recovers a full download when a worker never responds',async()=>{
 vi.useFakeTimers();const terminate=vi.fn();
 vi.stubGlobal('Worker',class {terminate=terminate;postMessage(){}});
 const input=Array.from({length:501},(_,i)=>({_id:i}));
 const promise=prepareKoboRecords(input,[]);
 await vi.advanceTimersByTimeAsync(45001);await vi.runAllTimersAsync();
 const output=await promise;
 expect(terminate).toHaveBeenCalled();expect(output.flatResults).toEqual(flattenAll(input,[]));
});
