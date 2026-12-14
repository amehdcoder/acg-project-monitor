CREATE OR REPLACE FUNCTION public.accept_beneficiary_referral(_referral_id uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  r public.beneficiary_referrals%ROWTYPE;
  _uid uuid := (SELECT auth.uid());
  _old_facility uuid;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'You must be signed in.'; END IF;
  SELECT * INTO r FROM public.beneficiary_referrals WHERE id = _referral_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Referral not found.'; END IF;
  IF r.to_facility_id IS NULL THEN RAISE EXCEPTION 'This referral has no receiving facility.'; END IF;
  IF NOT (
    COALESCE(public.can_record_at_facility(_uid, r.to_facility_id), false)
    OR COALESCE(public.can_manage_at_facility(_uid, r.to_facility_id), false)
    OR COALESCE(public.is_admin(_uid), false)
  ) THEN
    RAISE EXCEPTION 'You are not allowed to accept referrals at this facility.';
  END IF;
  SELECT facility_id INTO _old_facility FROM public.beneficiaries WHERE id = r.beneficiary_id;
  UPDATE public.beneficiary_referrals
     SET status = 'accepted', accepted_at = now(), accepted_by = _uid, transferred_at = now(),
         from_facility_id = COALESCE(from_facility_id, _old_facility), updated_at = now()
   WHERE id = _referral_id;
  UPDATE public.beneficiaries SET facility_id = r.to_facility_id, updated_at = now() WHERE id = r.beneficiary_id;
  INSERT INTO public.beneficiary_audit (beneficiary_id, project_id, action, field_name, old_value, new_value, actor_id)
  VALUES (r.beneficiary_id, r.project_id, 'referral_accepted', 'facility_id', _old_facility::text, r.to_facility_id::text, _uid);
END;
$function$;

CREATE OR REPLACE FUNCTION public.ensure_ces_field_roles(_project_id uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  -- Field-work roles are assigned by owners/administrators only; callers can
  -- no longer grant themselves roles.
  RETURN;
END;
$function$;

CREATE OR REPLACE FUNCTION public.save_graduation_gate(_beneficiary uuid, _gate jsonb)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE b public.beneficiaries; uid uuid := auth.uid(); st text := _gate->>'status';
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Sign in to save a Graduation decision'; END IF;
 SELECT * INTO b FROM public.beneficiaries WHERE id=_beneficiary FOR UPDATE;
 IF b.id IS NULL THEN RAISE EXCEPTION 'Beneficiary not found'; END IF;
 IF NOT (public.is_admin(uid) OR (public.is_project_member(uid,b.project_id) AND NOT public.facility_restricted_user(uid)
 AND public.beneficiary_in_user_scope(uid,b.id,b.project_id,b.created_by)
 AND (public.programme_action_allowed(uid,b.project_id,'assess_livelihood') OR public.programme_action_allowed(uid,b.project_id,'verify_livelihood') OR public.programme_action_allowed(uid,b.project_id,'manage_livelihood')))) THEN RAISE EXCEPTION 'You do not have permission to update this Graduation pathway'; END IF;
 IF st IS NULL OR st NOT IN ('mapped','verified','selected','not_selected') THEN RAISE EXCEPTION 'Invalid Graduation status'; END IF;
 IF st IN ('selected','not_selected') AND NOT (public.is_admin(uid) OR COALESCE(public.programme_action_allowed(uid,b.project_id,'manage_livelihood'),false)) THEN
   RAISE EXCEPTION 'Only livelihood managers can make a selection decision';
 END IF;
 UPDATE public.beneficiaries SET profile=COALESCE(profile,'{}'::jsonb) || jsonb_build_object('graduation',_gate || jsonb_build_object('updated_by',uid)),updated_at=now() WHERE id=b.id;
 RETURN b.id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.guard_livelihood_selection_decision()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN RETURN NEW; END IF;
  IF NEW.decision IN ('selected','not_selected')
     AND (TG_OP = 'INSERT' OR NEW.decision IS DISTINCT FROM OLD.decision)
     AND NOT (public.is_admin(uid) OR COALESCE(public.programme_action_allowed(uid, NEW.project_id, 'manage_livelihood'), false)) THEN
    RAISE EXCEPTION 'Only livelihood managers can make a selection decision';
  END IF;
  RETURN NEW;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.guard_livelihood_selection_decision() FROM public, anon, authenticated;

DROP TRIGGER IF EXISTS guard_livelihood_selection_decision ON public.livelihood_assessments;
CREATE TRIGGER guard_livelihood_selection_decision BEFORE INSERT OR UPDATE OF decision ON public.livelihood_assessments
FOR EACH ROW EXECUTE FUNCTION public.guard_livelihood_selection_decision();