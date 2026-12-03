DO $mig$
DECLARE d text; n text;
BEGIN
  d := pg_get_functiondef('public.import_microplan_excel(uuid,jsonb)'::regprocedure);
  n := replace(d, E'     AND (privileged OR existing.created_by = uid)\n',
    E'     AND (privileged OR existing.created_by = uid)\n     AND (unrestricted OR access_level = ''dashboard'' OR existing.created_by = uid)\n');
  IF n = d THEN RAISE EXCEPTION 'import_microplan_excel guard anchor not found'; END IF;
  EXECUTE n;
END $mig$;