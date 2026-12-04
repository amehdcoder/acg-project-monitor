CREATE OR REPLACE FUNCTION public.save_quiz_kobo_config(p_config jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_quiz uuid;
  v_id uuid;
  v_server text;
  v_uid text;
  v_token text;
  v_existing_server text;
  v_has_token boolean;
BEGIN
  IF v_user IS NULL OR NOT (public.is_admin(v_user) OR public.is_owner_level(v_user)) THEN
    RAISE EXCEPTION 'Not authorized to manage Kobo quizzes' USING ERRCODE = '42501';
  END IF;
  IF jsonb_typeof(p_config) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Invalid Kobo settings' USING ERRCODE = '22023';
  END IF;
  v_quiz := (p_config->>'quiz_id')::uuid;
  -- Lock the parent so concurrent saves retain a consistent connection/token pair.
  PERFORM 1 FROM public.quizzes WHERE id = v_quiz FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Quiz not found' USING ERRCODE = '22023';
  END IF;
  v_server := rtrim(btrim(p_config->>'server_url'), '/');
  v_uid := nullif(btrim(p_config->>'form_uid'), '');
  v_token := nullif(btrim(p_config->>'api_token'), '');
  IF v_server IS NULL OR v_server !~ '^https://[^/[:space:]]+' OR v_uid IS NULL THEN
    RAISE EXCEPTION 'A valid HTTPS Kobo server and form UID are required' USING ERRCODE = '22023';
  END IF;
  IF coalesce(p_config->>'sync_mode', '') NOT IN ('webhook', 'pull', 'both')
    OR jsonb_typeof(p_config->'question_config') IS DISTINCT FROM 'array'
    OR jsonb_typeof(p_config->'identity_fields') IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Invalid sync mode, questions or participant fields' USING ERRCODE = '22023';
  END IF;
  SELECT server_url, has_api_token INTO v_existing_server, v_has_token
    FROM public.quiz_kobo_configs WHERE quiz_id = v_quiz;
  IF v_token IS NULL AND NOT coalesce(v_has_token, false) THEN
    RAISE EXCEPTION 'A Kobo API token is required for this connection' USING ERRCODE = '22023';
  END IF;
  IF v_token IS NULL AND v_existing_server IS DISTINCT FROM v_server THEN
    RAISE EXCEPTION 'Enter a new API token when changing the Kobo server' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.quiz_kobo_configs
    (quiz_id, server_url, form_uid, form_title, api_token, sync_mode, question_config, identity_fields, created_by)
  VALUES
    (v_quiz, v_server, v_uid, p_config->>'form_title', v_token, p_config->>'sync_mode', p_config->'question_config', p_config->'identity_fields', v_user)
  ON CONFLICT (quiz_id) DO UPDATE SET
    server_url = EXCLUDED.server_url,
    form_uid = EXCLUDED.form_uid,
    form_title = EXCLUDED.form_title,
    api_token = coalesce(v_token, quiz_kobo_configs.api_token),
    sync_mode = EXCLUDED.sync_mode,
    question_config = EXCLUDED.question_config,
    identity_fields = EXCLUDED.identity_fields
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.save_quiz_kobo_config(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_quiz_kobo_config(jsonb) TO authenticated, service_role;