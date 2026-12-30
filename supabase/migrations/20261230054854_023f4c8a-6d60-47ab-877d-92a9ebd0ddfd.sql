ALTER TABLE public.quiz_attempts ADD COLUMN IF NOT EXISTS device_key text, ADD COLUMN IF NOT EXISTS participant_name text;
DROP INDEX IF EXISTS public.idx_quiz_attempts_unique;
CREATE UNIQUE INDEX idx_quiz_attempts_unique ON public.quiz_attempts USING btree (quiz_id, user_id, attempt_type, COALESCE(device_key, ''));