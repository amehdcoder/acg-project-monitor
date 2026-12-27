CREATE OR REPLACE FUNCTION public._rebuild_apply(_sql text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $fn$
BEGIN
  PERFORM set_config('safeupdate.enabled', '0', true);
  EXECUTE _sql;
END
$fn$;
REVOKE ALL ON FUNCTION public._rebuild_apply(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._rebuild_apply(text) TO service_role;