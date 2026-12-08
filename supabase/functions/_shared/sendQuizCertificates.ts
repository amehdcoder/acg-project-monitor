import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { certificateLayoutValid } from './quizCertificates.ts'
import { certificateCallerAllowed, certificateDeliveryAllowed, certificateEventKey, validCertificateEmail } from './certificateEmailRules.ts'
import { renderQuizCertificate } from './renderQuizCertificate.ts'
import { sendTemplateEmail } from './transactional-email-templates/send-email.ts'

export type CertificateOutcome = { result_id: string; status: string; retry_after_seconds?: number }
const check = (result: any) => { if (result.error) throw new Error('Certificate data unavailable'); return result.data }

// Called only after caller verification or a verified source event; never accepts an email, name or score.
export async function sendQuizCertificates(client: SupabaseClient, quizId: string, resultIds: string[], caller?: { id: string; admin: boolean }): Promise<CertificateOutcome[]> {
  const quiz = check(await client.from('quizzes').select('id,title,passing_score').eq('id', quizId).maybeSingle())
  const settings = check(await client.from('quiz_certificate_settings').select('template_id,assessment_type,layout').eq('quiz_id', quizId).maybeSingle())
  if (!quiz || !settings) return resultIds.map(result_id => ({ result_id, status: 'template_needed' }))
  const template = check(await client.from('quiz_certificate_templates').select('storage_path,mime_type,layout').eq('id', settings.template_id).maybeSingle())
  const layout = settings.layout ?? template?.layout
  if (!template || !layout || !certificateLayoutValid(layout)) return resultIds.map(result_id => ({ result_id, status: 'template_needed' }))
  const outcomes: CertificateOutcome[] = []
  let artwork: Blob | null = null
  for (const resultId of [...new Set(resultIds)]) {
    try {
      let result: any = null, source = '', identity = '', latest: any, done = '', accountEmail: string | null = null, name = ''
      for (const table of ['quiz_attempts', 'quiz_kobo_submissions', 'quiz_external_results']) {
        const columns = table === 'quiz_attempts' ? 'id,user_id,attempt_type,percentage,completed_at,total_points' : table === 'quiz_kobo_submissions' ? 'id,participant_key,participant_name,assessment_type,percentage,submitted_at,max_score' : 'id,participant_key,participant_name,assessment_type,percentage,submitted_at'
        result = check(await client.from(table).select(columns).eq('quiz_id', quizId).eq('id', resultId).maybeSingle())
        if (!result) continue
        source = table === 'quiz_attempts' ? 'In-app' : table === 'quiz_kobo_submissions' ? 'KoboToolbox' : 'Imported'
        if (caller && !certificateCallerAllowed(caller.admin, source, result.user_id ?? null, caller.id)) { result = null; break }
        const type = table === 'quiz_kobo_submissions' ? (settings.assessment_type === 'pre_test' ? 'pre' : 'post') : settings.assessment_type
        const typeColumn = table === 'quiz_attempts' ? 'attempt_type' : 'assessment_type'
        if (result[typeColumn] !== type || (table === 'quiz_attempts' && !(result.total_points > 0)) || (table === 'quiz_kobo_submissions' && !(result.max_score > 0))) { result = null; break }
        const timeColumn = table === 'quiz_attempts' ? 'completed_at' : 'submitted_at'
        const personColumn = table === 'quiz_attempts' ? 'user_id' : 'participant_key'
        let latestQuery = client.from(table).select('id').eq('quiz_id', quizId).eq(typeColumn, type).eq(personColumn, result[personColumn]).not(timeColumn, 'is', null)
        if (table === 'quiz_attempts') latestQuery = latestQuery.gt('total_points', 0)
        if (table === 'quiz_kobo_submissions') latestQuery = latestQuery.gt('max_score', 0)
        latest = check(await latestQuery.order(timeColumn, { ascending: false }).order('id', { ascending: false }).limit(1).maybeSingle())
        done = result[timeColumn]
        identity = `${table === 'quiz_attempts' ? 'native' : table === 'quiz_kobo_submissions' ? 'kobo' : 'external'}:${result[personColumn]}`
        name = String(result.participant_name ?? '').trim()
        if (table === 'quiz_attempts') {
          const profile = check(await client.from('profiles').select('first_name,last_name,email').eq('user_id', result.user_id).maybeSingle())
          name = [profile?.first_name, profile?.last_name].filter(Boolean).join(' ').trim()
          accountEmail = profile?.email ?? null
        }
        break
      }
      if (!result) { outcomes.push({ result_id: resultId, status: 'not_eligible' }); continue }
      const contact = check(await client.from('quiz_certificate_contacts').select('email').eq('quiz_id', quizId).eq('participant_identity', identity).eq('purpose', 'quiz_certificate').maybeSingle())
      const email = contact?.email ?? accountEmail
      if (!certificateDeliveryAllowed(Number(result.percentage), Number(quiz.passing_score ?? 70), !!done, latest?.id === resultId, email) || !name || ['unknown', 'unnamed participant'].includes(name.toLowerCase())) {
        outcomes.push({ result_id: resultId, status: validCertificateEmail(email) ? 'not_eligible' : 'missing_email' }); continue
      }
      if (!artwork) {
        const downloaded = await client.storage.from('quiz-certificate-templates').download(template.storage_path)
        if (downloaded.error || !downloaded.data || downloaded.data.size > 10 * 1024 * 1024) throw new Error('Certificate artwork unavailable')
        artwork = downloaded.data
      }
      const pdf = await renderQuizCertificate(artwork, template, layout, [{ participant_name: name }], quiz, settings)
      const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', pdf))).map(b => b.toString(16).padStart(2, '0')).join('')
      const path = `issued/${quizId}/${resultId}/${digest}.pdf`
      const uploaded = await client.storage.from('quiz-certificate-templates').upload(path, pdf, { contentType: 'application/pdf', upsert: true })
      if (uploaded.error) throw new Error('Certificate could not be saved')
      const signed = await client.storage.from('quiz-certificate-templates').createSignedUrl(path, 7 * 24 * 60 * 60)
      if (signed.error || !signed.data?.signedUrl) throw new Error('Private download link unavailable')
      const sent = await sendTemplateEmail('quiz-certificate', email, { templateData: { name, quizTitle: quiz.title, downloadUrl: signed.data.signedUrl, expiresDays: 7 }, idempotencyKey: certificateEventKey(quizId, resultId, done) })
      outcomes.push({ result_id: resultId, status: sent.sent ? 'sent' : 'recipient_suppressed' })
    } catch (error) {
      const failure = error as { code?: string; status?: number; retryAfterSeconds?: number }
      const status = failure.status === 429 ? 'rate_limited' : ['domain_not_verified', 'emails_disabled', 'recipient_suppressed'].includes(failure.code ?? '') ? failure.code! : 'failed'
      outcomes.push({ result_id: resultId, status, ...(status === 'rate_limited' ? { retry_after_seconds: failure.retryAfterSeconds ?? 60 } : {}) })
      // Do not hammer a blocked sender or a throttled workspace with the remaining recipients.
      if (['domain_not_verified', 'emails_disabled', 'rate_limited'].includes(status)) {
        for (const remaining of resultIds.slice(resultIds.indexOf(resultId) + 1)) outcomes.push({ result_id: remaining, status, ...(status === 'rate_limited' ? { retry_after_seconds: failure.retryAfterSeconds ?? 60 } : {}) })
        break
      }
    }
  }
  return outcomes
}