CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  is_owner_user BOOLEAN := false;
  v_first_name TEXT; v_last_name TEXT; v_full_name TEXT;
  v_approval TEXT := 'pending';
  v_designation public.user_designation := 'data_collector';
  v_avatar TEXT;
BEGIN
  IF EXISTS (SELECT 1 FROM public.deleted_account_emails WHERE lower(email) = lower(NEW.email)) THEN
    RETURN NEW;
  END IF;
  -- Owner status requires proof of mailbox ownership (confirmed email).
  IF NEW.email_confirmed_at IS NOT NULL AND public.is_owner_email(NEW.email) THEN
    is_owner_user := true;
    v_approval := 'approved';
  END IF;
  v_first_name := COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'first_name'), ''), NULLIF(TRIM(NEW.raw_user_meta_data->>'given_name'), ''), NULL);
  v_last_name := COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'last_name'), ''), NULLIF(TRIM(NEW.raw_user_meta_data->>'family_name'), ''), NULL);
  IF v_first_name IS NULL THEN
    v_full_name := COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''), NULLIF(TRIM(NEW.raw_user_meta_data->>'name'), ''), '');
    IF v_full_name != '' THEN
      v_first_name := SPLIT_PART(v_full_name, ' ', 1);
      v_last_name := COALESCE(NULLIF(TRIM(SUBSTRING(v_full_name FROM POSITION(' ' IN v_full_name) + 1)), ''), v_last_name);
    END IF;
  END IF;
  v_first_name := COALESCE(v_first_name, '');
  v_last_name := COALESCE(v_last_name, '');
  v_avatar := COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'avatar_url'), ''), NULLIF(TRIM(NEW.raw_user_meta_data->>'picture'), ''), NULL);
  INSERT INTO public.profiles (user_id, email, first_name, last_name, is_owner, approval_status, designation, other_designation, phone_number, alternate_phone, alternate_email, state, lga, ward, avatar_url)
  VALUES (NEW.id, NEW.email, v_first_name, v_last_name, is_owner_user, v_approval, v_designation, NULL,
    NULLIF(TRIM(NEW.raw_user_meta_data->>'phone_number'), ''), NULLIF(TRIM(NEW.raw_user_meta_data->>'alternate_phone'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data->>'alternate_email'), ''), NULLIF(TRIM(NEW.raw_user_meta_data->>'state'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data->>'lga'), ''), NULLIF(TRIM(NEW.raw_user_meta_data->>'ward'), ''), v_avatar);
  IF is_owner_user THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'super_admin');
  ELSE
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user');
  END IF;
  INSERT INTO public.notifications (user_id, title, message, type, category)
  SELECT ur.user_id, '🆕 New User Registration',
         v_first_name || ' ' || v_last_name || ' (' || NEW.email || ') has registered and is pending approval.',
         'warning', 'registration'
  FROM public.user_roles ur WHERE ur.role = 'super_admin';
  RETURN NEW;
END;
$function$;

-- Promote an owner-registry account only once its email is confirmed.
CREATE OR REPLACE FUNCTION public.promote_owner_on_email_confirm()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.email_confirmed_at IS NOT NULL AND OLD.email_confirmed_at IS NULL
     AND public.is_owner_email(NEW.email) THEN
    UPDATE public.profiles SET is_owner = true, approval_status = 'approved' WHERE user_id = NEW.id;
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'super_admin') ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.promote_owner_on_email_confirm() FROM public, anon, authenticated;
DROP TRIGGER IF EXISTS on_auth_user_email_confirmed_owner ON auth.users;
CREATE TRIGGER on_auth_user_email_confirmed_owner AFTER UPDATE OF email_confirmed_at ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.promote_owner_on_email_confirm();

