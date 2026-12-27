CREATE OR REPLACE FUNCTION public.is_project_member(_user_id uuid, _project_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _project_id IS NOT NULL
    AND (_user_id = auth.uid() OR auth.role() = 'service_role')
    AND EXISTS (
      SELECT 1 FROM public.user_project_assignments
      WHERE user_id = _user_id AND project_id = _project_id
    );
$$;
REVOKE EXECUTE ON FUNCTION public.is_project_member(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_project_member(uuid, uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "CES surveys: authenticated read" ON public.ces_surveys;
CREATE POLICY "Read CES surveys" ON public.ces_surveys
  FOR SELECT TO authenticated
  USING (created_by = auth.uid() OR public.is_admin(auth.uid()) OR public.is_project_member(auth.uid(), project_id));

DROP POLICY IF EXISTS "Authenticated can view CES sessions" ON public.ces_capture_sessions;
CREATE POLICY "Read CES capture sessions" ON public.ces_capture_sessions
  FOR SELECT TO authenticated
  USING (created_by = auth.uid() OR public.is_admin(auth.uid()) OR public.is_project_member(auth.uid(), project_id));

DROP POLICY IF EXISTS "CES visits: authenticated read" ON public.ces_household_visits;
CREATE POLICY "Read CES household visits" ON public.ces_household_visits
  FOR SELECT TO authenticated
  USING (
    created_by = auth.uid() OR public.is_admin(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.ces_surveys s
      WHERE s.id = ces_household_visits.survey_id
        AND (s.created_by = auth.uid() OR public.is_project_member(auth.uid(), s.project_id))
    )
  );

DROP POLICY IF EXISTS "CES segments: authenticated read" ON public.ces_segments;
CREATE POLICY "Read CES segments" ON public.ces_segments
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.ces_surveys s
      WHERE s.id = ces_segments.survey_id
        AND (s.created_by = auth.uid() OR public.is_admin(auth.uid()) OR public.is_project_member(auth.uid(), s.project_id))
    )
  );

DROP POLICY IF EXISTS "Authenticated can update CES households" ON public.ces_households;
CREATE POLICY "Creator or admin can update CES households" ON public.ces_households
  FOR UPDATE TO authenticated
  USING (auth.uid() = created_by OR public.is_admin(auth.uid()))
  WITH CHECK (auth.uid() = created_by OR public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "Authenticated can insert CES keyframes" ON public.ces_keyframes;
CREATE POLICY "Session owner or admin can insert CES keyframes" ON public.ces_keyframes
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.ces_capture_sessions s
      WHERE s.id = ces_keyframes.session_id
        AND (s.created_by = auth.uid() OR public.is_admin(auth.uid()))
    )
  );

DROP POLICY IF EXISTS "Authenticated users can view submission versions" ON public.submission_versions;
CREATE POLICY "Submission owner or admin can view submission versions" ON public.submission_versions
  FOR SELECT TO authenticated
  USING (
    public.is_admin(auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.form_submissions s
      WHERE s.id = submission_versions.submission_id AND s.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Anyone authenticated can view likes" ON public.forum_likes;
CREATE POLICY "Users can view their own likes" ON public.forum_likes
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Anyone authenticated can view relays" ON public.mesh_sync_relays;
CREATE POLICY "Read mesh sync relays" ON public.mesh_sync_relays
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "Authenticated read medicine allocations" ON public.microplan_medicine_allocations;
CREATE POLICY "Read medicine allocations" ON public.microplan_medicine_allocations
  FOR SELECT TO authenticated
  USING (created_by = auth.uid() OR public.is_admin(auth.uid()) OR public.is_project_member(auth.uid(), project_id));

DROP POLICY IF EXISTS "Authenticated users can upload chat attachments" ON storage.objects;
CREATE POLICY "Authenticated users can upload chat attachments" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'chat-attachments'
    AND (storage.foldername(name))[1] = (auth.uid())::text
  );

DROP POLICY IF EXISTS "Authenticated group members can view chat attachments" ON storage.objects;
CREATE POLICY "Chat attachment access scoped to group members" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'chat-attachments'
    AND (
      (auth.uid())::text = (storage.foldername(name))[1]
      OR public.is_admin(auth.uid())
      OR EXISTS (
        SELECT 1
        FROM public.chat_messages m
        JOIN public.chat_group_members gm ON gm.chat_group_id = m.chat_group_id
        WHERE gm.user_id = auth.uid()
          AND m.attachment_url IS NOT NULL
          AND m.attachment_url LIKE '%' || storage.objects.name
      )
    )
  );

DROP POLICY IF EXISTS "Authenticated can view CES capture files" ON storage.objects;
CREATE POLICY "Owner or admins view CES capture files" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'ces-captures'
    AND (
      (auth.uid())::text = (storage.foldername(name))[1]
      OR public.is_admin(auth.uid())
    )
  );