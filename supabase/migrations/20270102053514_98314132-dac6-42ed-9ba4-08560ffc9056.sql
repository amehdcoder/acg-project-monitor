create extension if not exists fuzzystrmatch with schema extensions;

create or replace function public.microplan_name_key(_name text, _facility boolean default false)
returns text language sql immutable set search_path = public as $$
  select btrim(regexp_replace(
    case when _facility then
      regexp_replace(regexp_replace(regexp_replace(
        ' ' || regexp_replace(lower(coalesce(_name, '')), '[^a-z0-9]+', ' ', 'g') || ' ',
        ' (primary health ?care (centre|center|clinic)|primary health (centre|center|clinic)|p h c) ', ' phc ', 'g'),
        ' (health post|h p) ', ' hp ', 'g'),
        ' centre ', ' center ', 'g')
    else regexp_replace(lower(coalesce(_name, '')), '[^a-z0-9]+', ' ', 'g') end,
    '\s+', ' ', 'g'))
$$;

create or replace function public.microplan_campaign_key(_campaign text)
returns text language sql immutable set search_path = public as $$
  select case when lower(btrim(coalesce(_campaign, ''))) in ('', 'ntd', 'ntd_mda', 'ntd (mda)') then 'ntd' else lower(btrim(_campaign)) end
$$;

-- Two names for the same place: equal once tidied, or a small spelling difference.
-- Numbers, single letters and roman numerals ("Tudun Wada A" / "B", "Ward 1" / "2") must agree exactly.
create or replace function public.microplan_names_match(_a text, _b text, _facility boolean default false)
returns boolean language plpgsql immutable set search_path = public, extensions as $$
declare
  ka text := public.microplan_name_key(_a, _facility);
  kb text := public.microplan_name_key(_b, _facility);
  longest int;
begin
  if ka = '' or kb = '' then return false; end if;
  if ka = kb or replace(ka, ' ', '') = replace(kb, ' ', '') then return true; end if;
  if (select array_agg(t order by t) from unnest(string_to_array(ka, ' ')) t) = (select array_agg(t order by t) from unnest(string_to_array(kb, ' ')) t) then return true; end if;
  if least(length(ka), length(kb)) < 5 then return false; end if;
  if regexp_replace(ka, '[^0-9]', '', 'g') <> regexp_replace(kb, '[^0-9]', '', 'g') then return false; end if;
  if coalesce((select array_agg(t order by t) from unnest(string_to_array(ka, ' ')) t where length(t) = 1 or t ~ '^[ivx]+$'), '{}')
     <> coalesce((select array_agg(t order by t) from unnest(string_to_array(kb, ' ')) t where length(t) = 1 or t ~ '^[ivx]+$'), '{}') then return false; end if;
  longest := greatest(length(ka), length(kb));
  return levenshtein(left(ka, 200), left(kb, 200)) <= case when longest <= 8 then 1 when longest <= 14 then 2 else 3 end;
end $$;

create or replace function public.microplan_repeat_candidates(_project uuid, _year int, _campaign text, _mda text, _state text, _lga text, _flhf text, _community text, _self uuid)
returns table(id uuid, flhf_name text, community_name text, settlement_name text, created_at timestamptz, is_blank boolean, is_rollup boolean, exact_place boolean)
language sql stable security definer set search_path = public, extensions as $$
  select e.id, e.flhf_name, e.community_name, e.settlement_name, e.created_at,
    coalesce(btrim(e.settlement_name), '') = '',
    coalesce(e.extra_metadata->'ame_microplan'->>'measure_scope', '') = 'settlement_rollup',
    public.microplan_name_key(e.flhf_name, true) = public.microplan_name_key(_flhf, true) and public.microplan_name_key(e.community_name) = public.microplan_name_key(_community)
  from public.microplan_entries e
  where e.project_id = _project
    and e.year_of_microplanning = _year
    and lower(btrim(e.state)) = lower(btrim(_state))
    and lower(btrim(e.lga)) = lower(btrim(_lga))
    and public.microplan_campaign_key(e.campaign_type) = public.microplan_campaign_key(_campaign)
    and (e.mda_type is null or nullif(_mda, '') is null or e.mda_type = _mda)
    and (_self is null or e.id <> _self)
    and public.microplan_names_match(e.flhf_name, _flhf, true)
    and public.microplan_names_match(e.community_name, _community, false)
$$;

