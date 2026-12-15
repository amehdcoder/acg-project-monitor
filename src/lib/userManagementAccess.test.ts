import { describe, expect, it, vi, beforeEach } from 'vitest';
const mocks = vi.hoisted(() => ({ upsert: vi.fn(), single: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: () => ({ upsert: mocks.upsert, select: () => ({ eq: () => ({ eq: () => ({ single: mocks.single }) }) }) }) } }));
import { readAccessRows, assignProjectVerified } from './userManagementAccess';
beforeEach(() => { mocks.upsert.mockResolvedValue({ error: null }); mocks.single.mockResolvedValue({ data: { user_id: 'u', project_id: 'p' }, error: null }); });
describe('complete User Management assignments', () => {
  it('reads all 1170 assignments instead of misclassifying users after row 1000', async () => {
    const rows = Array.from({ length: 1170 }, (_, id) => ({ id }));
    expect(await readAccessRows(async (from, to) => ({ data: rows.slice(from, to + 1), error: null }))).toEqual(rows);
  });
  it('continues after a short service-capped page', async () => {
    const rows = Array.from({ length: 270 }, (_, id) => ({ id }));
    expect(await readAccessRows(async from => ({ data: rows.slice(from, from + 100), error: null }))).toEqual(rows);
  });
  it('does not turn a failed later page into a complete empty assignment list', async () => {
    await expect(readAccessRows(async from => from ? ({ data: null, error: new Error('offline') }) : ({ data: [{ id: 1 }], error: null }))).rejects.toThrow('offline');
  });
  it('assigns a previously unassigned user and verifies the real project', async () => {
    await expect(assignProjectVerified('u', 'p', 'admin')).resolves.toEqual({ user_id: 'u', project_id: 'p' });
    expect(mocks.upsert).toHaveBeenCalledWith({ user_id: 'u', project_id: 'p', assigned_by: 'admin', starts_at: null, expires_at: null }, { onConflict: 'user_id,project_id' });
  });
  it('rejects the No project sentinel', async () => { await expect(assignProjectVerified('u', '__none__', 'admin')).rejects.toThrow('Select a real project'); });
  it('never reports success without saved assignment readback', async () => {
    mocks.single.mockResolvedValue({ data: null, error: null });
    await expect(assignProjectVerified('u', 'p', 'admin')).rejects.toThrow('not confirmed');
  });
});
