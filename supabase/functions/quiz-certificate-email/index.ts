import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { z } from 'npm:zod@3'
import { sendQuizCertificates } from '../_shared/sendQuizCertificates.ts'

const Body = z.object({ quiz_id: z.string().uuid(), result_ids: z.array(z.string().uuid()).min(1).max(20).refine(ids => new Set(ids).size === ids.length) }).strict()
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)
  try {
    const caller = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } }, auth: { persistSession: false } })
    const { data: auth, error } = await caller.auth.getUser()
    if (error || !auth.user) return json({ error: 'Sign in to request a certificate' }, 401)
    const parsed = Body.safeParse(await req.json())
    if (!parsed.success) return json({ error: parsed.error.flatten() }, 400)
    const { data: isAdmin, error: roleError } = await caller.rpc('is_admin', { _user_id: auth.user.id })
    if (roleError) return json({ error: 'Certificate access unavailable' }, 403)
    const body = parsed.data
    if (isAdmin) {
      const { data: quiz, error: quizError } = await caller.from('quizzes').select('id').eq('id', body.quiz_id).maybeSingle()
      if (quizError || !quiz) return json({ error: 'Quiz unavailable' }, 403)
    } else {
      const { data: own, error: ownError } = await caller.from('quiz_attempts').select('id').eq('quiz_id', body.quiz_id).eq('user_id', auth.user.id).in('id', body.result_ids)
      if (ownError || own?.length !== body.result_ids.length) return json({ error: 'Only your own completed results may be emailed' }, 403)
    }
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
    const outcomes = await sendQuizCertificates(admin, body.quiz_id, body.result_ids, { id: auth.user.id, admin: !!isAdmin })
    return json({ outcomes })
  } catch { return json({ error: 'Certificate delivery unavailable. Try again later.' }, 503) }
})