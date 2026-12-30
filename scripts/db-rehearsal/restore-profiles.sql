-- Rebuilds a profile for every account that has none, from what the database still holds.
-- Applied 2026-12-30 (774 profiles). Safe to run again: accounts that have a profile are skipped.
-- Approved: assigned to a project, approved in the audit trail, or an administrator. Otherwise pending.
-- Switched off: the latest evidence per person (refused sign-ins while switched off, logged switches) wins.
-- Left out: addresses on deleted_account_emails. Not recoverable here: quiz access and co-owner flags.
WITH ev AS (
 SELECT attempted_user_id uid, created_at at, false active FROM public.inactive_login_attempts WHERE reason='account_deactivated' AND attempted_user_id IS NOT NULL
 UNION ALL SELECT target_user_id, created_at, (details->'is_active'->>'to')::boolean FROM public.account_audit_log WHERE event_type='profile_privilege_change' AND details ? 'is_active'),
act AS (SELECT DISTINCT ON (uid) uid, active FROM ev ORDER BY uid, at DESC),
appr AS (SELECT DISTINCT uid FROM (
  SELECT user_id uid FROM public.user_project_assignments
  UNION ALL SELECT target_user_id FROM public.account_audit_log WHERE (event_type='profile_upserted' AND details->>'approval_status'='approved') OR (event_type='profile_privilege_change' AND details->'approval_status'->>'to'='approved')
  UNION ALL SELECT attempted_user_id FROM public.inactive_login_attempts WHERE metadata->>'approval_status'='approved'
  UNION ALL SELECT user_id FROM public.user_roles WHERE role IN ('super_admin','systems_admin')) x WHERE uid IS NOT NULL),
des AS (SELECT DISTINCT ON (target_user_id) target_user_id uid, coalesce(details->'designation'->>'to', details->>'designation') d FROM public.account_audit_log WHERE coalesce(details->'designation'->>'to', details->>'designation') IS NOT NULL AND target_user_id IS NOT NULL ORDER BY target_user_id, created_at DESC),
src AS (SELECT u.id, u.email, u.raw_user_meta_data m, u.created_at, u.last_sign_in_at,
  u.email LIKE 'collect+%@devices.amehnities.org' AS device,
  nullif(btrim(coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name','')),'') fn
  FROM auth.users u WHERE NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id=u.id) AND NOT EXISTS (SELECT 1 FROM public.deleted_account_emails d WHERE lower(d.email)=lower(u.email)))
INSERT INTO public.profiles (user_id, email, first_name, last_name, phone_number, alternate_phone, alternate_email, designation, other_designation, state, lga, ward, is_active, approval_status, has_seen_tour, avatar_url, created_at)
SELECT s.id, s.email,
  coalesce(nullif(btrim(s.m->>'first_name'),''), CASE WHEN s.device THEN 'Open Collection' END, split_part(s.fn,' ',1), initcap(split_part(s.email,'@',1))),
  coalesce(nullif(btrim(s.m->>'last_name'),''), CASE WHEN s.device THEN (SELECT pr.name FROM public.projects pr WHERE pr.id::text = substring(s.email from 'collect\+([0-9a-f-]{36})@')) END, nullif(btrim(substr(s.fn, length(split_part(s.fn,' ',1))+1)),''), ''),
  nullif(btrim(s.m->>'phone_number'),''), nullif(btrim(s.m->>'alternate_phone'),''), nullif(btrim(s.m->>'alternate_email'),''),
  coalesce(d.d, s.m->>'designation', 'data_collector')::public.user_designation,
  nullif(btrim(s.m->>'other_designation'),''), nullif(btrim(s.m->>'state'),''), nullif(btrim(s.m->>'lga'),''), nullif(btrim(s.m->>'ward'),''),
  coalesce(act.active, true),
  CASE WHEN a.uid IS NOT NULL OR s.device THEN 'approved' ELSE 'pending' END,
  s.last_sign_in_at IS NOT NULL,
  nullif(s.m->>'avatar_url',''),
  s.created_at
FROM src s LEFT JOIN des d ON d.uid=s.id LEFT JOIN appr a ON a.uid=s.id LEFT JOIN act ON act.uid=s.id
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO public.user_roles (user_id, role)
SELECT u.id, 'user'::public.app_role FROM auth.users u
WHERE NOT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id=u.id)
  AND NOT EXISTS (SELECT 1 FROM public.deleted_account_emails d WHERE lower(d.email)=lower(u.email));
