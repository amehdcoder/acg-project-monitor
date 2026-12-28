-- Facility staff may store and read pictures of a potential case found at a facility they record at,
-- as they already may for a beneficiary registered there.
CREATE OR REPLACE FUNCTION public.focal_media_scope(_uid uuid, _path text, _write boolean DEFAULT false)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _id uuid;
BEGIN
  _id := split_part(_path, '/', 2)::uuid;
  RETURN public.focal_beneficiary_scope(_uid, _id, _write)
    OR EXISTS (
      SELECT 1
      FROM public.mmdp_potential_cases c
      JOIN public.facility_focal_persons f ON f.facility_id = c.facility_id
      WHERE c.id = _id AND f.user_id = _uid AND f.is_active
        AND (NOT _write OR f.access_level IN ('record', 'manage'))
    );
EXCEPTION WHEN invalid_text_representation THEN RETURN false;
END $function$;

-- Names stored pictures on the record they were taken for. Only the person who created the record (or an
-- administrator) may do so, only with pictures they stored themselves under that record, and never over
-- pictures the record already has.
CREATE OR REPLACE FUNCTION public.attach_record_photos(_kind text, _record uuid, _paths text[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _uid uuid := auth.uid();
  _project uuid;
  _creator uuid;
  _path text;
  _n int := COALESCE(array_length(_paths, 1), 0);
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'You must be signed in.' USING ERRCODE = '42501'; END IF;
  IF _kind = 'beneficiary' THEN
    IF _n <> 1 THEN RAISE EXCEPTION 'A registration carries one photograph.' USING ERRCODE = '22023'; END IF;
    SELECT project_id, created_by INTO _project, _creator FROM public.beneficiaries WHERE id = _record;
  ELSIF _kind = 'casesearch' THEN
    IF _n < 1 OR _n > 2 THEN RAISE EXCEPTION 'A potential case carries one or two pictures.' USING ERRCODE = '22023'; END IF;
    SELECT project_id, created_by INTO _project, _creator FROM public.mmdp_potential_cases WHERE id = _record;
  ELSE
    RAISE EXCEPTION 'Unknown record kind.' USING ERRCODE = '22023';
  END IF;
  IF _project IS NULL THEN RAISE EXCEPTION 'Record not found.' USING ERRCODE = 'P0002'; END IF;
  IF _creator IS DISTINCT FROM _uid AND NOT public.is_admin(_uid) THEN
    RAISE EXCEPTION 'Only the person who created this record can attach its pictures.' USING ERRCODE = '42501';
  END IF;
  FOREACH _path IN ARRAY _paths LOOP
    IF _path !~ ('^' || _project::text || '/' || _record::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$') THEN
      RAISE EXCEPTION 'A picture does not belong to this record.' USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM storage.objects o
      WHERE o.bucket_id = 'beneficiary-media' AND o.name = _path AND (o.owner = _uid OR o.owner_id = _uid::text)
    ) THEN
      RAISE EXCEPTION 'A picture has not been stored yet.' USING ERRCODE = '22023';
    END IF;
  END LOOP;
  IF _kind = 'beneficiary' THEN
    UPDATE public.beneficiaries SET photo_url = _paths[1], updated_at = now()
     WHERE id = _record AND (photo_url IS NULL OR photo_url = '');
  ELSE
    UPDATE public.mmdp_potential_cases SET photos = to_jsonb(_paths), updated_at = now()
     WHERE id = _record AND (photos IS NULL OR photos = '[]'::jsonb);
  END IF;
END $function$;

REVOKE ALL ON FUNCTION public.attach_record_photos(text, uuid, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.attach_record_photos(text, uuid, text[]) TO authenticated, service_role;