-- Tables that existed in the original database but were created outside the recorded history.
-- Columns come from the generated types; access rules are reconstructed from how the app uses each table.

CREATE OR REPLACE FUNCTION public.can_manage_project_reporting(_project_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(auth.uid(), 'super_admin'::public.app_role)
      OR EXISTS (SELECT 1 FROM public.projects p WHERE p.id = _project_id AND p.created_by = auth.uid());
$$;
REVOKE EXECUTE ON FUNCTION public.can_manage_project_reporting(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_project_reporting(uuid) TO authenticated, service_role;

-- Programme Report -------------------------------------------------------
CREATE TABLE public.programme_report_officers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  granted_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, user_id)
);
CREATE INDEX programme_report_officers_user_idx ON public.programme_report_officers (user_id);
GRANT SELECT, INSERT, DELETE ON public.programme_report_officers TO authenticated;
GRANT ALL ON public.programme_report_officers TO service_role;
ALTER TABLE public.programme_report_officers ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_programme_officer(_project_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.programme_report_officers o WHERE o.project_id = _project_id AND o.user_id = auth.uid());
$$;
REVOKE EXECUTE ON FUNCTION public.is_programme_officer(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_programme_officer(uuid) TO authenticated, service_role;

CREATE POLICY "officers visible to managers and officers" ON public.programme_report_officers FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_programme_officer(project_id) OR public.can_manage_project_reporting(project_id));
CREATE POLICY "officers added by owner and super admin" ON public.programme_report_officers FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_project_reporting(project_id));
CREATE POLICY "officers removed by owner and super admin" ON public.programme_report_officers FOR DELETE TO authenticated
  USING (public.can_manage_project_reporting(project_id));

CREATE TABLE public.programme_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  period_label text NOT NULL,
  report_year integer NOT NULL DEFAULT (EXTRACT(year FROM now()))::integer,
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX programme_reports_project_idx ON public.programme_reports (project_id, created_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.programme_reports TO authenticated;
GRANT ALL ON public.programme_reports TO service_role;
ALTER TABLE public.programme_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "reports visible to officers and managers" ON public.programme_reports FOR SELECT TO authenticated
  USING (public.is_programme_officer(project_id) OR public.can_manage_project_reporting(project_id));
CREATE POLICY "reports submitted by officers and managers" ON public.programme_reports FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid() AND (public.is_programme_officer(project_id) OR public.can_manage_project_reporting(project_id)));
CREATE POLICY "reports updated by officers and managers" ON public.programme_reports FOR UPDATE TO authenticated
  USING (public.is_programme_officer(project_id) OR public.can_manage_project_reporting(project_id))
  WITH CHECK (public.is_programme_officer(project_id) OR public.can_manage_project_reporting(project_id));
CREATE POLICY "reports deleted by managers" ON public.programme_reports FOR DELETE TO authenticated
  USING (public.can_manage_project_reporting(project_id));

CREATE TABLE public.programme_report_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid NOT NULL REFERENCES public.programme_reports(id) ON DELETE CASCADE,
  indicator_code text NOT NULL,
  value numeric,
  disaggregation jsonb NOT NULL DEFAULT '{}'::jsonb,
  risk text,
  over_target_comment text
);
CREATE INDEX programme_report_entries_report_idx ON public.programme_report_entries (report_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.programme_report_entries TO authenticated;
GRANT ALL ON public.programme_report_entries TO service_role;
ALTER TABLE public.programme_report_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "entries visible with their report" ON public.programme_report_entries FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.programme_reports r WHERE r.id = programme_report_entries.report_id
    AND (public.is_programme_officer(r.project_id) OR public.can_manage_project_reporting(r.project_id))));
CREATE POLICY "entries added with their report" ON public.programme_report_entries FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.programme_reports r WHERE r.id = programme_report_entries.report_id
    AND (public.is_programme_officer(r.project_id) OR public.can_manage_project_reporting(r.project_id))));
CREATE POLICY "entries changed by managers" ON public.programme_report_entries FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.programme_reports r WHERE r.id = programme_report_entries.report_id AND public.can_manage_project_reporting(r.project_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.programme_reports r WHERE r.id = programme_report_entries.report_id AND public.can_manage_project_reporting(r.project_id)));
CREATE POLICY "entries deleted by managers" ON public.programme_report_entries FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.programme_reports r WHERE r.id = programme_report_entries.report_id AND public.can_manage_project_reporting(r.project_id)));

