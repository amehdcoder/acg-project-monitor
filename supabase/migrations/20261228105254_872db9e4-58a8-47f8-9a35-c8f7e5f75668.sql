CREATE OR REPLACE FUNCTION public.can_view_checklist_dashboard(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT
    -- answers only for the caller, an administrator or the server
    (auth.uid() IS NULL OR _user_id = auth.uid() OR public.is_admin(auth.uid()))
    AND public.is_active(_user_id)
    AND (
      public.is_admin(_user_id)
      OR public.is_owner(_user_id)
      OR public.has_active_mda_lens(_user_id)
      OR EXISTS (
        SELECT 1 FROM public.user_page_access a
        WHERE a.user_id = _user_id
          AND a.page_id = 'integrated-supervisory'
          AND public.is_assignment_active(a.starts_at, a.expires_at)
      )
    );
$$;

REVOKE ALL ON FUNCTION public.can_view_checklist_dashboard(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_view_checklist_dashboard(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "Signed-in users read trachoma surveys" ON public.trachoma_lga_surveys;
CREATE POLICY "Checklist dashboard users read trachoma surveys"
  ON public.trachoma_lga_surveys
  FOR SELECT TO authenticated
  USING ((SELECT public.can_view_checklist_dashboard((SELECT auth.uid()))));