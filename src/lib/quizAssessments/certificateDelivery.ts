import { supabase } from '@/integrations/supabase/client';

export interface CertificateDeliveryOutcome { result_id: string; status: string; retry_after_seconds?: number | undefined }
export async function requestCertificateDelivery(quizId: string, resultIds: string[]): Promise<CertificateDeliveryOutcome[]> {
  const outcomes: CertificateDeliveryOutcome[] = [];
  const ids = [...new Set(resultIds)];
  for (let offset = 0; offset < ids.length; offset += 20) {
    const { data, error } = await supabase.functions.invoke('quiz-certificate-email', { body: { quiz_id: quizId, result_ids: ids.slice(offset, offset + 20) } });
    if (error || data?.error) throw new Error(data?.error || 'Certificate delivery could not be checked. Your results and addresses are saved.');
    outcomes.push(...(data?.outcomes ?? []));
    if (outcomes.some(r => ['domain_not_verified', 'emails_disabled', 'rate_limited'].includes(r.status))) break;
  }
  return outcomes;
}

export function certificateDeliverySummary(outcomes: CertificateDeliveryOutcome[]): string {
  const sent = outcomes.filter(r => r.status === 'sent').length;
  if (outcomes.some(r => r.status === 'domain_not_verified')) return 'Sender DNS verification is still pending. No further sends were attempted. Try again after More → Emails shows Active.';
  const limited = outcomes.find(r => r.status === 'rate_limited');
  if (limited) return `Sending is temporarily limited. Wait at least ${limited.retry_after_seconds ?? 60} seconds before trying again.`;
  if (outcomes.some(r => r.status === 'emails_disabled')) return 'Email sending is disabled. Re-enable it in More → Emails.';
  const suppressed = outcomes.filter(r => r.status === 'recipient_suppressed').length;
  const template = outcomes.some(r => r.status === 'template_needed');
  return `${sent} certificate email${sent === 1 ? '' : 's'} accepted for sending.${suppressed ? ` ${suppressed} recipient${suppressed === 1 ? '' : 's'} blocked by email preferences or delivery protection.` : ''}${template ? ' Save a valid certificate template for this quiz first.' : ''}${outcomes.some(r => r.status === 'failed') ? ' Some sends failed; retry later.' : ''}${outcomes.some(r => ['missing_email', 'not_eligible'].includes(r.status)) ? ' Missing addresses and ineligible results were skipped.' : ''} Check More → Emails for sending outcomes.`;
}