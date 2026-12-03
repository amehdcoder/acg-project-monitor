CREATE OR REPLACE FUNCTION public.mp_rls_row_scope(_state text, _lga text, _ward text, _flhf text, _community text, _settlement text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT public.user_has_microplan_scope(auth.uid(), _state, _lga, _ward, _flhf, _community, _settlement) $$;
REVOKE EXECUTE ON FUNCTION public.mp_rls_row_scope(text,text,text,text,text,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.mp_rls_row_scope(text,text,text,text,text,text) TO authenticated, service_role;

DO $m$
DECLARE r record; q text;
BEGIN
  FOR r IN SELECT p.policyname AS pname, p.permissive AS perm, p.cmd AS pcmd, p.qual AS pqual, p.with_check AS pcheck FROM pg_policies p
    WHERE p.schemaname='public' AND p.tablename='microplan_entries'
      AND p.policyname IN ('microplan_roles_entry_read_guard','microplan_roles_entry_write_guard','microplan_roles_read_entries') LOOP
    q := regexp_replace(r.pqual, 'user_has_microplan_scope\(\( SELECT auth\.uid\(\) AS uid\), ', 'mp_rls_row_scope(', 'g');
    IF q = r.pqual THEN RAISE EXCEPTION 'anchor not found in %', r.pname; END IF;
    EXECUTE format('DROP POLICY %I ON public.microplan_entries', r.pname);
    EXECUTE format('CREATE POLICY %I ON public.microplan_entries AS %s FOR %s TO authenticated USING (%s)%s',
      r.pname, r.perm, r.pcmd, q, CASE WHEN r.pcheck IS NULL THEN '' ELSE format(' WITH CHECK (%s)', r.pcheck) END);
  END LOOP;
END $m$;