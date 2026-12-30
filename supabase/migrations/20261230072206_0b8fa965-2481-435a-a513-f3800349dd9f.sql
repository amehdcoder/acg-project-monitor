CREATE OR REPLACE FUNCTION public.can_use_project_media(_uid uuid, _name text, _write boolean DEFAULT false)
RETURNS boolean
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE _project uuid;
BEGIN
  IF _uid IS NULL THEN RETURN false; END IF;
  -- Answers only for the caller, an administrator or the server.
  IF auth.uid() IS NOT NULL AND auth.uid() <> _uid AND NOT public.is_admin(auth.uid()) THEN RETURN false; END IF;
  _project := split_part(_name, '/', 1)::uuid;
  RETURN public.is_project_member(_uid, _project)
    OR public.is_admin(_uid)
    OR public.is_owner_or_co_owner(_uid)
    OR (_write AND split_part(_name, '/', 2) = 'eye-reports' AND public.can_eye_report(_uid, _project));
EXCEPTION WHEN invalid_text_representation THEN RETURN false;
END $$;

REVOKE ALL ON FUNCTION public.can_use_project_media(uuid, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_use_project_media(uuid, text, boolean) TO authenticated, service_role;

DROP POLICY IF EXISTS "Project members upload beneficiary media" ON storage.objects;
CREATE POLICY "Project members upload beneficiary media" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'beneficiary-media' AND owner = (SELECT auth.uid()) AND public.can_use_project_media((SELECT auth.uid()), name, true));

DROP POLICY IF EXISTS "Project members read beneficiary media" ON storage.objects;
CREATE POLICY "Project members read beneficiary media" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'beneficiary-media' AND public.can_use_project_media((SELECT auth.uid()), name, false));

DROP POLICY IF EXISTS "Project members update own beneficiary media" ON storage.objects;
CREATE POLICY "Project members update own beneficiary media" ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'beneficiary-media' AND owner = (SELECT auth.uid()) AND public.can_use_project_media((SELECT auth.uid()), name, true))
WITH CHECK (bucket_id = 'beneficiary-media' AND owner = (SELECT auth.uid()) AND public.can_use_project_media((SELECT auth.uid()), name, true));

DROP POLICY IF EXISTS "Project members delete own beneficiary media" ON storage.objects;
CREATE POLICY "Project members delete own beneficiary media" ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'beneficiary-media' AND owner = (SELECT auth.uid()) AND public.can_use_project_media((SELECT auth.uid()), name, true));

-- Facility focal persons are held to their own facility's people; a daily report's source documents are not a
-- person's record, so the report's own rules decide them.
DROP POLICY IF EXISTS focal_media_insert_guard ON storage.objects;
CREATE POLICY focal_media_insert_guard ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated
WITH CHECK (bucket_id <> 'beneficiary-media' OR NOT public.facility_restricted_user(auth.uid()) OR split_part(name, '/', 2) = 'eye-reports' OR public.focal_media_scope(auth.uid(), name, true));

DROP POLICY IF EXISTS focal_media_read_guard ON storage.objects;
CREATE POLICY focal_media_read_guard ON storage.objects AS RESTRICTIVE FOR SELECT TO authenticated
USING (bucket_id <> 'beneficiary-media' OR NOT public.facility_restricted_user(auth.uid()) OR split_part(name, '/', 2) = 'eye-reports' OR public.focal_media_scope(auth.uid(), name));

DROP POLICY IF EXISTS focal_media_update_guard ON storage.objects;
CREATE POLICY focal_media_update_guard ON storage.objects AS RESTRICTIVE FOR UPDATE TO authenticated
USING (bucket_id <> 'beneficiary-media' OR NOT public.facility_restricted_user(auth.uid()) OR split_part(name, '/', 2) = 'eye-reports' OR public.focal_media_scope(auth.uid(), name, true))
WITH CHECK (bucket_id <> 'beneficiary-media' OR NOT public.facility_restricted_user(auth.uid()) OR split_part(name, '/', 2) = 'eye-reports' OR public.focal_media_scope(auth.uid(), name, true));

DROP POLICY IF EXISTS focal_media_delete_guard ON storage.objects;
CREATE POLICY focal_media_delete_guard ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated
USING (bucket_id <> 'beneficiary-media' OR NOT public.facility_restricted_user(auth.uid()) OR split_part(name, '/', 2) = 'eye-reports' OR public.focal_media_scope(auth.uid(), name, true));