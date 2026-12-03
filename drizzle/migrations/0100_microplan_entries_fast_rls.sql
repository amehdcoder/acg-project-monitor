CREATE OR REPLACE FUNCTION public.mp_rls_unrestricted() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT coalesce(public.is_owner_or_co_owner(auth.uid()) OR public.is_admin(auth.uid()), false) $$;
CREATE OR REPLACE FUNCTION public.mp_rls_lens_projects() RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT coalesce(array_agg(p.id), '{}') FROM public.projects p
  WHERE public.has_active_mda_lens(auth.uid()) AND public.mda_lens_allows_project(auth.uid(), p.id) $$;
CREATE OR REPLACE FUNCTION public.mp_rls_access_projects() RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT coalesce(array_agg(p.id), '{}') FROM public.projects p
  WHERE public.microplan_project_access_level(auth.uid(), p.id) <> 'none' $$;
CREATE OR REPLACE FUNCTION public.mp_rls_dashboard_projects() RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT coalesce(array_agg(p.id), '{}') FROM public.projects p
  WHERE public.microplan_project_access_level(auth.uid(), p.id) = 'dashboard' $$;
CREATE OR REPLACE FUNCTION public.mp_rls_has_designations() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM public.microplan_designation_assignments WHERE user_id = auth.uid()) $$;
REVOKE EXECUTE ON FUNCTION public.mp_rls_unrestricted(), public.mp_rls_lens_projects(), public.mp_rls_access_projects(), public.mp_rls_dashboard_projects(), public.mp_rls_has_designations() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.mp_rls_unrestricted(), public.mp_rls_lens_projects(), public.mp_rls_access_projects(), public.mp_rls_dashboard_projects(), public.mp_rls_has_designations() TO authenticated, service_role;

DROP POLICY IF EXISTS microplan_roles_entry_read_guard ON public.microplan_entries;
CREATE POLICY microplan_roles_entry_read_guard ON public.microplan_entries AS RESTRICTIVE FOR SELECT TO authenticated USING (
  (SELECT public.mp_rls_unrestricted())
  OR project_id = ANY ((SELECT public.mp_rls_lens_projects())::uuid[])
  OR (project_id = ANY ((SELECT public.mp_rls_access_projects())::uuid[])
      AND (project_id = ANY ((SELECT public.mp_rls_dashboard_projects())::uuid[]) OR created_by = (SELECT auth.uid()))
      AND (NOT (SELECT public.mp_rls_has_designations())
           OR public.user_has_microplan_scope((SELECT auth.uid()), state, lga, ward, flhf_name, community_name, settlement_name))));

DROP POLICY IF EXISTS microplan_roles_entry_write_guard ON public.microplan_entries;
CREATE POLICY microplan_roles_entry_write_guard ON public.microplan_entries AS RESTRICTIVE FOR ALL TO authenticated
USING (
  (SELECT public.mp_rls_unrestricted())
  OR project_id = ANY ((SELECT public.mp_rls_lens_projects())::uuid[])
  OR (project_id = ANY ((SELECT public.mp_rls_access_projects())::uuid[])
      AND (project_id = ANY ((SELECT public.mp_rls_dashboard_projects())::uuid[]) OR created_by = (SELECT auth.uid()))
      AND (NOT (SELECT public.mp_rls_has_designations())
           OR public.user_has_microplan_scope((SELECT auth.uid()), state, lga, ward, flhf_name, community_name, settlement_name))))
WITH CHECK (
  microplan_row_role_allowed(auth.uid(), project_id, created_by, state, lga, ward, flhf_name, community_name, settlement_name)
  AND (is_admin(auth.uid()) OR EXISTS (SELECT 1 FROM projects p WHERE p.id = microplan_entries.project_id
    AND (COALESCE(cardinality(p.scope_states), 0) = 0 OR microplan_entries.state = ANY (p.scope_states))
    AND (COALESCE(cardinality(p.scope_lgas), 0) = 0 OR microplan_entries.lga = ANY (p.scope_lgas))
    AND (COALESCE(cardinality(p.scope_wards), 0) = 0 OR microplan_entries.ward = ANY (p.scope_wards)))));

DROP POLICY IF EXISTS microplan_roles_read_entries ON public.microplan_entries;
CREATE POLICY microplan_roles_read_entries ON public.microplan_entries FOR SELECT TO authenticated USING (
  ((NOT (SELECT public.has_active_mda_lens(auth.uid()))) OR (SELECT public.is_admin(auth.uid())))
  AND ((SELECT public.mp_rls_unrestricted())
  OR project_id = ANY ((SELECT public.mp_rls_lens_projects())::uuid[])
  OR (project_id = ANY ((SELECT public.mp_rls_access_projects())::uuid[])
      AND (project_id = ANY ((SELECT public.mp_rls_dashboard_projects())::uuid[]) OR created_by = (SELECT auth.uid()))
      AND (NOT (SELECT public.mp_rls_has_designations())
           OR public.user_has_microplan_scope((SELECT auth.uid()), state, lga, ward, flhf_name, community_name, settlement_name)))));

DROP POLICY IF EXISTS "Scoped read of microplan entries" ON public.microplan_entries;
CREATE POLICY "Scoped read of microplan entries" ON public.microplan_entries FOR SELECT TO authenticated USING (
  (SELECT public.mp_rls_unrestricted())
  OR ((SELECT public.has_active_mda_lens(auth.uid())) AND mda_lens_allows_row((SELECT auth.uid()), project_id, state, lga, ward, campaign_type))
  OR ((NOT (SELECT public.has_active_mda_lens(auth.uid()))) AND (created_by = (SELECT auth.uid())
    OR EXISTS (SELECT 1 FROM user_project_assignments upa WHERE upa.user_id = (SELECT auth.uid()) AND upa.project_id = microplan_entries.project_id)
    OR (SELECT EXISTS (SELECT 1 FROM microplan_form_access mfa WHERE mfa.user_id = auth.uid()))
    OR (SELECT EXISTS (SELECT 1 FROM admin_page_access apa WHERE apa.user_id = auth.uid() AND apa.page_id = 'microplanning')))));

DROP POLICY IF EXISTS "Owner can manage microplan entries" ON public.microplan_entries;
CREATE POLICY "Owner can manage microplan entries" ON public.microplan_entries FOR ALL TO authenticated
  USING ((SELECT public.is_owner(auth.uid()))) WITH CHECK ((SELECT public.is_owner(auth.uid())));