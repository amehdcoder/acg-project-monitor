import { fireEvent, render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { MdaLensBoundary, MdaExportGate, scopeLensCache } from './MdaLensBoundary';
import { lensCanExport, type MdaLensGrant } from '@/lib/mdaLens/config';
const lens: MdaLensGrant = { user_id: 'u', enabled: true, states: ['Kano'], lgas: ['Dala'], wards: [], project_ids: [], campaign_types: [], microplan_tabs: [], supervisory_tabs: [], can_export: false };
describe('MDA Lens boundary', () => {
  it('blocks export despite a separate page export grant', () => { expect(lensCanExport(true, lens, true)).toBe(false); });
  it('preserves ordinary export rights without a Lens', () => { expect(lensCanExport(false, null, true)).toBe(true); });
  it('blocks nested download controls without changing their labels', () => {
    const click = vi.fn();
    render(<MdaLensBoundary canExport={false} lens={lens}><MdaExportGate><button onClick={click}>Download report</button></MdaExportGate></MdaLensBoundary>);
    const button = screen.getByRole('button', { name: 'Download report' });
    expect(button).toBeDisabled(); fireEvent.click(button); expect(click).not.toHaveBeenCalled();
  });
  it('scopes medicine responses and flattened rows using the same geography', () => {
    const cache: any = { results: [{ State: 'Kano', LGA: 'Dala', id: 1 }, { State: 'Kano', LGA: 'Ungogo', id: 2 }, { LGA: 'Dala', id: 3 }], flatResults: [{ State: 'Kano', LGA: 'Dala', id: 1 }, { State: 'Jigawa', LGA: 'Dala', id: 4 }] };
    expect(scopeLensCache(cache, lens)?.results.map((r: any) => r.id)).toEqual([1]);
    expect(scopeLensCache(cache, lens)?.flatResults.map((r: any) => r.id)).toEqual([1]);
  });
  it('blocks navigation inside asChild download links', () => {
    const click = vi.fn();
    render(<MdaLensBoundary canExport={false} lens={lens}><MdaExportGate><a href="/report.csv" onClick={click}>Save linked report</a></MdaExportGate></MdaLensBoundary>);
    expect(fireEvent.click(screen.getByRole('link', { name: 'Save linked report' }))).toBe(false);
    expect(click).not.toHaveBeenCalled();
  });
  it('preserves enabled download actions without a Lens', () => {
    const click = vi.fn();
    render(<MdaLensBoundary canExport={true} lens={null}><MdaExportGate><button onClick={click}>Save permitted report</button></MdaExportGate></MdaLensBoundary>);
    fireEvent.click(screen.getByRole('button', { name: 'Save permitted report' }));
    expect(click).toHaveBeenCalledOnce();
  });
  it('retains trigger props and handlers supplied by an asChild parent', () => {
    const original = vi.fn(), trigger = vi.fn();
    render(<MdaLensBoundary canExport={true} lens={null}><MdaExportGate aria-expanded="false" onClick={trigger}><button onClick={original}>Open export menu</button></MdaExportGate></MdaLensBoundary>);
    const button = screen.getByRole('button', { name: 'Open export menu' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(button); expect(original).toHaveBeenCalledOnce(); expect(trigger).toHaveBeenCalledOnce();
  });
  it('excludes cached medicine rows from unassigned projects', () => {
    const cache: any = { results: [{ State: 'Kano', LGA: 'Dala', project_id: 'p', id: 1 }, { State: 'Kano', LGA: 'Dala', project_id: 'other', id: 2 }, { State: 'Kano', LGA: 'Dala', id: 3 }] };
    expect(scopeLensCache(cache, { ...lens, effective_project_ids: ['p'] })?.results.map((r: any) => r.id)).toEqual([1]);
  });
});
