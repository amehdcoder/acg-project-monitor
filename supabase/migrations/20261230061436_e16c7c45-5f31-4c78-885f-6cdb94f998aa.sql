ALTER TABLE public.quizzes ADD COLUMN IF NOT EXISTS logframe_measure text;
ALTER TABLE public.quizzes DROP CONSTRAINT IF EXISTS quizzes_logframe_measure_check;
ALTER TABLE public.quizzes ADD CONSTRAINT quizzes_logframe_measure_check
  CHECK (logframe_measure IS NULL OR logframe_measure IN ('trained','improved','improved_pct','passed_pct','gain','narrative'));

-- Internal: totals per linked logframe activity. Each person counts once per activity.
CREATE OR REPLACE FUNCTION public._training_metrics(_project_id uuid, _start timestamptz, _end timestamptz)
RETURNS TABLE(activity_code text, measure text, quiz_count bigint, participants bigint, pre_count bigint, post_count bigint,
  paired bigint, improved bigint, passed bigint, mean_pre numeric, mean_post numeric, mean_gain numeric, last_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
WITH links AS (
  SELECT q.id quiz_id, q.logframe_activity_code code, COALESCE(q.passing_score, 70)::numeric pass_mark, q.logframe_measure measure
  FROM public.quizzes q WHERE q.project_id = _project_id AND q.logframe_activity_code IS NOT NULL
), obs AS (
  SELECT l.quiz_id, l.code, l.pass_mark, 'app:' || a.user_id::text || COALESCE(':' || a.device_key, '') participant,
         a.attempt_type test, a.percentage::numeric percentage, a.completed_at at, a.id::text tie
  FROM links l JOIN public.quiz_attempts a ON a.quiz_id = l.quiz_id
  WHERE a.completed_at IS NOT NULL AND a.percentage IS NOT NULL
  UNION ALL
  SELECT l.quiz_id, l.code, l.pass_mark, 'external:' || r.participant_key,
         CASE WHEN r.assessment_type IN ('pre','pre_test') THEN 'pre_test' WHEN r.assessment_type IN ('post','post_test') THEN 'post_test' ELSE r.assessment_type END,
         r.percentage::numeric, r.submitted_at, r.id::text
  FROM links l JOIN public.quiz_external_results r ON r.quiz_id = l.quiz_id
  UNION ALL
  SELECT l.quiz_id, l.code, l.pass_mark, 'kobo:' || r.participant_key,
         CASE WHEN r.assessment_type IN ('pre','pre_test') THEN 'pre_test' WHEN r.assessment_type IN ('post','post_test') THEN 'post_test' ELSE r.assessment_type END,
         r.percentage::numeric, r.submitted_at, r.id::text
  FROM links l JOIN public.quiz_kobo_submissions r ON r.quiz_id = l.quiz_id
  WHERE r.percentage IS NOT NULL AND r.participant_key IS NOT NULL
), post AS (
  SELECT DISTINCT ON (o.quiz_id, o.participant) o.quiz_id, o.participant, o.percentage, o.at, (o.percentage >= o.pass_mark) passed
  FROM obs o WHERE o.test = 'post_test' ORDER BY o.quiz_id, o.participant, o.at DESC NULLS LAST, o.tie DESC
), pre AS (
  SELECT DISTINCT ON (o.quiz_id, o.participant) o.quiz_id, o.participant, o.percentage, o.at
  FROM obs o LEFT JOIN post p ON p.quiz_id = o.quiz_id AND p.participant = o.participant
  WHERE o.test = 'pre_test' AND (p.at IS NULL OR o.at <= p.at)
  ORDER BY o.quiz_id, o.participant, o.at DESC NULLS LAST, o.tie DESC
), seen AS (
  SELECT o.code, o.quiz_id, o.participant, min(o.at) first_at FROM obs o GROUP BY 1, 2, 3
), per_quiz AS (
  SELECT s.code, s.quiz_id, s.participant, s.first_at, pre.percentage pre_pct, pre.at pre_at, post.percentage post_pct, post.at post_at, post.passed
  FROM seen s
  LEFT JOIN pre ON pre.quiz_id = s.quiz_id AND pre.participant = s.participant
  LEFT JOIN post ON post.quiz_id = s.quiz_id AND post.participant = s.participant
), people AS (
  SELECT DISTINCT ON (p.code, p.participant) p.* FROM per_quiz p
  ORDER BY p.code, p.participant, (p.post_at IS NOT NULL) DESC, COALESCE(p.post_at, p.pre_at, p.first_at) DESC NULLS LAST, p.quiz_id
), agg AS (
  SELECT p.code,
    count(*) FILTER (WHERE (_start IS NULL OR p.first_at >= _start) AND (_end IS NULL OR p.first_at < _end)) participants,
    count(*) FILTER (WHERE p.pre_pct IS NOT NULL AND (_start IS NULL OR p.pre_at >= _start) AND (_end IS NULL OR p.pre_at < _end)) pre_count,
    count(*) FILTER (WHERE p.post_pct IS NOT NULL AND (_start IS NULL OR p.post_at >= _start) AND (_end IS NULL OR p.post_at < _end)) post_count,
    count(*) FILTER (WHERE p.pre_pct IS NOT NULL AND p.post_pct IS NOT NULL AND (_start IS NULL OR p.post_at >= _start) AND (_end IS NULL OR p.post_at < _end)) paired,
    count(*) FILTER (WHERE p.post_pct > p.pre_pct AND (_start IS NULL OR p.post_at >= _start) AND (_end IS NULL OR p.post_at < _end)) improved,
    count(*) FILTER (WHERE p.passed AND (_start IS NULL OR p.post_at >= _start) AND (_end IS NULL OR p.post_at < _end)) passed,
    avg(p.pre_pct) FILTER (WHERE (_start IS NULL OR p.pre_at >= _start) AND (_end IS NULL OR p.pre_at < _end)) mean_pre,
    avg(p.post_pct) FILTER (WHERE (_start IS NULL OR p.post_at >= _start) AND (_end IS NULL OR p.post_at < _end)) mean_post,
    avg(p.post_pct - p.pre_pct) FILTER (WHERE (_start IS NULL OR p.post_at >= _start) AND (_end IS NULL OR p.post_at < _end)) mean_gain
  FROM people p GROUP BY p.code
), latest AS (
  SELECT o.code, max(o.at) last_at FROM obs o GROUP BY o.code
), codes AS (
  SELECT l.code, count(*) quiz_count, min(l.measure) measure FROM links l GROUP BY l.code
)
SELECT c.code, c.measure, c.quiz_count, COALESCE(a.participants, 0), COALESCE(a.pre_count, 0), COALESCE(a.post_count, 0),
       COALESCE(a.paired, 0), COALESCE(a.improved, 0), COALESCE(a.passed, 0), a.mean_pre, a.mean_post, a.mean_gain, t.last_at
FROM codes c LEFT JOIN agg a ON a.code = c.code LEFT JOIN latest t ON t.code = c.code
ORDER BY c.code;
$function$;
REVOKE ALL ON FUNCTION public._training_metrics(uuid, timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._training_metrics(uuid, timestamptz, timestamptz) TO service_role;

-- Who may see a project's training totals: its people, its report officers, administrators and the server.
CREATE OR REPLACE FUNCTION public.can_view_training_indicators(_project_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT COALESCE(auth.role(), '') = 'service_role' OR (
    auth.uid() IS NOT NULL AND public.is_active(auth.uid()) AND (
      public.is_admin(auth.uid())
      OR public.has_role(auth.uid(), 'super_admin')
      OR public.is_project_member(auth.uid(), _project_id)
      OR public.is_programme_officer(_project_id)
      OR EXISTS (SELECT 1 FROM public.projects p WHERE p.id = _project_id AND p.created_by = auth.uid())
      OR EXISTS (SELECT 1 FROM public.quiz_user_assignments a JOIN public.quizzes q ON q.id = a.quiz_id
                 WHERE q.project_id = _project_id AND a.user_id = auth.uid())
    )
  );
$function$;
REVOKE ALL ON FUNCTION public.can_view_training_indicators(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_view_training_indicators(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.programme_training_metrics(_project_id uuid, _start timestamptz DEFAULT NULL, _end timestamptz DEFAULT NULL)
RETURNS TABLE(activity_code text, measure text, quiz_count bigint, participants bigint, pre_count bigint, post_count bigint,
  paired bigint, improved bigint, passed bigint, mean_pre numeric, mean_post numeric, mean_gain numeric, last_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.can_view_training_indicators(_project_id) THEN RAISE EXCEPTION 'Project access required'; END IF;
  IF _start IS NOT NULL AND _end IS NOT NULL AND _end <= _start THEN RAISE EXCEPTION 'Valid report dates required'; END IF;
  RETURN QUERY SELECT * FROM public._training_metrics(_project_id, _start, _end);
END $function$;
REVOKE ALL ON FUNCTION public.programme_training_metrics(uuid, timestamptz, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.programme_training_metrics(uuid, timestamptz, timestamptz) TO authenticated, service_role;

-- Each linked training activity with its logframe wording and its all-time totals, for dashboards and the phone.
CREATE OR REPLACE FUNCTION public.programme_training_indicators(_project_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE result jsonb;
BEGIN
  IF NOT public.can_view_training_indicators(_project_id) THEN RAISE EXCEPTION 'Project access required'; END IF;
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'code', m.activity_code,
    'activity', act.activity,
    'result', act.result_title,
    'objective', act.objective_title,
    'metrics', to_jsonb(m),
    'quizzes', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', q.id, 'title', q.title, 'open', q.open_test_type, 'published', q.is_published) ORDER BY q.title), '[]'::jsonb)
                FROM public.quizzes q WHERE q.project_id = _project_id AND q.logframe_activity_code = m.activity_code)
  ) ORDER BY m.activity_code), '[]'::jsonb) INTO result
  FROM public._training_metrics(_project_id, NULL, NULL) m
  LEFT JOIN LATERAL (
    SELECT a.value activity, r.value->>'title' result_title, o.value->>'title' objective_title
    FROM public.programme_logframes lf,
         jsonb_array_elements(CASE WHEN jsonb_typeof(lf.data->'objectives') = 'array' THEN lf.data->'objectives' ELSE '[]'::jsonb END) o,
         jsonb_array_elements(CASE WHEN jsonb_typeof(o.value->'results') = 'array' THEN o.value->'results' ELSE '[]'::jsonb END) r,
         jsonb_array_elements(CASE WHEN jsonb_typeof(r.value->'activities') = 'array' THEN r.value->'activities' ELSE '[]'::jsonb END) a
    WHERE lf.project_id = _project_id AND a.value->>'code' = m.activity_code
    LIMIT 1
  ) act ON true;
  RETURN result;
END $function$;
REVOKE ALL ON FUNCTION public.programme_training_indicators(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.programme_training_indicators(uuid) TO authenticated, service_role;