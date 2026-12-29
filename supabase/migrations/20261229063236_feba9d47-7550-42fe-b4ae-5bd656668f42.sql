CREATE TABLE public.mobile_form_pictures (
  id uuid NOT NULL PRIMARY KEY,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  entry_id uuid NOT NULL,
  image text NOT NULL CHECK (length(image) BETWEEN 8 AND 960000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX mobile_form_pictures_user_entry ON public.mobile_form_pictures (user_id, entry_id);
CREATE INDEX mobile_form_pictures_user_created ON public.mobile_form_pictures (user_id, created_at);
ALTER TABLE public.mobile_form_pictures ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mobile_form_pictures FROM PUBLIC, anon;
GRANT SELECT, INSERT, DELETE ON public.mobile_form_pictures TO authenticated;
GRANT ALL ON public.mobile_form_pictures TO service_role;
CREATE POLICY "People read their own form pictures" ON public.mobile_form_pictures FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY "People add their own form pictures" ON public.mobile_form_pictures FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY "People remove their own form pictures" ON public.mobile_form_pictures FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));