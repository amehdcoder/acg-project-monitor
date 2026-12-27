-- A project's LGA and ward limits are stored as "State|LGA" and "State|LGA|Ward", while entries
-- hold the plain LGA and ward names, so the old comparison refused every non-admin entry in a
-- project limited to LGAs or wards. This helper compares both forms.
CREATE OR REPLACE FUNCTION public.microplan_place_in_project_scope(
  _states text[], _lgas text[], _wards text[], _state text, _lga text, _ward text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $fn$
  WITH v AS (
    SELECT lower(btrim(coalesce(_state, ''))) AS s,
           lower(btrim(coalesce(_lga, ''))) AS l,
           lower(btrim(coalesce(_ward, ''))) AS w,
           ARRAY(SELECT lower(btrim(x)) FROM unnest(coalesce(_states, '{}'::text[])) x) AS states,
           ARRAY(SELECT lower(btrim(x)) FROM unnest(coalesce(_lgas, '{}'::text[])) x) AS lgas,
           ARRAY(SELECT lower(btrim(x)) FROM unnest(coalesce(_wards, '{}'::text[])) x) AS wards
  ), f AS (
    SELECT v.*,
      (v.s <> '' AND v.s = ANY (v.states)) AS state_listed,
      (v.l <> '' AND (v.l = ANY (v.lgas) OR (v.s || '|' || v.l) = ANY (v.lgas))) AS lga_listed,
      (v.w <> '' AND (v.w = ANY (v.wards) OR (v.s || '|' || v.l || '|' || v.w) = ANY (v.wards))) AS ward_listed
    FROM v
  )
  SELECT
    -- State: no limit, or a listed State.
    (cardinality(f.states) = 0 OR f.state_listed)
    -- LGA: no limit, a listed LGA, or a listed State for which no LGA was singled out.
    AND (cardinality(f.lgas) = 0 OR f.lga_listed
      OR (f.state_listed AND NOT EXISTS (
        SELECT 1 FROM unnest(f.lgas) k WHERE position('|' in k) = 0 OR k LIKE replace(replace(f.s, '\', '\\'), '%', '\%') || '|%')))
    -- Ward: no limit, a listed ward, or a listed State/LGA for which no ward was singled out.
    AND (cardinality(f.wards) = 0 OR f.ward_listed
      OR ((f.state_listed OR f.lga_listed) AND NOT EXISTS (
        SELECT 1 FROM unnest(f.wards) k WHERE position('|' in k) = 0 OR left(k, length(f.s || '|' || f.l || '|')) = f.s || '|' || f.l || '|')))
  FROM f;
$fn$;

REVOKE ALL ON FUNCTION public.microplan_place_in_project_scope(text[], text[], text[], text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.microplan_place_in_project_scope(text[], text[], text[], text, text, text) TO authenticated, service_role;

DROP POLICY IF EXISTS microplan_roles_entry_write_guard ON public.microplan_entries;
CREATE POLICY microplan_roles_entry_write_guard ON public.microplan_entries AS RESTRICTIVE FOR ALL TO authenticated
USING (
  (SELECT public.mp_rls_unrestricted())
  OR project_id = ANY ((SELECT public.mp_rls_lens_projects())::uuid[])
  OR (project_id = ANY ((SELECT public.mp_rls_access_projects())::uuid[])
      AND (project_id = ANY ((SELECT public.mp_rls_dashboard_projects())::uuid[]) OR created_by = (SELECT auth.uid()))
      AND (NOT (SELECT public.mp_rls_has_designations())
           OR public.mp_rls_row_scope(state, lga, ward, flhf_name, community_name, settlement_name))))
WITH CHECK (
  public.microplan_row_role_allowed(auth.uid(), project_id, created_by, state, lga, ward, flhf_name, community_name, settlement_name)
  AND (public.is_admin(auth.uid()) OR EXISTS (SELECT 1 FROM public.projects p WHERE p.id = microplan_entries.project_id
    AND public.microplan_place_in_project_scope(p.scope_states, p.scope_lgas, p.scope_wards,
      microplan_entries.state, microplan_entries.lga, microplan_entries.ward))));

CREATE OR REPLACE FUNCTION public.import_microplan_excel(_project_id uuid, _rows jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  row_value jsonb;
  allowed_keys text[] := ARRAY[
    'id', 'idempotency_key', 'state', 'lga', 'ward', 'flhf_name',
    'community_name', 'settlement_name', 'year_of_microplanning',
    'population_source', 'campaign_type', 'flhf_incharge_name',
    'flhf_incharge_phone', 'community_leader_name', 'community_leader_phone',
    'settlement_mai_unguwa', 'cdd_names', 'cdd_phone_numbers',
    'cdd_from_community', 'number_of_households', 'estimated_total_population',
    'estimated_children_0_4', 'estimated_children_5_14',
    'estimated_adults_15_plus', 'trachoma_0_5_months', 'trachoma_6m_6y',
    'trachoma_7_14y', 'trachoma_15_plus', 'community_distance_to_flhf_km',
    'settlement_distance_to_flhf_km', 'terrain_type', 'accessibility',
    'security_clearance', 'community_latitude', 'community_longitude',
    'flhf_latitude', 'flhf_longitude', 'settlement_latitude',
    'settlement_longitude', 'notes'
  ];
  created_count integer := 0;
  updated_count integer := 0;
  expected_updates integer := 0;
  uid uuid := auth.uid();
  access_level text;
  privileged boolean;
  unrestricted boolean;
  scoped_people boolean;
  p_states text[]; p_lgas text[]; p_wards text[];
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in again before importing microplan data';
  END IF;
  IF _project_id IS NULL OR jsonb_typeof(_rows) IS DISTINCT FROM 'array'
    OR jsonb_array_length(_rows) NOT BETWEEN 1 AND 250 THEN
    RAISE EXCEPTION 'Each import batch must contain 1 to 250 reviewed rows for one project';
  END IF;

  FOR row_value IN SELECT value FROM jsonb_array_elements(_rows) LOOP
    IF jsonb_typeof(row_value) IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'Every import row must be an object';
    END IF;
    IF EXISTS (
      SELECT 1 FROM jsonb_object_keys(row_value) AS key
      WHERE NOT (key = ANY(allowed_keys))
    ) THEN
      RAISE EXCEPTION 'The import contains a field that is not allowed';
    END IF;
    IF row_value ? 'id' THEN
      IF jsonb_typeof(row_value->'id') IS DISTINCT FROM 'string' THEN
        RAISE EXCEPTION 'Matched record IDs must be text UUIDs';
      END IF;
      IF row_value ? 'idempotency_key' THEN
        RAISE EXCEPTION 'Matched records retain their original import reference';
      END IF;
    ELSIF jsonb_typeof(row_value->'idempotency_key') IS DISTINCT FROM 'string'
      OR row_value->>'idempotency_key' !~ '^excel:[0-9a-fA-F-]{36}$' THEN
      RAISE EXCEPTION 'Every new row needs a valid Excel import reference';
    END IF;
  END LOOP;

  -- One authorization pass per batch mirrors the table's row security rules
  -- (per-row policy evaluation exceeded the statement timeout on large files).
  access_level := public.microplan_project_access_level(uid, _project_id);
  IF access_level IS NULL OR access_level = 'none' THEN
    RAISE EXCEPTION 'You do not have access to import into this project';
  END IF;
  IF NOT public.mda_lens_write_allowed(uid) THEN
    RAISE EXCEPTION 'MDA Lens access is read-only: this record cannot be created, edited or deleted';
  END IF;
  unrestricted := public.is_owner_or_co_owner(uid) OR public.is_admin(uid);
  privileged := public.is_owner(uid) OR EXISTS (
    SELECT 1 FROM public.admin_page_access WHERE user_id = uid AND page_id = 'microplanning');
  scoped_people := NOT unrestricted AND EXISTS (
    SELECT 1 FROM public.microplan_designation_assignments WHERE user_id = uid);
  SELECT scope_states, scope_lgas, scope_wards INTO p_states, p_lgas, p_wards
  FROM public.projects WHERE id = _project_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'This project no longer exists';
  END IF;
  IF NOT public.is_admin(uid) AND EXISTS (
    SELECT 1 FROM jsonb_array_elements(_rows) AS r(value)
    WHERE NOT public.microplan_place_in_project_scope(p_states, p_lgas, p_wards,
      r.value->>'state', r.value->>'lga', r.value->>'ward')
  ) THEN
    RAISE EXCEPTION 'Some rows are outside this project''s States, LGAs or wards';
  END IF;
  IF scoped_people AND EXISTS (
    SELECT 1 FROM jsonb_array_elements(_rows) AS r(value)
    WHERE NOT public.user_has_microplan_scope(uid, r.value->>'state', r.value->>'lga', r.value->>'ward',
      r.value->>'flhf_name', r.value->>'community_name', r.value->>'settlement_name')
  ) THEN
    RAISE EXCEPTION 'Some rows are outside the places assigned to you';
  END IF;

  SELECT count(*) INTO expected_updates
  FROM jsonb_array_elements(_rows)
  WHERE value ? 'id';
  IF expected_updates <> (
    SELECT count(DISTINCT value->>'id')
    FROM jsonb_array_elements(_rows)
    WHERE value ? 'id'
  ) THEN
    RAISE EXCEPTION 'A matched record appears more than once in this batch';
  END IF;
  IF (SELECT count(*) FROM jsonb_array_elements(_rows) WHERE NOT value ? 'id') <> (
    SELECT count(DISTINCT value->>'idempotency_key')
    FROM jsonb_array_elements(_rows)
    WHERE NOT value ? 'id'
  ) THEN
    RAISE EXCEPTION 'A new row import reference appears more than once in this batch';
  END IF;

  WITH requested AS MATERIALIZED (
    SELECT (value->>'id')::uuid AS id, value - 'id' AS data
    FROM jsonb_array_elements(_rows)
    WHERE value ? 'id'
  ), merged AS MATERIALIZED (
    SELECT (jsonb_populate_record(
      null::public.microplan_entries,
      to_jsonb(existing) || requested.data || jsonb_build_object(
        'id', existing.id,
        'project_id', existing.project_id,
        'created_by', existing.created_by,
        'created_at', existing.created_at,
        'idempotency_key', existing.idempotency_key,
        'updated_by', auth.uid(),
        'updated_at', now()
      )
    )).*
    FROM requested
    JOIN public.microplan_entries AS existing
      ON existing.id = requested.id AND existing.project_id = _project_id
     AND (privileged OR existing.created_by = uid)
     AND (unrestricted OR access_level = 'dashboard' OR existing.created_by = uid)
     AND (NOT scoped_people OR public.user_has_microplan_scope(uid, existing.state, existing.lga, existing.ward,
       existing.flhf_name, existing.community_name, existing.settlement_name))
  )
  UPDATE public.microplan_entries AS target
  SET
    state = merged.state,
    lga = merged.lga,
    ward = merged.ward,
    flhf_name = merged.flhf_name,
    flhf_incharge_name = merged.flhf_incharge_name,
    flhf_incharge_phone = merged.flhf_incharge_phone,
    community_name = merged.community_name,
    community_leader_name = merged.community_leader_name,
    community_leader_phone = merged.community_leader_phone,
    community_distance_to_flhf_km = merged.community_distance_to_flhf_km,
    settlement_name = merged.settlement_name,
    settlement_mai_unguwa = merged.settlement_mai_unguwa,
    settlement_distance_to_flhf_km = merged.settlement_distance_to_flhf_km,
    terrain_type = merged.terrain_type,
    accessibility = merged.accessibility,
    security_clearance = merged.security_clearance,
    estimated_total_population = merged.estimated_total_population,
    estimated_children_5_14 = merged.estimated_children_5_14,
    estimated_adults_15_plus = merged.estimated_adults_15_plus,
    estimated_children_0_4 = merged.estimated_children_0_4,
    number_of_households = merged.number_of_households,
    cdd_names = merged.cdd_names,
    cdd_phone_numbers = merged.cdd_phone_numbers,
    cdd_from_community = merged.cdd_from_community,
    community_latitude = merged.community_latitude,
    community_longitude = merged.community_longitude,
    settlement_latitude = merged.settlement_latitude,
    settlement_longitude = merged.settlement_longitude,
    flhf_latitude = merged.flhf_latitude,
    flhf_longitude = merged.flhf_longitude,
    campaign_type = merged.campaign_type,
    notes = merged.notes,
    year_of_microplanning = merged.year_of_microplanning,
    population_source = merged.population_source,
    trachoma_0_5_months = merged.trachoma_0_5_months,
    trachoma_6m_6y = merged.trachoma_6m_6y,
    trachoma_7_14y = merged.trachoma_7_14y,
    trachoma_15_plus = merged.trachoma_15_plus,
    updated_by = auth.uid(),
    updated_at = now()
  FROM merged
  WHERE target.id = merged.id AND target.project_id = _project_id;
  GET DIAGNOSTICS updated_count = ROW_COUNT;
  IF updated_count <> expected_updates THEN
    RAISE EXCEPTION '% matched records changed, are inaccessible, or cannot be updated. Refresh and review the file again.', expected_updates - updated_count;
  END IF;

  WITH requested AS (
    SELECT (jsonb_populate_record(null::public.microplan_entries, value)).*
    FROM jsonb_array_elements(_rows)
    WHERE NOT value ? 'id'
  ), inserted AS (
    INSERT INTO public.microplan_entries (
      project_id, created_by, updated_by, idempotency_key,
      state, lga, ward, flhf_name, flhf_incharge_name, flhf_incharge_phone,
      community_name, community_leader_name, community_leader_phone,
      community_distance_to_flhf_km, settlement_name, settlement_mai_unguwa,
      settlement_distance_to_flhf_km, terrain_type, accessibility,
      security_clearance, estimated_total_population, estimated_children_5_14,
      estimated_adults_15_plus, estimated_children_0_4, number_of_households,
      cdd_names, cdd_phone_numbers, cdd_from_community,
      community_latitude, community_longitude, settlement_latitude,
      settlement_longitude, flhf_latitude, flhf_longitude, campaign_type,
      notes, year_of_microplanning, population_source,
      trachoma_0_5_months, trachoma_6m_6y, trachoma_7_14y, trachoma_15_plus
    )
    SELECT
      _project_id, auth.uid(), auth.uid(), requested.idempotency_key,
      requested.state, requested.lga, requested.ward, requested.flhf_name,
      requested.flhf_incharge_name, requested.flhf_incharge_phone,
      requested.community_name, requested.community_leader_name,
      requested.community_leader_phone, requested.community_distance_to_flhf_km,
      requested.settlement_name, requested.settlement_mai_unguwa,
      requested.settlement_distance_to_flhf_km, requested.terrain_type,
      requested.accessibility, requested.security_clearance,
      requested.estimated_total_population, requested.estimated_children_5_14,
      requested.estimated_adults_15_plus, requested.estimated_children_0_4,
      requested.number_of_households, requested.cdd_names,
      requested.cdd_phone_numbers, requested.cdd_from_community,
      requested.community_latitude, requested.community_longitude,
      requested.settlement_latitude, requested.settlement_longitude,
      requested.flhf_latitude, requested.flhf_longitude,
      COALESCE(requested.campaign_type, 'ntd'), requested.notes,
      COALESCE(requested.year_of_microplanning, EXTRACT(year FROM now())::integer),
      requested.population_source, requested.trachoma_0_5_months,
      requested.trachoma_6m_6y, requested.trachoma_7_14y, requested.trachoma_15_plus
    FROM requested
    ON CONFLICT (idempotency_key, project_id) DO NOTHING
    RETURNING id
  )
  SELECT count(*) INTO created_count FROM inserted;

  RETURN jsonb_build_object(
    'processed', jsonb_array_length(_rows),
    'created', created_count,
    'updated', updated_count
  );
END;
$function$;
