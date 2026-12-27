DROP FUNCTION IF EXISTS public._rebuild_apply(text);
NOTIFY pgrst, 'reload schema';