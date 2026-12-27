CREATE OR REPLACE FUNCTION public.livelihood_pathway_rows(_project uuid, _components text[], _beneficiary uuid DEFAULT NULL)
RETURNS TABLE(id uuid, case_id text, full_name text, village text, ward text, lga text, state text, gate jsonb, assessed boolean, verified boolean, stages jsonb)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $fn$
  SELECT b.id, b.case_id, b.full_name, b.village, b.ward, b.lga, b.state,
         b.profile -> 'graduation',
         EXISTS (SELECT 1 FROM public.livelihood_assessments a WHERE a.beneficiary_id = b.id),
         EXISTS (SELECT 1 FROM public.livelihood_verifications v WHERE v.beneficiary_id = b.id),
         COALESCE((
           SELECT jsonb_object_agg(t.name, jsonb_build_object('n', t.n, 'last', t.last))
           FROM (
             SELECT lower(btrim(s.service_name)) AS name, count(*) AS n, max(s.service_date) AS last
             FROM public.beneficiary_services s
             WHERE s.beneficiary_id = b.id AND s.component_key = ANY(_components) AND btrim(COALESCE(s.service_name, '')) <> ''
             GROUP BY 1
           ) t
         ), '{}'::jsonb)
  FROM public.beneficiaries b
  WHERE b.project_id = _project
    AND CASE
          WHEN _beneficiary IS NOT NULL THEN b.id = _beneficiary
          ELSE (b.profile ? 'graduation' OR EXISTS (SELECT 1 FROM public.livelihood_assessments a WHERE a.beneficiary_id = b.id))
               AND lower(b.status) NOT IN ('exited', 'graduated', 'transferred', 'refused', 'deceased', 'closed', 'withdrawn', 'completed')
        END;
$fn$;

REVOKE ALL ON FUNCTION public.livelihood_pathway_rows(uuid, text[], uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.livelihood_pathway_rows(uuid, text[], uuid) TO authenticated, service_role;