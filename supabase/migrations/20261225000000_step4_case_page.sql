-- STEP 4: the client can be the defendant, and deadlines follow from which side they're on.
-- Only adds things, so the app that is already live keeps working. Run this BEFORE
-- deploying the matching code. One transaction: it all applies or nothing changes.
-- It doesn't change any existing case or deadline.
begin;

alter table public.cases
  add column date_served date,
  add column service_method text check (service_method in ('in_state', 'other'));
grant update (date_served, service_method) on public.cases to authenticated;

alter table public.deadlines drop constraint deadlines_kind_check;
alter table public.deadlines add constraint deadlines_kind_check
  check (kind in ('general', 'service', 'response'));

-- Keeps the two deadlines set by law in step with the case.
--   service:  the plaintiff has 120 days from filing to serve (CPLR 306-b), so it is only
--             a deadline for this firm when its client is the plaintiff.
--   response: the defendant has 20 days if handed the papers in New York, otherwise 30
--             days from when service was complete (CPLR 320, 3012).
-- Deadlines someone has already marked complete are left alone.
create function private.sync_deadlines(p_case uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c record; v_side text; v_title text; v_due date;
begin
  select date_filed, date_served, service_method into c from public.cases where id = p_case;
  v_side := coalesce((select role from public.parties where case_id = p_case and is_client limit 1), 'plaintiff');

  if v_side = 'defendant' or c.date_filed is null then
    delete from public.deadlines where case_id = p_case and kind = 'service' and completed is not true;
  elsif exists (select 1 from public.deadlines where case_id = p_case and kind = 'service') then
    update public.deadlines set due_date = c.date_filed + 120
    where case_id = p_case and kind = 'service' and completed is not true;
  elsif c.date_served is null then
    insert into public.deadlines (case_id, title, due_date, completed, kind)
    values (p_case, 'Service of Process (120-Day Rule)', c.date_filed + 120, false, 'service');
  end if;

  v_title := case v_side when 'defendant' then 'Respond to the summons (CPLR 320)'
    else 'Defendant''s response due (CPLR 320)' end;
  v_due := c.date_served + case when c.service_method = 'other' then 30 else 20 end;
  if c.date_served is null then
    delete from public.deadlines where case_id = p_case and kind = 'response' and completed is not true;
  elsif exists (select 1 from public.deadlines where case_id = p_case and kind = 'response') then
    update public.deadlines set due_date = v_due, title = v_title
    where case_id = p_case and kind = 'response' and completed is not true;
  else
    insert into public.deadlines (case_id, title, due_date, completed, kind)
    values (p_case, v_title, v_due, false, 'response');
  end if;
end $$;

create function private.sync_case_deadlines() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (new.date_filed, new.date_served, new.service_method)
    is not distinct from (old.date_filed, old.date_served, old.service_method) then return null; end if;
  -- Recording service is what completes the deadline to serve. Clearing it reopens it.
  if (new.date_served is null) <> (old.date_served is null) then
    update public.deadlines set completed = new.date_served is not null
    where case_id = new.id and kind = 'service';
  end if;
  perform private.sync_deadlines(new.id);
  return null;
end $$;
create function private.sync_party_deadlines() returns trigger
language plpgsql security definer set search_path = '' as $$
begin perform private.sync_deadlines(new.case_id); return null; end $$;

-- A new case gets its deadlines when its client is added, once their side is known.
drop trigger cases_service_deadline on public.cases;
drop function private.sync_service_deadline();
create trigger cases_deadlines after update on public.cases
  for each row execute function private.sync_case_deadlines();
create trigger parties_deadlines after insert or update of role on public.parties
  for each row when (new.is_client) execute function private.sync_party_deadlines();
revoke execute on function private.sync_deadlines(uuid), private.sync_case_deadlines(),
  private.sync_party_deadlines() from public, authenticated;

-- Changes the client's side and the spouse's together, so there's always one of each.
create function public.set_client_role(p_case uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.can_access_case(p_case) then
    raise exception 'No access to this case' using errcode = '42501';
  end if;
  if p_role is null or p_role not in ('plaintiff', 'defendant') then
    raise exception 'The client must be the plaintiff or the defendant' using errcode = '22023';
  end if;
  update public.parties set role = case when is_client then p_role
    when p_role = 'plaintiff' then 'defendant' else 'plaintiff' end
  where case_id = p_case;
end $$;
revoke execute on function public.set_client_role(uuid, text) from public, anon;
grant execute on function public.set_client_role(uuid, text) to authenticated;

-- Same function as step 3, which also takes the client's side and when they were served.
create or replace function public.create_case(p jsonb) returns table (id uuid, case_number text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_id uuid; v_number text; v_party jsonb; v_side text; v_started_by uuid;
  v_role text := coalesce(p->>'client_role', 'plaintiff');
begin
  if not private.is_staff() or private.my_firm() is null then
    raise exception 'Only staff can open a case' using errcode = '42501';
  end if;
  if v_role not in ('plaintiff', 'defendant') then
    raise exception 'The client must be the plaintiff or the defendant' using errcode = '22023';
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
  insert into public.cases (firm_id, created_by, case_number, status, grounds, date_filed, date_served, service_method,
    maintenance_guideline, child_support_guideline, custodial_income, non_custodial_income, children_count)
  values (private.my_firm(), auth.uid(), v_number, 'intake', p->>'grounds', nullif(p->>'date_filed', '')::date,
    nullif(p->>'date_served', '')::date, nullif(p->>'service_method', ''),
    (p->>'maintenance_guideline')::numeric, (p->>'child_support_guideline')::numeric,
    (p->>'custodial_income')::numeric, (p->>'non_custodial_income')::numeric,
    coalesce((p->>'children_count')::int, 0))
  returning cases.id into v_id;

  insert into public.case_assignments (case_id, user_id, assigned_by) values (v_id, auth.uid(), auth.uid());

  foreach v_side in array array['client','spouse'] loop
    v_party := p->v_side;
    insert into public.parties (case_id, role, is_client, first_name, last_name, email, phone,
      address_line_1, address_line_2, city, state, zip_code, annual_income)
    values (v_id, case when (v_side = 'client') = (v_role = 'plaintiff') then 'plaintiff' else 'defendant' end, v_side = 'client',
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
