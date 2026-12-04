DO $$
DECLARE v_definition text;
BEGIN
  SELECT pg_get_functiondef('public.save_quiz_kobo_config(jsonb)'::regprocedure) INTO v_definition;
  v_definition := replace(v_definition, 'v_has_token boolean;', 'v_has_token boolean; v_existing_token text;');
  v_definition := replace(v_definition, 'SELECT server_url, has_api_token INTO v_existing_server, v_has_token', 'SELECT server_url, has_api_token, api_token INTO v_existing_server, v_has_token, v_existing_token');
  v_definition := replace(v_definition, 'p_config->>''form_title'', v_token, p_config->>''sync_mode''', 'p_config->>''form_title'', coalesce(v_token, v_existing_token), p_config->>''sync_mode''');
  EXECUTE v_definition;
END $$;