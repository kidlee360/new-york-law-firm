-- STEP 3: saved intake drafts, and each spouse's income.
-- Only adds things, so the app that is already live keeps working. Run this BEFORE
-- deploying the matching code. One transaction: it all applies or nothing changes.
begin;

alter table public.parties add column annual_income numeric check (annual_income >= 0);
grant update (annual_income) on public.parties to authenticated;

create table public.intake_drafts (
  id uuid primary key,
  firm_id uuid not null default private.my_firm() references public.firms(id),
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  client_name text not null default '',
  data jsonb not null check (jsonb_typeof(data) = 'object' and length(data::text) < 100000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.intake_drafts (firm_id, updated_at desc);
create index on public.intake_drafts (created_by);

create function private.touch_draft() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
create trigger intake_drafts_touch before update on public.intake_drafts
  for each row execute function private.touch_draft();

-- A draft belongs to whoever started it. Admins can also see and finish any in their firm.
alter table public.intake_drafts enable row level security;
revoke all on public.intake_drafts from anon, authenticated;
grant select, insert (id, client_name, data), update (client_name, data), delete
  on public.intake_drafts to authenticated;
create policy intake_drafts_staff on public.intake_drafts for all to authenticated
  using ((select private.is_staff()) and firm_id = (select private.my_firm())
    and (created_by = (select auth.uid()) or (select private.is_admin())))
  with check ((select private.is_staff()) and firm_id = (select private.my_firm())
    and (created_by = (select auth.uid()) or (select private.is_admin())));

-- Same function as step 1, which also saves children and incomes, and closes the
-- draft the case came from. All of it is saved, or none of it. Calls from the step 1
-- app still work, because everything new is optional.
create or replace function public.create_case(p jsonb) returns table (id uuid, case_number text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_id uuid; v_number text; v_party jsonb; v_side text; v_started_by uuid;
begin
  if not private.is_staff() or private.my_firm() is null then
    raise exception 'Only staff can open a case' using errcode = '42501';
  end if;
  foreach v_side in array array['client','spouse'] loop
    v_party := p->v_side;
    if coalesce(trim(v_party->>'first_name'), '') = '' or coalesce(trim(v_party->>'last_name'), '') = '' then
      raise exception 'First and last names are required for both parties' using errcode = '22023';
    end if;
    if exists (select 1 from public.check_for_conflict(concat_ws(' ', v_party->>'first_name', v_party->>'last_name'))) then
      if (p->>'conflict_reviewed')::boolean is not true then
        raise exception 'CONFLICT_REVIEW_REQUIRED' using errcode = 'P0001';
      elsif private.my_role() = 'paralegal' then
        raise exception 'CONFLICT_NEEDS_ATTORNEY' using errcode = 'P0001';
      end if;
    end if;
  end loop;

  v_number := 'MAT-' || to_char(now() at time zone 'America/New_York', 'YYYY') || '-'
    || nextval('public.case_number_seq');
  insert into public.cases (firm_id, created_by, case_number, status, grounds, date_filed,
    maintenance_guideline, child_support_guideline, custodial_income, non_custodial_income, children_count)
  values (private.my_firm(), auth.uid(), v_number, 'intake', p->>'grounds', nullif(p->>'date_filed', '')::date,
    (p->>'maintenance_guideline')::numeric, (p->>'child_support_guideline')::numeric,
    (p->>'custodial_income')::numeric, (p->>'non_custodial_income')::numeric,
    coalesce((p->>'children_count')::int, 0))
  returning cases.id into v_id;

  insert into public.case_assignments (case_id, user_id, assigned_by) values (v_id, auth.uid(), auth.uid());

  foreach v_side in array array['client','spouse'] loop
    v_party := p->v_side;
    insert into public.parties (case_id, role, is_client, first_name, last_name, email, phone,
      address_line_1, address_line_2, city, state, zip_code, annual_income)
    values (v_id, case v_side when 'client' then 'plaintiff' else 'defendant' end, v_side = 'client',
      trim(v_party->>'first_name'), trim(v_party->>'last_name'), nullif(lower(trim(v_party->>'email')), ''),
      nullif(v_party->>'phone', ''), nullif(v_party->>'address_line_1', ''), nullif(v_party->>'address_line_2', ''),
      nullif(v_party->>'city', ''), nullif(v_party->>'state', ''), nullif(v_party->>'zip_code', ''),
      (v_party->>'annual_income')::numeric);
  end loop;

  insert into public.assets (case_id, asset_type, description, estimated_value)
  select v_id, a->>'asset_type', a->>'description', coalesce((a->>'estimated_value')::numeric, 0)
  from jsonb_array_elements(coalesce(p->'assets', '[]')) a;

  insert into public.children (case_id, full_name, dob, current_custody_status, child_support_subject)
  select v_id, trim(c->>'full_name'), (c->>'dob')::date, c->>'lives_with', coalesce((c->>'child_support_subject')::boolean, true)
  from jsonb_array_elements(coalesce(p->'children', '[]')) c;

  -- Whoever started the draft stays on the case when an admin finishes it.
  delete from public.intake_drafts d
  where d.id = (p->>'draft_id')::uuid and d.firm_id = private.my_firm()
    and (d.created_by = auth.uid() or private.is_admin())
  returning d.created_by into v_started_by;
  if v_started_by is not null and private.firm_staff(v_started_by) then
    insert into public.case_assignments (case_id, user_id, assigned_by)
    values (v_id, v_started_by, auth.uid()) on conflict do nothing;
  end if;

  if (p->>'conflict_reviewed')::boolean is true then
    insert into public.activity_log (firm_id, case_id, actor_id, action, entity, entity_id)
    values (private.my_firm(), v_id, auth.uid(), 'conflict_reviewed', 'cases', v_id);
  end if;
  return query select v_id, v_number;
end $$;

commit;
