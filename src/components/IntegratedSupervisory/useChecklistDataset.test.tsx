import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useChecklistDataset } from './useChecklistDataset';
import { buildChecklistDataset } from './checklistSchema';
afterEach(()=>{cleanup();vi.useRealTimers();vi.unstubAllGlobals();});
it('yields through bounded fallback batches and retains every submission',async()=>{
 vi.useFakeTimers();vi.stubGlobal('Worker',class {constructor(){throw new Error('unavailable');}});
 const input=Array.from({length:125},(_,i)=>({_id:i+1,COMMUNITIES:'Community '+i}));
 const view=renderHook(()=>useChecklistDataset(input));
 expect(view.result.current.loading).toBe(true);
 await act(async()=>{await vi.advanceTimersToNextTimerAsync();});
 expect(view.result.current.dataset).toBeNull();
 await act(async()=>{await vi.runAllTimersAsync();});
 expect(view.result.current.dataset).toEqual(buildChecklistDataset(input));
 expect(view.result.current.loading).toBe(false);
});
it('reuses completed normalization on raw-tab remount and terminates stale workers',async()=>{
 class WorkerStub { static instances:WorkerStub[]=[];onmessage:any;onerror:any;terminate=vi.fn();constructor(){WorkerStub.instances.push(this);}postMessage(input:any){queueMicrotask(()=>this.onmessage?.({data:{dataset:buildChecklistDataset(input)}}));}}
 vi.stubGlobal('Worker',WorkerStub);
 const input=[{_id:123,COMMUNITIES:'Example'}];const view=renderHook(()=>useChecklistDataset(input));
 await waitFor(()=>expect(view.result.current.loading).toBe(false));const dataset=view.result.current.dataset;view.unmount();
 const again=renderHook(()=>useChecklistDataset(input));
 await waitFor(()=>expect(again.result.current.dataset).toBe(dataset));
 expect(WorkerStub.instances).toHaveLength(1);expect(WorkerStub.instances[0]!.terminate).toHaveBeenCalled();
});
it('recovers from a silent worker with bounded fallback and cancels late replies',async()=>{
 vi.useFakeTimers();
 class WorkerStub {static instance:WorkerStub;onmessage:any;onerror:any;terminate=vi.fn();postMessage=vi.fn();constructor(){WorkerStub.instance=this;}}
 vi.stubGlobal('Worker',WorkerStub);
 const input=[{_id:456,COMMUNITIES:'Silent worker'}];const view=renderHook(()=>useChecklistDataset(input));
 const late=WorkerStub.instance.onmessage;
 await act(async()=>{await vi.advanceTimersByTimeAsync(45001);await vi.runAllTimersAsync();});
 expect(view.result.current.dataset).toEqual(buildChecklistDataset(input));expect(view.result.current.loading).toBe(false);
 expect(WorkerStub.instance.terminate).toHaveBeenCalled();
 await act(async()=>late({data:{dataset:{parents:[],respondents:[]}}}));
 expect(view.result.current.dataset?.parents).toHaveLength(1);
});
it('terminates a worker whose post fails before yielding fallback',async()=>{
 vi.useFakeTimers();const terminate=vi.fn();
 vi.stubGlobal('Worker',class {terminate=terminate;postMessage(){throw new Error('clone failed');}});
 const input=[{_id:789}];const view=renderHook(()=>useChecklistDataset(input));
 await act(async()=>{await vi.runAllTimersAsync();});
 expect(terminate).toHaveBeenCalled();expect(view.result.current.dataset).toEqual(buildChecklistDataset(input));
});
it('stops loading on preparation failure and retries without refetching records',async()=>{
 vi.useFakeTimers();vi.stubGlobal('Worker',class {constructor(){throw new Error('unavailable');}});
 const input=[{_id:999}];const realSlice=input.slice.bind(input);
 const slice=vi.spyOn(input,'slice').mockImplementation(()=>{throw new Error('Preparation interrupted');});
 const view=renderHook(()=>useChecklistDataset(input));
 await act(async()=>{await vi.runAllTimersAsync();});
 expect(view.result.current.error).toBe('Preparation interrupted');expect(view.result.current.loading).toBe(false);
 slice.mockImplementation(realSlice);
 await act(async()=>view.result.current.retry());
 await act(async()=>{await vi.runAllTimersAsync();});
 expect(view.result.current.error).toBeNull();expect(view.result.current.dataset).toEqual(buildChecklistDataset(input));
});
it('retains prior data but marks refresh preparation busy until the new dataset arrives',async()=>{
 class WorkerStub {static instances:WorkerStub[]=[];onmessage:any;onerror:any;terminate=vi.fn();postMessage=vi.fn();constructor(){WorkerStub.instances.push(this);}}
 vi.stubGlobal('Worker',WorkerStub);
 const first=[{_id:111}];const second=[{_id:111},{_id:222}];
 const view=renderHook(({input})=>useChecklistDataset(input),{initialProps:{input:first}});
 await act(async()=>WorkerStub.instances[0]!.onmessage({data:{dataset:buildChecklistDataset(first)}}));
 const old=view.result.current.dataset;
 view.rerender({input:second});
 expect(view.result.current.dataset).toBe(old);expect(view.result.current.loading).toBe(true);
 await act(async()=>WorkerStub.instances[1]!.onmessage({data:{dataset:buildChecklistDataset(second)}}));
 expect(view.result.current.loading).toBe(false);expect(view.result.current.dataset?.parents).toHaveLength(2);
});