-- Community feedback -----------------------------------------------------
CREATE TABLE public.feedback_viewers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  granted_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, user_id)
);
CREATE INDEX feedback_viewers_user_idx ON public.feedback_viewers (user_id);
GRANT SELECT, INSERT, DELETE ON public.feedback_viewers TO authenticated;
GRANT ALL ON public.feedback_viewers TO service_role;
ALTER TABLE public.feedback_viewers ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.can_view_project_feedback(_project_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.can_manage_project_reporting(_project_id)
      OR EXISTS (SELECT 1 FROM public.feedback_viewers v WHERE v.project_id = _project_id AND v.user_id = auth.uid());
$$;
REVOKE EXECUTE ON FUNCTION public.can_view_project_feedback(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_view_project_feedback(uuid) TO authenticated, service_role;

CREATE POLICY "viewers see own grant, managers see all" ON public.feedback_viewers FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.can_manage_project_reporting(project_id));
CREATE POLICY "viewers granted by owner and super admin" ON public.feedback_viewers FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_project_reporting(project_id));
CREATE POLICY "viewers removed by owner and super admin" ON public.feedback_viewers FOR DELETE TO authenticated
  USING (public.can_manage_project_reporting(project_id));

CREATE TABLE public.project_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  reference text NOT NULL,
  category text NOT NULL,
  severity text NOT NULL DEFAULT 'routine',
  message text NOT NULL,
  community text, ward text, lga text, state text,
  is_anonymous boolean NOT NULL DEFAULT true,
  reporter_name text, reporter_phone text, reporter_email text, preferred_contact text,
  consent_given boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'new',
  resolution_note text,
  resolved_by uuid,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX project_feedback_project_idx ON public.project_feedback (project_id, created_at DESC);
-- New feedback is written only by the server (the public form's function); nobody inserts from the browser.
GRANT SELECT, UPDATE ON public.project_feedback TO authenticated;
GRANT ALL ON public.project_feedback TO service_role;
ALTER TABLE public.project_feedback ENABLE ROW LEVEL SECURITY;
CREATE POLICY "feedback visible to granted viewers" ON public.project_feedback FOR SELECT TO authenticated
  USING (public.can_view_project_feedback(project_id));
CREATE POLICY "feedback handled by granted viewers" ON public.project_feedback FOR UPDATE TO authenticated
  USING (public.can_view_project_feedback(project_id))
  WITH CHECK (public.can_view_project_feedback(project_id));

-- Household coverage surveys --------------------------------------------
CREATE TABLE public.household_coverage_surveys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  project_id uuid,
  form_id uuid,
  checklist_submission_id uuid,
  state text, lga text, ward text, flhf_name text, community_name text, settlement_name text,
  gps jsonb,
  households jsonb NOT NULL DEFAULT '[]'::jsonb,
  target_households integer NOT NULL DEFAULT 0,
  completed_households integer NOT NULL DEFAULT 0,
  shortfall_reason text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX household_coverage_surveys_project_idx ON public.household_coverage_surveys (project_id, created_at DESC);
CREATE INDEX household_coverage_surveys_user_idx ON public.household_coverage_surveys (user_id);
CREATE INDEX household_coverage_surveys_checklist_idx ON public.household_coverage_surveys (checklist_submission_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.household_coverage_surveys TO authenticated;
GRANT ALL ON public.household_coverage_surveys TO service_role;
ALTER TABLE public.household_coverage_surveys ENABLE ROW LEVEL SECURITY;
CREATE POLICY "surveys visible to collector, project and admins" ON public.household_coverage_surveys FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin(auth.uid()) OR public.is_project_member(auth.uid(), project_id));
CREATE POLICY "collectors add their own surveys" ON public.household_coverage_surveys FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());
CREATE POLICY "collectors and admins change surveys" ON public.household_coverage_surveys FOR UPDATE TO authenticated
  USING (user_id = auth.uid() OR public.is_admin(auth.uid()))
  WITH CHECK (user_id = auth.uid() OR public.is_admin(auth.uid()));
CREATE POLICY "collectors and admins delete surveys" ON public.household_coverage_surveys FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR public.is_admin(auth.uid()));
CREATE TRIGGER update_household_coverage_surveys_updated_at BEFORE UPDATE ON public.household_coverage_surveys
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- mhGAP medicines --------------------------------------------------------
CREATE TABLE public.project_mhgap_drugs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  drug_name text NOT NULL,
  drug_class text NOT NULL DEFAULT 'other',
  registered_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX project_mhgap_drugs_project_idx ON public.project_mhgap_drugs (project_id);
GRANT SELECT, INSERT, DELETE ON public.project_mhgap_drugs TO authenticated;
GRANT ALL ON public.project_mhgap_drugs TO service_role;
ALTER TABLE public.project_mhgap_drugs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "medicines visible to the project" ON public.project_mhgap_drugs FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()) OR public.is_project_member(auth.uid(), project_id) OR public.can_manage_project_reporting(project_id));
CREATE POLICY "medicines registered by the project" ON public.project_mhgap_drugs FOR INSERT TO authenticated
  WITH CHECK (public.is_admin(auth.uid()) OR public.is_project_member(auth.uid(), project_id) OR public.can_manage_project_reporting(project_id));
CREATE POLICY "medicines removed by the project" ON public.project_mhgap_drugs FOR DELETE TO authenticated
  USING (public.is_admin(auth.uid()) OR public.is_project_member(auth.uid(), project_id) OR public.can_manage_project_reporting(project_id));
