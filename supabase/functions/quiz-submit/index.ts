import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { z } from 'npm:zod@3'
import { sendQuizCertificates } from '../_shared/sendQuizCertificates.ts'

const Body = z.object({ p_quiz_id: z.string().uuid(), p_attempt_type: z.enum(['pre_test', 'post_test']), p_answers: z.record(z.string().max(10000)), p_started_at: z.string().datetime() }).strict()
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)
  try {
    const caller = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } }, auth: { persistSession: false } })
    const { data: auth, error } = await caller.auth.getUser()
    if (error || !auth.user) return json({ error: 'Sign in to submit the quiz' }, 401)
    const parsed = Body.safeParse(await req.json())
    if (!parsed.success) return json({ error: parsed.error.flatten() }, 400)
    // The existing RPC still owns membership, open-test, one-attempt and server-scoring rules.
    const scored = await caller.rpc('submit_quiz_attempt', parsed.data)
    if (scored.error) return json({ error: scored.error.message, code: scored.error.code }, 400)
    const row = Array.isArray(scored.data) ? scored.data[0] : scored.data
    let certificate: unknown = []
    try {
      const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
      certificate = row?.attempt_id ? await sendQuizCertificates(admin, parsed.data.p_quiz_id, [row.attempt_id], { id: auth.user.id, admin: false }) : []
    } catch { certificate = [{ status: 'failed' }] }
    // Email failure never invalidates or resubmits the recorded assessment.
    return json({ scored: scored.data, certificate })
  } catch { return json({ error: 'Quiz submission unavailable' }, 503) }
})