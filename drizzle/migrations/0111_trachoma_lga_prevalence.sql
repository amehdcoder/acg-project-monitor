CREATE TABLE public.trachoma_lga_surveys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  state text NOT NULL,
  lga text NOT NULL,
  survey_year integer NOT NULL CHECK (survey_year BETWEEN 1990 AND 2100),
  survey_type text NOT NULL DEFAULT 'impact' CHECK (survey_type IN ('baseline','impact','surveillance','other')),
  tf_prevalence numeric(5,2) CHECK (tf_prevalence BETWEEN 0 AND 100),
  tf_ci_low numeric(5,2) CHECK (tf_ci_low BETWEEN 0 AND 100),
  tf_ci_high numeric(5,2) CHECK (tf_ci_high BETWEEN 0 AND 100),
  tt_prevalence numeric(6,3) CHECK (tt_prevalence BETWEEN 0 AND 100),
  mda_rounds_since integer CHECK (mda_rounds_since BETWEEN 0 AND 30),
  source text,
  notes text,
  created_by uuid DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT trachoma_lga_surveys_has_value CHECK (tf_prevalence IS NOT NULL OR tt_prevalence IS NOT NULL),
  CONSTRAINT trachoma_lga_surveys_unique UNIQUE (state, lga, survey_year, survey_type)
);
CREATE INDEX trachoma_lga_surveys_area_idx ON public.trachoma_lga_surveys (lower(state), lower(lga), survey_year);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.trachoma_lga_surveys TO authenticated;
GRANT ALL ON public.trachoma_lga_surveys TO service_role;
ALTER TABLE public.trachoma_lga_surveys ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in users read trachoma surveys" ON public.trachoma_lga_surveys FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins add trachoma surveys" ON public.trachoma_lga_surveys FOR INSERT TO authenticated WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY "Admins edit trachoma surveys" ON public.trachoma_lga_surveys FOR UPDATE TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY "Admins remove trachoma surveys" ON public.trachoma_lga_surveys FOR DELETE TO authenticated USING (public.is_admin(auth.uid()));