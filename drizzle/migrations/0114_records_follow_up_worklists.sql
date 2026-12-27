CREATE OR REPLACE FUNCTION public.records_follow_up_rows(_project uuid, _lost_after integer DEFAULT 28)
RETURNS TABLE (
  id uuid, case_id text, full_name text, status text, risk_level text,
  village text, ward text, lga text, state text,
  next_due date, last_contact date, service_count integer, created_at timestamptz,
  is_due boolean, is_lost boolean, is_unserved boolean
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $fn$
  WITH base AS (
    SELECT b.id, b.case_id, b.full_name, b.status, b.risk_level, b.village, b.ward, b.lga, b.state, b.created_at,
           b.next_follow_up_date, s.last_service, COALESCE(s.n, 0)::integer AS service_count,
           v.visited_on AS last_visit, v.next_appointment_date AS visit_next, v.outcome AS last_outcome
    FROM public.beneficiaries b
    LEFT JOIN LATERAL (
      SELECT max(bs.service_date) AS last_service, count(*) AS n
      FROM public.beneficiary_services bs WHERE bs.beneficiary_id = b.id
    ) s ON true
    LEFT JOIN LATERAL (
      SELECT hv.visited_on, hv.next_appointment_date, hv.outcome
      FROM public.beneficiary_home_visits hv
      WHERE hv.beneficiary_id = b.id AND hv.status = 'completed'
      ORDER BY hv.visited_on DESC NULLS LAST, hv.created_at DESC
      LIMIT 1
    ) v ON true
    WHERE b.project_id = _project
      AND lower(b.status) NOT IN ('exited', 'graduated', 'transferred', 'refused', 'deceased', 'closed', 'withdrawn', 'completed')
      AND COALESCE(v.outcome, '') NOT IN ('relocated', 'refused', 'deceased')
  ), calc AS (
    SELECT base.*,
           GREATEST(base.next_follow_up_date, base.visit_next) AS due,
           GREATEST(base.last_service, CASE WHEN base.last_outcome LIKE 'seen%' THEN base.last_visit END) AS contact
    FROM base
  ), flagged AS (
    SELECT calc.*,
           (calc.due IS NOT NULL AND (calc.contact IS NULL OR calc.contact < calc.due)) AS waiting,
           (lower(calc.status) LIKE 'lost%') AS marked_lost
    FROM calc
  )
  SELECT f.id, f.case_id, f.full_name, f.status, f.risk_level, f.village, f.ward, f.lga, f.state,
         f.due, f.contact, f.service_count, f.created_at,
         (NOT f.marked_lost AND f.waiting AND f.due >= current_date - GREATEST(_lost_after, 1) AND f.due <= current_date + 7),
         (f.marked_lost OR (f.waiting AND f.due < current_date - GREATEST(_lost_after, 1))),
         (f.service_count = 0)
  FROM flagged f;
$fn$;

CREATE OR REPLACE FUNCTION public.records_follow_up_counts(_project uuid, _lost_after integer DEFAULT 28)
RETURNS TABLE (due integer, lost integer, unserved integer)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $fn$
  SELECT count(*) FILTER (WHERE r.is_due)::integer,
         count(*) FILTER (WHERE r.is_lost)::integer,
         count(*) FILTER (WHERE r.is_unserved)::integer
  FROM public.records_follow_up_rows(_project, _lost_after) r;
$fn$;

REVOKE ALL ON FUNCTION public.records_follow_up_rows(uuid, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.records_follow_up_counts(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.records_follow_up_rows(uuid, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.records_follow_up_counts(uuid, integer) TO authenticated, service_role;