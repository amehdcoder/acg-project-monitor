import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
const state = vi.hoisted(() => ({ dataset: null as any, loading: false, error: 'Preparation interrupted', retry: vi.fn() }));
vi.mock('./useChecklistDataset', () => ({ useChecklistDataset: () => state }));
import ChecklistDashboard from './ChecklistDashboard';
afterEach(() => { cleanup(); state.dataset = null; vi.clearAllMocks(); });
it('replaces failed preparation with a retry action, not a permanent spinner', () => {
  render(<ChecklistDashboard cache={null}/>);
  expect(screen.getByRole('alert')).toHaveTextContent('Preparation interrupted');
  expect(screen.queryByLabelText('Preparing checklist dashboard')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Retry checklist preparation' }));
  expect(state.retry).toHaveBeenCalledOnce();
});
it('makes a failed refresh visible rather than silently treating prior data as fresh', () => {
  state.dataset = { parents: [], respondents: [] };
  render(<ChecklistDashboard cache={null}/>);
  expect(screen.getByRole('alert')).toHaveTextContent('Checklist data couldn’t be prepared');
  fireEvent.click(screen.getByRole('button', { name: 'Retry checklist preparation' }));
  expect(state.retry).toHaveBeenCalledOnce();
});