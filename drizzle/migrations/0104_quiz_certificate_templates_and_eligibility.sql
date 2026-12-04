CREATE TABLE public.quiz_certificate_templates (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL,
 storage_path text NOT NULL UNIQUE, mime_type text NOT NULL,
 layout jsonb NOT NULL DEFAULT '{"x":50,"y":48,"width":72,"fontSize":30,"font":"serif","ink":"ink"}'::jsonb,
 created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT,INSERT,UPDATE,DELETE ON public.quiz_certificate_templates TO authenticated;
GRANT ALL ON public.quiz_certificate_templates TO service_role;
ALTER TABLE public.quiz_certificate_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Quiz admins manage certificate templates" ON public.quiz_certificate_templates FOR ALL TO authenticated USING (public.is_admin((SELECT auth.uid()))) WITH CHECK (public.is_admin((SELECT auth.uid())));
CREATE TABLE public.quiz_certificate_settings (
 quiz_id uuid PRIMARY KEY REFERENCES public.quizzes(id) ON DELETE CASCADE,
 template_id uuid NOT NULL REFERENCES public.quiz_certificate_templates(id),
 assessment_type text NOT NULL DEFAULT 'post_test' CHECK (assessment_type IN ('pre_test','post_test')),
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT,INSERT,UPDATE,DELETE ON public.quiz_certificate_settings TO authenticated;
GRANT ALL ON public.quiz_certificate_settings TO service_role;
ALTER TABLE public.quiz_certificate_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Quiz admins manage certificate settings" ON public.quiz_certificate_settings FOR ALL TO authenticated USING (public.is_admin((SELECT auth.uid()))) WITH CHECK (public.is_admin((SELECT auth.uid())));
CREATE POLICY "Quiz admins read certificate artwork" ON storage.objects FOR SELECT TO authenticated USING (bucket_id='quiz-certificate-templates' AND public.is_admin((SELECT auth.uid())));
CREATE POLICY "Quiz admins upload certificate artwork" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id='quiz-certificate-templates' AND public.is_admin((SELECT auth.uid())) AND (storage.foldername(name))[1]=(SELECT auth.uid())::text);
CREATE POLICY "Quiz admins remove certificate artwork" ON storage.objects FOR DELETE TO authenticated USING (bucket_id='quiz-certificate-templates' AND public.is_admin((SELECT auth.uid())));
CREATE OR REPLACE FUNCTION public.quiz_certificate_candidates(p_quiz uuid,p_test text DEFAULT 'post_test')
RETURNS TABLE(result_id uuid, participant_name text, percentage numeric, passed boolean, source text, completed_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO public
AS $$
DECLARE v_pass numeric;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_admin(auth.uid()) THEN RAISE EXCEPTION 'Quiz administrator access required' USING ERRCODE='42501'; END IF;
 IF p_test NOT IN ('pre_test','post_test') THEN RAISE EXCEPTION 'Invalid assessment type'; END IF;
 SELECT coalesce(q.passing_score,70) INTO v_pass FROM public.quizzes q WHERE q.id=p_quiz;
 IF NOT FOUND OR v_pass<0 OR v_pass>100 THEN RAISE EXCEPTION 'Quiz or pass mark is invalid'; END IF;
 RETURN QUERY
 WITH results AS (
 SELECT a.id AS rid,'native:'||a.user_id::text AS person,
 nullif(btrim(concat_ws(' ',p.first_name,p.last_name)),'') AS pname,
 a.percentage AS pct,a.completed_at AS done,'In-app'::text AS origin
 FROM public.quiz_attempts a LEFT JOIN public.profiles p ON p.user_id=a.user_id
 WHERE a.quiz_id=p_quiz AND a.attempt_type=p_test AND a.completed_at IS NOT NULL AND a.total_points>0
 UNION ALL
 SELECT k.id,'kobo:'||k.participant_key,k.participant_name,k.percentage,k.submitted_at,'KoboToolbox'
 FROM public.quiz_kobo_submissions k WHERE k.quiz_id=p_quiz AND k.assessment_type=CASE p_test WHEN 'pre_test' THEN 'pre' ELSE 'post' END AND k.max_score>0
 UNION ALL
 SELECT e.id,'external:'||e.participant_key,e.participant_name,e.percentage,e.submitted_at,'Imported'
 FROM public.quiz_external_results e WHERE e.quiz_id=p_quiz AND e.assessment_type=p_test
 ), latest AS (
 SELECT DISTINCT ON (r.person) r.* FROM results r WHERE r.done IS NOT NULL ORDER BY r.person,r.done DESC,r.rid DESC
 )
 SELECT r.rid,r.pname,r.pct,(r.pct>=v_pass),r.origin,r.done FROM latest r
 WHERE r.pct BETWEEN 0 AND 100 AND nullif(btrim(r.pname),'') IS NOT NULL AND lower(btrim(r.pname)) NOT IN ('unknown','unnamed participant')
 ORDER BY r.pname,r.origin;
END $$;
REVOKE ALL ON FUNCTION public.quiz_certificate_candidates(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.quiz_certificate_candidates(uuid,text) TO authenticated,service_role;