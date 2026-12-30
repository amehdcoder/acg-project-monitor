CREATE OR REPLACE FUNCTION public.validate_quiz_activity_link()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE framework jsonb;
BEGIN
 IF NEW.logframe_activity_code IS NULL THEN NEW.logframe_measure := NULL; RETURN NEW; END IF;
 IF TG_OP='UPDATE' AND NEW.logframe_activity_code IS NOT DISTINCT FROM OLD.logframe_activity_code AND NEW.project_id IS NOT DISTINCT FROM OLD.project_id THEN RETURN NEW; END IF;
 IF NEW.project_id IS NULL OR length(NEW.logframe_activity_code)>150 THEN RAISE EXCEPTION 'A project and valid activity code are required'; END IF;
 SELECT data INTO framework FROM public.programme_logframes WHERE project_id=NEW.project_id;
 IF framework IS NULL THEN RAISE EXCEPTION 'Save the project framework before linking an assessment'; END IF;
 -- Any activity of the project's own logframe may carry an assessment; how it is counted follows its indicator.
 IF NOT EXISTS (
   SELECT 1
   FROM jsonb_array_elements(CASE WHEN jsonb_typeof(framework->'objectives')='array' THEN framework->'objectives' ELSE '[]'::jsonb END) o
   CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(o->'results')='array' THEN o->'results' ELSE '[]'::jsonb END) r
   CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(r->'activities')='array' THEN r->'activities' ELSE '[]'::jsonb END) a
   WHERE a->>'code'=NEW.logframe_activity_code
 ) THEN RAISE EXCEPTION 'Choose an activity that exists in this project''s logframe'; END IF;
 RETURN NEW;
END $function$;