import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ProjectWorkbookDownload from '@/components/Microplanning/ProjectWorkbookDownload';

const mocks = vi.hoisted(() => ({ user: { id: 'user-a' }, deliver: vi.fn() }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock('../projectWorkbookDelivery', async original => ({ ...await original<typeof import('../projectWorkbookDelivery')>(), deliverProjectWorkbook: mocks.deliver }));
const entry = { id: 'one', state: 'Kano', lga: 'Ungogo', estimated_total_population: 20 };
const meta = { project: 'Project A', scope: 'All permitted records' };
class TestWorker {
  static instances: TestWorker[] = [];
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  postMessage = vi.fn(); terminate = vi.fn();
  constructor() { TestWorker.instances.push(this); }
  finish() { this.onmessage?.({ data: { kind: 'workbook', buffer: new Uint8Array([80, 75]).buffer, fileName: 'microplan.xlsx' } }); }
}
const view = (entries = [entry]) => <ProjectWorkbookDownload entries={entries} meta={meta} />;
describe('complete-data export lifecycle', () => {
  beforeEach(() => {
    vi.clearAllMocks(); mocks.user = { id: 'user-a' }; mocks.deliver.mockResolvedValue('download'); TestWorker.instances = [];
    vi.stubGlobal('Worker', TestWorker);
    const OriginalURL = URL;
    vi.stubGlobal('URL', class extends OriginalURL { static override createObjectURL() { return 'blob:workbook'; } static override revokeObjectURL = vi.fn(); });
  });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
  it('prepares only on request and delivers the completed file only on the explicit save tap', async () => {
    render(view()); expect(TestWorker.instances).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Export complete data (Excel)' }));
    expect(TestWorker.instances).toHaveLength(1); expect(mocks.deliver).not.toHaveBeenCalled();
    await act(async () => TestWorker.instances[0]!.finish());
    fireEvent.click(screen.getByRole('button', { name: 'Download Excel' }));
    expect(mocks.deliver).toHaveBeenCalledTimes(1);
    expect(mocks.deliver.mock.calls[0]![0].fileName).toBe('microplan.xlsx');
  });
  it('keeps the ready file after equivalent data refresh and cancels a changed snapshot', async () => {
    const { rerender } = render(view());
    fireEvent.click(screen.getByRole('button', { name: 'Export complete data (Excel)' }));
    await act(async () => TestWorker.instances[0]!.finish());
    rerender(view([{ ...entry }]));
    expect(TestWorker.instances).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Download Excel' })).toBeEnabled();
    rerender(view([{ ...entry, estimated_total_population: 21 }]));
    await waitFor(() => expect(TestWorker.instances).toHaveLength(2));
    expect(screen.queryByRole('button', { name: 'Download Excel' })).toBeNull();
    expect(TestWorker.instances[0]!.terminate).toHaveBeenCalled();
  });
  it('ignores late completion after cancellation and terminates the worker', async () => {
    render(view()); fireEvent.click(screen.getByRole('button', { name: 'Export complete data (Excel)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await act(async () => TestWorker.instances[0]!.finish());
    expect(TestWorker.instances[0]!.terminate).toHaveBeenCalled();
    expect(mocks.deliver).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Download Excel' })).toBeNull();
  });
  it('discards the old account file when the authenticated account changes', async () => {
    const { rerender } = render(view()); fireEvent.click(screen.getByRole('button', { name: 'Export complete data (Excel)' }));
    await act(async () => TestWorker.instances[0]!.finish());
    mocks.user = { id: 'user-b' }; rerender(view());
    await waitFor(() => expect(TestWorker.instances).toHaveLength(2));
    expect(screen.queryByRole('button', { name: 'Download Excel' })).toBeNull();
  });
});