-- For each entry about to be added, the entry already on the dashboard it repeats, if any.
-- kind: 'whole' (a community recorded as a whole), 'rollup' (a community recorded by its settlements), 'settlement'.
create or replace function public.microplan_existing_entries(_project uuid, _rows jsonb)
returns table(at integer, id uuid, blocked boolean, exact boolean, flhf_name text, community_name text, settlement_name text, created_at timestamptz)
language plpgsql stable security definer set search_path = public, extensions as $$
#variable_conflict use_column
declare
  uid uuid := auth.uid();
  w record;
  v_self uuid; v_year int; v_kind text; v_sett text;
  hit record;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    if uid is null or not public.is_active(uid) then raise exception 'not allowed' using errcode = '42501'; end if;
    if not (
      public.is_admin(uid) or public.is_owner(uid)
      or public.microplan_project_access_level(uid, _project) <> 'none'
      or public.has_field_designation(uid)
      or exists (select 1 from public.user_project_assignments upa where upa.user_id = uid and upa.project_id = _project)
      or exists (select 1 from public.microplan_form_access fa where fa.user_id = uid)
      or exists (select 1 from public.admin_page_access apa where apa.user_id = uid and apa.page_id = 'microplanning')
    ) then raise exception 'not allowed' using errcode = '42501'; end if;
  end if;
  if _rows is null or jsonb_typeof(_rows) <> 'array' or jsonb_array_length(_rows) > 120 then
    raise exception 'invalid rows' using errcode = '22023';
  end if;
  for w in select (o.ord - 1)::int as at, o.v from jsonb_array_elements(_rows) with ordinality o(v, ord) loop
    v_self := case when (w.v->>'id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (w.v->>'id')::uuid end;
    v_year := case when (w.v->>'year') ~ '^[0-9]{4}$' then (w.v->>'year')::int end;
    v_kind := coalesce(w.v->>'kind', 'whole');
    v_sett := coalesce(w.v->>'settlement_name', '');
    continue when v_year is null;
    hit := null;
    if v_kind = 'settlement' then
      select c.id, false as blocked, (c.exact_place and public.microplan_name_key(c.settlement_name) = public.microplan_name_key(v_sett)) as exact, c.flhf_name, c.community_name, c.settlement_name, c.created_at
        into hit
        from public.microplan_repeat_candidates(_project, v_year, w.v->>'campaign_type', w.v->>'mda_type', w.v->>'state', w.v->>'lga', w.v->>'flhf_name', w.v->>'community_name', v_self) c
        where not c.is_blank and public.microplan_names_match(c.settlement_name, v_sett, false)
        order by 3 desc, c.created_at desc limit 1;
    elsif v_kind = 'rollup' then
      select c.id, false as blocked, c.exact_place as exact, c.flhf_name, c.community_name, c.settlement_name, c.created_at
        into hit
        from public.microplan_repeat_candidates(_project, v_year, w.v->>'campaign_type', w.v->>'mda_type', w.v->>'state', w.v->>'lga', w.v->>'flhf_name', w.v->>'community_name', v_self) c
        where c.is_blank
        order by c.exact_place desc, c.created_at desc limit 1;
    else
      -- The community itself first; then a community already recorded by its settlements, which only they can correct.
      select c.id,
          (c.is_rollup or (not c.is_blank and count(*) filter (where not c.is_blank) over () > 1)) as blocked,
          c.exact_place as exact, c.flhf_name, c.community_name, c.settlement_name, c.created_at
        into hit
        from public.microplan_repeat_candidates(_project, v_year, w.v->>'campaign_type', w.v->>'mda_type', w.v->>'state', w.v->>'lga', w.v->>'flhf_name', w.v->>'community_name', v_self) c
        order by (c.is_blank and not c.is_rollup) desc, c.is_rollup desc, c.exact_place desc, c.created_at desc limit 1;
    end if;
    if hit.id is not null then
      at := w.at; id := hit.id; blocked := hit.blocked; exact := hit.exact;
      flhf_name := hit.flhf_name; community_name := hit.community_name; settlement_name := hit.settlement_name; created_at := hit.created_at;
      return next;
    end if;
  end loop;
end $$;

-- A submission marked as a correction of an existing entry: what it filled replaces the earlier values,
-- what it left blank keeps them, and the submission itself is not kept as a second entry.
create or replace function public.microplan_apply_correction()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  target uuid;
  old_row jsonb;
  patch jsonb := '{}'::jsonb;
  previous jsonb := '{}'::jsonb;
  meta jsonb;
  trail jsonb;
  merged jsonb;
  cols text;
  k text;
  v jsonb;
  to_rollup boolean;
  skip constant text[] := array['id','project_id','created_by','created_at','updated_at','updated_by','idempotency_key','kobo_submission_id','external_ref','extra_metadata','status','catchment_boundary','is_custom_location','medicine_returns'];
  cleared constant text[] := array['settlement_name','settlement_mai_unguwa','settlement_distance_to_flhf_km','settlement_latitude','settlement_longitude','terrain_type','accessibility','security_clearance',
    'estimated_total_population','estimated_children_0_4','estimated_children_5_14','estimated_adults_15_plus','number_of_households',
    'trachoma_0_5_months','trachoma_6m_6y','trachoma_7_14y','trachoma_15_plus','trachoma_1_9_male','trachoma_1_9_female',
    'pwd_total','pwd_visual','pwd_hearing','pwd_physical','pwd_intellectual','pwd_communication','pwd_selfcare','pwd_albinism',
    'cdd_names','cdd_phone_numbers','cdd_account_name','cdd_account_number','cdd_bank','cdd_from_community'];
begin
  begin
    target := nullif(NEW.extra_metadata->'ame_correction'->>'of', '')::uuid;
  exception when others then
    target := null;
  end;
  if target is not null and target <> NEW.id then
    select to_jsonb(e) into old_row from public.microplan_entries e
      where e.id = target and e.project_id = NEW.project_id
        and lower(btrim(e.state)) = lower(btrim(NEW.state)) and lower(btrim(e.lga)) = lower(btrim(NEW.lga))
      for update;
  end if;
  -- Nothing to correct (it was removed meanwhile, or it is in another project or LGA): keep this as an ordinary entry.
  if old_row is null then
    update public.microplan_entries set extra_metadata = extra_metadata - 'ame_correction' where id = NEW.id;
    return null;
  end if;

  for k, v in select key, value from jsonb_each(to_jsonb(NEW)) loop
    continue when k = any(skip);
    continue when v is null or jsonb_typeof(v) = 'null';
    continue when jsonb_typeof(v) = 'string' and btrim(v #>> '{}') = '';
    continue when v = '[]'::jsonb or v = '{}'::jsonb;
    continue when k = 'geotagged' and v = 'false'::jsonb;
    patch := patch || jsonb_build_object(k, v);
  end loop;

  -- A community now recorded by its settlements keeps no figures of its own: its settlements carry them.
  to_rollup := coalesce(NEW.extra_metadata->'ame_microplan'->>'measure_scope', '') = 'settlement_rollup'
    and coalesce(old_row->'extra_metadata'->'ame_microplan'->>'measure_scope', '') <> 'settlement_rollup';
  if to_rollup then
    foreach k in array cleared loop
      patch := patch || jsonb_build_object(k, null);
    end loop;
    patch := patch || jsonb_build_object('cdd_details', '[]'::jsonb);
  end if;

  for k, v in select key, value from jsonb_each(patch) loop
    if (old_row->k) is distinct from v and coalesce(old_row->k, 'null'::jsonb) <> 'null'::jsonb then
      previous := previous || jsonb_build_object(k, old_row->k);
    end if;
  end loop;

  meta := coalesce(old_row->'extra_metadata', '{}'::jsonb) || (coalesce(NEW.extra_metadata, '{}'::jsonb) - 'ame_correction' - 'ame_microplan');
  if (NEW.extra_metadata ? 'ame_microplan') and (to_rollup or not (coalesce(old_row->'extra_metadata', '{}'::jsonb) ? 'ame_microplan')) then
    meta := meta || jsonb_build_object('ame_microplan', NEW.extra_metadata->'ame_microplan');
  end if;
  trail := (case when jsonb_typeof(meta->'corrections') = 'array' then meta->'corrections' else '[]'::jsonb end)
    || jsonb_build_array(jsonb_build_object('at', now(), 'by', NEW.created_by, 'collector', NEW.collector_label, 'previous', previous));
  select coalesce(jsonb_agg(s.x order by s.ord), '[]'::jsonb) into trail
    from (select t.x, t.ord from jsonb_array_elements(trail) with ordinality t(x, ord) order by t.ord desc limit 10) s;
  meta := meta || jsonb_build_object('corrections', trail);

  merged := old_row || patch || jsonb_build_object('extra_metadata', meta, 'updated_by', coalesce(to_jsonb(NEW.updated_by), to_jsonb(NEW.created_by), old_row->'updated_by'), 'updated_at', now());

  select string_agg(quote_ident(a.attname), ', ') into cols
    from pg_attribute a
    where a.attrelid = 'public.microplan_entries'::regclass and a.attnum > 0 and not a.attisdropped and a.attgenerated = '' and a.attname <> 'id';
  execute format('update public.microplan_entries t set (%1$s) = (select %1$s from jsonb_populate_record(null::public.microplan_entries, $1)) where t.id = $2', cols)
    using merged, target;
  delete from public.microplan_entries where id = NEW.id;
  return null;
end $$;

drop trigger if exists microplan_entries_apply_correction on public.microplan_entries;
create trigger microplan_entries_apply_correction
  after insert on public.microplan_entries
  for each row when (NEW.extra_metadata ? 'ame_correction')
  execute function public.microplan_apply_correction();

revoke all on function public.microplan_apply_correction() from public, anon, authenticated;
revoke all on function public.microplan_repeat_candidates(uuid, int, text, text, text, text, text, text, uuid) from public, anon, authenticated;
revoke all on function public.microplan_existing_entries(uuid, jsonb) from public, anon;
grant execute on function public.microplan_existing_entries(uuid, jsonb) to authenticated, service_role;