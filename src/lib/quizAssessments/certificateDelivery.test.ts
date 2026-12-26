import { describe, expect, it, vi } from 'vitest';
import { certificateCallerAllowed, certificateDeliveryAllowed, certificateEventKey } from '../../../supabase/functions/_shared/certificateEmailRules';
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: vi.fn() } } }));
import { supabase } from '@/integrations/supabase/client';
import { requestCertificateDelivery, certificateDeliverySummary } from './certificateDelivery';

describe('Certificate email eligibility and privacy', () => {
  it('sends at the exact quiz threshold, never below it', () => {
    expect(certificateDeliveryAllowed(80, 80, true, true, 'person@example.org')).toBe(true);
    expect(certificateDeliveryAllowed(79.99, 80, true, true, 'person@example.org')).toBe(false);
    expect(certificateDeliveryAllowed(80, 85, true, true, 'person@example.org')).toBe(false);
  });
  it('rejects an older passing result when a later result replaced it', () => {
    expect(certificateDeliveryAllowed(100, 70, true, false, 'person@example.org')).toBe(false);
  });
  it('requires completion and a valid saved recipient', () => {
    expect(certificateDeliveryAllowed(90, 70, false, true, 'person@example.org')).toBe(false);
    expect(certificateDeliveryAllowed(90, 70, true, true, null)).toBe(false);
    expect(certificateDeliveryAllowed(90, 70, true, true, 'bad-address')).toBe(false);
  });
  it('allows non-member recipients only through administrator or verified-event delivery', () => {
    expect(certificateCallerAllowed(true, 'KoboToolbox', null, 'admin')).toBe(true);
    expect(certificateCallerAllowed(false, 'KoboToolbox', null, 'member')).toBe(false);
    expect(certificateCallerAllowed(false, 'Imported', null, 'member')).toBe(false);
  });
  it('never lets members request another participant certificate', () => {
    expect(certificateCallerAllowed(false, 'In-app', 'own-user', 'own-user')).toBe(true);
    expect(certificateCallerAllowed(false, 'In-app', 'other-user', 'own-user')).toBe(false);
  });
  it('deduplicates retries by quiz, result and completion event, not participant name', () => {
    const original = certificateEventKey('quiz-1', 'result-1', '2026-12-08');
    expect(certificateEventKey('quiz-1', 'result-1', '2026-12-08')).toBe(original);
    expect(certificateEventKey('quiz-2', 'result-1', '2026-12-08')).not.toBe(original);
    expect(certificateEventKey('quiz-1', 'result-2', '2026-12-08')).not.toBe(original);
  });
});

describe('Certificate delivery requests', () => {
  it('uses bounded unique result batches and never browser-supplied addresses', async () => {
    const invoke = vi.mocked(supabase.functions.invoke);
    invoke.mockReset(); invoke.mockResolvedValue({ data: { outcomes: [] }, error: null } as any);
    const ids = Array.from({ length: 21 }, (_, i) => `result-${i}`);
    await requestCertificateDelivery('quiz', [...ids!, ids[0]!]);
    expect(invoke).toHaveBeenCalledTimes(2);
    expect(invoke.mock.calls[0]![1]?.body).toEqual({ quiz_id: 'quiz', result_ids: ids.slice(0, 20) });
    expect(invoke.mock.calls[1]![1]?.body).toEqual({ quiz_id: 'quiz', result_ids: ids.slice(20) });
  });
  it('stops further batches when sender verification or rate limits block delivery', async () => {
    const invoke = vi.mocked(supabase.functions.invoke);
    for (const status of ['domain_not_verified', 'rate_limited', 'emails_disabled']) {
      invoke.mockReset(); invoke.mockResolvedValue({ data: { outcomes: [{ result_id: 'r', status }] }, error: null } as any);
      await requestCertificateDelivery('quiz', Array.from({ length: 41 }, (_, i) => `r${i}`));
      expect(invoke).toHaveBeenCalledTimes(1);
    }
  });
  it('does not report blocked or suppressed sends as successful', () => {
    expect(certificateDeliverySummary([{ result_id: 'r', status: 'domain_not_verified' }])).toContain('verification is still pending');
    expect(certificateDeliverySummary([{ result_id: 'r', status: 'recipient_suppressed' }])).toContain('0 certificate emails accepted');
    expect(certificateDeliverySummary([{ result_id: 'r', status: 'sent' }])).toContain('1 certificate email accepted');
  });
});