DO $migration$
DECLARE
 definition text;
 old_check text := $old$public.is_admin(uid) or public.is_owner(uid)
      or public.microplan_project_access_level(uid, _project) <> 'none'
      or public.has_field_designation(uid)
      or exists (select 1 from public.user_project_assignments upa where upa.user_id = uid and upa.project_id = _project)
      or exists (select 1 from public.microplan_form_access fa where fa.user_id = uid)
      or exists (select 1 from public.admin_page_access apa where apa.user_id = uid and apa.page_id = 'microplanning')$old$;
BEGIN
 definition := pg_get_functiondef('public.microplan_existing_entries(uuid,jsonb)'::regprocedure);
 IF strpos(definition, old_check) = 0 THEN RAISE EXCEPTION 'Expected repeat-entry authorization block was not found'; END IF;
 definition := replace(definition, old_check, $new$public.is_admin(uid) or public.is_owner_or_co_owner(uid)
      or public.microplan_project_access_level(uid, _project) <> 'none'$new$);
 EXECUTE definition;
END $migration$;