-- Helpers only answer for the caller themselves (or for admins / server code).
CREATE OR REPLACE FUNCTION public.can_manage_at_facility(_user_id uuid, _facility_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT (auth.uid() IS NULL OR _user_id = auth.uid() OR public.is_admin(auth.uid()))
     AND public.facility_access_level_for(_user_id, _facility_id) = 'manage'
$function$;

CREATE OR REPLACE FUNCTION public.can_manage_case(_user_id uuid, _case_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT (auth.uid() IS NULL OR _user_id = auth.uid() OR public.is_admin(auth.uid()))
     AND (public.is_admin(_user_id)
          OR EXISTS (SELECT 1 FROM public.cases c WHERE c.id = _case_id AND c.owner_id = _user_id));
$function$;

CREATE OR REPLACE FUNCTION public.can_manage_dashboards(_user_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT (auth.uid() IS NULL OR _user_id = auth.uid() OR public.is_admin(auth.uid()))
     AND (public.is_owner(_user_id)
       OR public.has_role(_user_id, 'super_admin')
       OR public.has_role(_user_id, 'systems_admin')
       OR EXISTS (SELECT 1 FROM public.profiles WHERE user_id = _user_id AND (is_owner = true OR is_co_owner = true)))
$function$;

CREATE OR REPLACE FUNCTION public.can_locate_community(_user_id uuid, _project_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT (auth.uid() IS NULL OR _user_id = auth.uid() OR public.is_admin(auth.uid()))
     AND (public.is_admin(_user_id)
       OR public.is_owner(_user_id)
       OR public.has_ces_role(_user_id, _project_id, 'community_locator'));
$function$;

-- Livelihood writes: admins or active programme team members only.
CREATE OR REPLACE FUNCTION public.is_active_programme_member(_uid uuid, _project uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.programme_team_members
                 WHERE user_id = _uid AND project_id = _project AND is_active)
$function$;
REVOKE EXECUTE ON FUNCTION public.is_active_programme_member(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_active_programme_member(uuid, uuid) TO authenticated, service_role;

ALTER POLICY "Project members create livelihood opportunities" ON public.livelihood_opportunities
  WITH CHECK (public.is_admin((SELECT auth.uid())) OR (public.is_project_member((SELECT auth.uid()), project_id)
    AND public.is_active_programme_member((SELECT auth.uid()), project_id)
    AND public.programme_action_allowed((SELECT auth.uid()), project_id, 'manage_livelihood')));
ALTER POLICY "Project members update livelihood opportunities" ON public.livelihood_opportunities
  USING (public.is_admin((SELECT auth.uid())) OR (public.is_project_member((SELECT auth.uid()), project_id)
    AND public.is_active_programme_member((SELECT auth.uid()), project_id)
    AND public.programme_action_allowed((SELECT auth.uid()), project_id, 'manage_livelihood')))
  WITH CHECK (public.is_admin((SELECT auth.uid())) OR (public.is_project_member((SELECT auth.uid()), project_id)
    AND public.is_active_programme_member((SELECT auth.uid()), project_id)
    AND public.programme_action_allowed((SELECT auth.uid()), project_id, 'manage_livelihood')));
ALTER POLICY "Project members create livelihood verifications" ON public.livelihood_verifications
  WITH CHECK (public.is_admin((SELECT auth.uid())) OR (public.is_project_member((SELECT auth.uid()), project_id)
    AND public.is_active_programme_member((SELECT auth.uid()), project_id)
    AND verifier_id = (SELECT auth.uid())));
ALTER POLICY category_verification_insert ON public.livelihood_verifications
  WITH CHECK (public.is_admin(auth.uid()) OR (public.is_active_programme_member(auth.uid(), project_id)
    AND (public.programme_action_allowed(auth.uid(), project_id, 'verify_livelihood')
      OR public.programme_action_allowed(auth.uid(), project_id, 'manage_livelihood'))));
ALTER POLICY category_verification_update ON public.livelihood_verifications
  USING (public.is_admin(auth.uid()) OR (public.is_active_programme_member(auth.uid(), project_id)
    AND (public.programme_action_allowed(auth.uid(), project_id, 'verify_livelihood')
      OR public.programme_action_allowed(auth.uid(), project_id, 'manage_livelihood'))))
  WITH CHECK (public.is_admin(auth.uid()) OR (public.is_active_programme_member(auth.uid(), project_id)
    AND (public.programme_action_allowed(auth.uid(), project_id, 'verify_livelihood')
      OR public.programme_action_allowed(auth.uid(), project_id, 'manage_livelihood'))));