import { afterEach, describe, expect, it, vi } from 'vitest';
import { deliverProjectWorkbook, projectWorkbookSnapshot, PROJECT_WORKBOOK_MIME } from '../projectWorkbookDelivery';

const meta = { project: 'Project A', scope: 'All permitted records' };
const entry = { id: 'one', state: 'Kano', lga: 'Ungogo', estimated_total_population: 20 };
const prepared = () => ({ blob: new Blob(['Excel bytes'], { type: PROJECT_WORKBOOK_MIME }), fileName: 'microplan.xlsx' });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('complete-data file delivery', () => {
  it('retains the prepared version when refresh replaces arrays with the same data', () => {
    expect(projectWorkbookSnapshot('user-a', [entry], meta)).toBe(projectWorkbookSnapshot('user-a', [{ ...entry }], { ...meta }));
  });
  it('invalidates prepared files when any captured evidence changes', () => {
    expect(projectWorkbookSnapshot('user-a', [entry], meta)).not.toBe(projectWorkbookSnapshot('user-a', [{ ...entry, estimated_total_population: 21 }], meta));
  });
  it('never shares prepared files across accounts or project/filter scopes', () => {
    const key = projectWorkbookSnapshot('user-a', [entry], meta);
    expect(key).not.toBe(projectWorkbookSnapshot('user-b', [entry], meta));
    expect(key).not.toBe(projectWorkbookSnapshot('user-a', [entry], { ...meta, scope: 'Ward only' }));
  });
  it('clicks an attached download link synchronously and delays URL revocation', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const create = vi.fn(() => 'blob:workbook'); const revoke = vi.fn();
    vi.stubGlobal('URL', { createObjectURL: create, revokeObjectURL: revoke });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { expect(this.isConnected).toBe(true); expect(this.download).toBe('microplan.xlsx'); });
    const result = deliverProjectWorkbook(prepared());
    expect(click).toHaveBeenCalledTimes(1);
    expect(revoke).not.toHaveBeenCalled();
    expect(await result).toBe('download');
    await vi.advanceTimersByTimeAsync(30_000);
    expect(revoke).toHaveBeenCalledWith('blob:workbook');
  });
  it('opens the phone file-share sheet from the click without waiting for generation', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    vi.stubGlobal('navigator', { canShare: () => true, share });
    const result = deliverProjectWorkbook(prepared());
    expect(share).toHaveBeenCalledTimes(1);
    expect((share.mock.calls[0]![0].files[0] as File).name).toBe('microplan.xlsx');
    expect(await result).toBe('shared');
  });
  it('treats phone share cancellation as cancellation, not a download failure', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    vi.stubGlobal('navigator', { canShare: () => true, share: vi.fn().mockRejectedValue(new DOMException('Cancelled', 'AbortError')) });
    expect(await deliverProjectWorkbook(prepared())).toBe('cancelled');
  });
  it('rejects an empty generated file instead of reporting success', async () => {
    await expect(deliverProjectWorkbook({ blob: new Blob([]), fileName: 'empty.xlsx' })).rejects.toThrow('empty');
  });
});