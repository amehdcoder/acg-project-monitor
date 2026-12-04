CREATE TABLE public.quiz_certificate_contacts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 quiz_id uuid NOT NULL REFERENCES public.quizzes(id) ON DELETE CASCADE,
 participant_identity text NOT NULL CHECK (length(participant_identity) BETWEEN 1 AND 600),
 email text NOT NULL CHECK (length(email)<=254 AND email ~ '^[^[:space:]@<>]+@[^[:space:]@<>]+\.[^[:space:]@<>]+$'),
 purpose text NOT NULL DEFAULT 'quiz_certificate' CHECK (purpose='quiz_certificate'),
 confirmed_by uuid NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (quiz_id, participant_identity)
);
GRANT SELECT ON public.quiz_certificate_contacts TO authenticated;
GRANT ALL ON public.quiz_certificate_contacts TO service_role;
ALTER TABLE public.quiz_certificate_contacts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Administrators read certificate contacts" ON public.quiz_certificate_contacts FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));
COMMENT ON TABLE public.quiz_certificate_contacts IS 'Certificate-only addresses; no account enrollment or marketing consent. Writes only through the authorized participant-bound RPC.';

CREATE FUNCTION public.quiz_certificate_email_recipients(p_quiz uuid,p_test text DEFAULT 'post_test')
RETURNS TABLE(result_id uuid,participant_name text,percentage numeric,passed boolean,source text,completed_at timestamptz,email text,email_origin text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_admin(auth.uid()) THEN RAISE EXCEPTION 'Quiz administrator access required' USING ERRCODE='42501'; END IF;
 RETURN QUERY
 WITH candidates AS (SELECT * FROM public.quiz_certificate_candidates(p_quiz,p_test)), identities AS (
 SELECT c.*,CASE c.source WHEN 'In-app' THEN 'native:'||a.user_id::text WHEN 'KoboToolbox' THEN 'kobo:'||k.participant_key WHEN 'Imported' THEN 'external:'||e.participant_key END AS identity,
 CASE WHEN c.source='In-app' THEN nullif(btrim(p.email),'') END AS account_email
 FROM candidates c
 LEFT JOIN public.quiz_attempts a ON c.source='In-app' AND a.id=c.result_id AND a.quiz_id=p_quiz
 LEFT JOIN public.profiles p ON p.user_id=a.user_id
 LEFT JOIN public.quiz_kobo_submissions k ON c.source='KoboToolbox' AND k.id=c.result_id AND k.quiz_id=p_quiz
 LEFT JOIN public.quiz_external_results e ON c.source='Imported' AND e.id=c.result_id AND e.quiz_id=p_quiz
 )
 SELECT i.result_id,i.participant_name,i.percentage,i.passed,i.source,i.completed_at,coalesce(ct.email,i.account_email),
 CASE WHEN ct.email IS NOT NULL THEN 'certificate' WHEN i.account_email IS NOT NULL THEN 'account' ELSE 'missing' END
 FROM identities i LEFT JOIN public.quiz_certificate_contacts ct ON ct.quiz_id=p_quiz AND ct.participant_identity=i.identity
 ORDER BY i.participant_name,i.result_id;
END $$;
REVOKE ALL ON FUNCTION public.quiz_certificate_email_recipients(uuid,text) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.quiz_certificate_email_recipients(uuid,text) TO authenticated,service_role;

CREATE FUNCTION public.save_quiz_certificate_contact(p_quiz uuid,p_result uuid,p_source text,p_email text,p_confirmed boolean DEFAULT false)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE identity text; address text:=nullif(lower(btrim(p_email)),'');
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_admin(auth.uid()) THEN RAISE EXCEPTION 'Quiz administrator access required' USING ERRCODE='42501'; END IF;
 CASE p_source
 WHEN 'In-app' THEN SELECT 'native:'||a.user_id::text INTO identity FROM public.quiz_attempts a WHERE a.id=p_result AND a.quiz_id=p_quiz;
 WHEN 'KoboToolbox' THEN SELECT 'kobo:'||k.participant_key INTO identity FROM public.quiz_kobo_submissions k WHERE k.id=p_result AND k.quiz_id=p_quiz;
 WHEN 'Imported' THEN SELECT 'external:'||e.participant_key INTO identity FROM public.quiz_external_results e WHERE e.id=p_result AND e.quiz_id=p_quiz;
 ELSE RAISE EXCEPTION 'Invalid participant source' USING ERRCODE='22023';
 END CASE;
 IF identity IS NULL OR length(identity)>600 THEN RAISE EXCEPTION 'Participant does not belong to this quiz' USING ERRCODE='22023'; END IF;
 IF address IS NULL THEN
 DELETE FROM public.quiz_certificate_contacts c WHERE c.quiz_id=p_quiz AND c.participant_identity=identity;
 RETURN;
 END IF;
 IF p_confirmed IS DISTINCT FROM true THEN RAISE EXCEPTION 'Confirm this address belongs to the certificate recipient' USING ERRCODE='22023'; END IF;
 IF length(address)>254 OR address !~ '^[^[:space:]@<>]+@[^[:space:]@<>]+\.[^[:space:]@<>]+$' THEN RAISE EXCEPTION 'Enter a valid recipient email address' USING ERRCODE='22023'; END IF;
 INSERT INTO public.quiz_certificate_contacts(quiz_id,participant_identity,email,confirmed_by)
 VALUES(p_quiz,identity,address,auth.uid()) ON CONFLICT(quiz_id,participant_identity) DO UPDATE SET email=excluded.email,confirmed_by=excluded.confirmed_by,updated_at=now();
END $$;
REVOKE ALL ON FUNCTION public.save_quiz_certificate_contact(uuid,uuid,text,text,boolean) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.save_quiz_certificate_contact(uuid,uuid,text,text,boolean) TO authenticated,service_role;