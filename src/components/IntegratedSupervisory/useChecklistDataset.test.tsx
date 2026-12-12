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
 expect(WorkerStub.instances).toHaveLength(1);expect(WorkerStub.instances[0].terminate).toHaveBeenCalled();
});
