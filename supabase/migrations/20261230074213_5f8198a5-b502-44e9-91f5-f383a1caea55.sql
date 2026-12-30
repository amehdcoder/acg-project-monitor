DROP POLICY IF EXISTS focal_media_read_guard ON storage.objects;
CREATE POLICY focal_media_read_guard ON storage.objects AS RESTRICTIVE FOR SELECT TO authenticated
USING (
  bucket_id <> 'beneficiary-media'
  OR NOT public.facility_restricted_user(auth.uid())
  OR (split_part(name, '/', 2) = 'eye-reports' AND owner = auth.uid())
  OR public.focal_media_scope(auth.uid(), name)
);