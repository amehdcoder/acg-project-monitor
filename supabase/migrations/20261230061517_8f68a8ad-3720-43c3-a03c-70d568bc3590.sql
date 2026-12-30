REVOKE ALL ON FUNCTION public.can_view_training_indicators(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.can_view_training_indicators(uuid) TO service_role;