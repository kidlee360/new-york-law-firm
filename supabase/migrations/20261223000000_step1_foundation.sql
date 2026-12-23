-- STEP 1: firms, case assignments, invitations, and access rules enforced by the
-- database. Runs in one transaction: it either all applies or nothing changes.
-- Deploy the matching app code at the same time. See docs/step-1-rollout.md.
begin;

create schema if not exists private;

-- 1. Firms -------------------------------------------------------------------
create table public.firms (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);
insert into public.firms (name) values ('My Law Firm');

alter table public.profiles
  add column firm_id uuid references public.firms(id),
  add column is_active boolean not null default true,
  alter column role set default 'client';
update public.profiles set firm_id = (select id from public.firms), role = coalesce(role, 'client');
alter table public.profiles alter column role set not null;

alter table public.cases
  add column firm_id uuid references public.firms(id),
  add column created_by uuid references public.profiles(id) on delete set null,
  add column court_index_number text;
update public.cases set firm_id = (select id from public.firms);
alter table public.cases alter column firm_id set not null;

create sequence public.case_number_seq start 1001;

-- 2. Case assignments --------------------------------------------------------
create table public.case_assignments (
  case_id uuid not null references public.cases(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  assigned_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (case_id, user_id)
);

-- The old app stored the staff member who opened a case on both parties. Use that
-- as the first assignment, then free user_id for the client's own account.
insert into public.case_assignments (case_id, user_id)
select distinct p.case_id, p.user_id
from public.parties p join public.profiles pr on pr.id = p.user_id
where p.case_id is not null and pr.role <> 'client';
update public.cases c set created_by = (
  select a.user_id from public.case_assignments a where a.case_id = c.id limit 1);

update public.parties set user_id = null
where user_id in (select id from public.profiles where role <> 'client') or is_client is not true;

-- Reconnect existing client accounts, only where the email address is confirmed.
update public.parties p set user_id = u.id
from auth.users u join public.profiles pr on pr.id = u.id and pr.role = 'client'
where p.is_client and p.user_id is null
  and u.email_confirmed_at is not null and lower(trim(p.email)) = lower(u.email);

alter table public.parties add constraint parties_only_clients_have_accounts
  check (user_id is null or is_client is true);

-- 3. Internal or shared, and deadline details --------------------------------
alter table public.notes add column visibility text not null default 'internal'
  check (visibility in ('internal','shared'));
alter table public.documents add column visibility text not null default 'internal'
  check (visibility in ('internal','shared'));
alter table public.deadlines
  add column kind text not null default 'general' check (kind in ('general','service')),
  add column assigned_to uuid references public.profiles(id) on delete set null;
update public.deadlines set kind = 'service' where title = 'Service of Process (120-Day Rule)';
-- The old app could store this one day early for users in New York.
update public.deadlines d set due_date = c.date_filed + 120
from public.cases c
where c.id = d.case_id and d.kind = 'service' and d.completed is not true
  and d.due_date = c.date_filed + 119;

-- 4. Invitations and activity history ----------------------------------------
create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  firm_id uuid not null references public.firms(id),
  email text not null check (email = lower(email)),
  full_name text,
  role text not null check (role in ('admin','attorney','paralegal','client')),
  party_id uuid references public.parties(id) on delete cascade,
  invited_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  check ((role = 'client') = (party_id is not null))
);
create unique index invitations_one_open_staff on public.invitations (email)
  where accepted_at is null and party_id is null;
create unique index invitations_one_open_client on public.invitations (party_id)
  where accepted_at is null and party_id is not null;

-- No foreign key on case_id: the history must survive a deleted case.
create table public.activity_log (
  id bigint generated always as identity primary key,
  firm_id uuid not null references public.firms(id),
  case_id uuid,
  actor_id uuid,
  actor_type text not null default 'user' check (actor_type in ('user','system','ai')),
  action text not null,
  entity text not null,
  entity_id uuid,
  changed_fields text[],
  created_at timestamptz not null default now()
);

create index on public.profiles (firm_id);
create index on public.cases (firm_id, created_at desc);
create index on public.case_assignments (user_id);
create index on public.parties (case_id);
create index on public.parties (user_id);
create index on public.children (case_id);
create index on public.assets (case_id);
create index on public.expenses (case_id);
create index on public.deadlines (case_id);
create index on public.notes (case_id);
create index on public.documents (case_id);
create index on public.documents (file_path);
create index on public.activity_log (case_id, created_at desc);
create index on public.activity_log (firm_id, created_at desc);

-- 5. Who is asking? ----------------------------------------------------------
-- These skip row level security on purpose, so rules can use them without loops.
create function private.my_role() returns text
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = auth.uid() and is_active
$$;
create function private.my_firm() returns uuid
language sql stable security definer set search_path = '' as $$
  select firm_id from public.profiles where id = auth.uid() and is_active
$$;
create function private.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.my_role() in ('admin','attorney','paralegal'), false)
$$;
create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.my_role() = 'admin', false)
$$;
-- Admins: every case in their firm. Other staff: only cases assigned to them.
create function private.can_access_case(p_case uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.cases c
    where c.id = p_case and c.firm_id = private.my_firm()
      and (private.is_admin() or (private.is_staff() and exists (
        select 1 from public.case_assignments a
        where a.case_id = c.id and a.user_id = auth.uid()))))
$$;
create function private.is_case_client(p_case uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.my_role() = 'client', false) and exists (
    select 1 from public.parties p
    where p.case_id = p_case and p.user_id = auth.uid() and p.is_client)
$$;
create function private.firm_staff(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles
    where id = p_user and firm_id = private.my_firm() and is_active and role <> 'client')
$$;
create function private.path_case(p_path text) returns uuid
language sql immutable set search_path = '' as $$
  select case when split_part(p_path, '/', 1) ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    then split_part(p_path, '/', 1)::uuid end
$$;
create function private.shared_file(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.documents d
    where d.file_path = p_path and d.visibility = 'shared' and private.is_case_client(d.case_id))
$$;

-- 6. Replace every old access rule -------------------------------------------
do $$
declare r record;
begin
  for r in select tablename, policyname from pg_policies where schemaname = 'public'
    and tablename in ('profiles','cases','parties','children','assets','deadlines','notes','documents','expenses')
  loop execute format('drop policy %I on public.%I', r.policyname, r.tablename); end loop;
end $$;
drop policy if exists "Allow authenticated users to delete files" on storage.objects;
drop policy if exists "Allow authenticated users to read files" on storage.objects;
drop policy if exists "Allow authenticated users to upload files" on storage.objects;
drop policy if exists "Users can access their own case files" on storage.objects;

do $$
declare t text;
begin
  foreach t in array array['firms','profiles','cases','case_assignments','parties','children','assets',
    'expenses','deadlines','notes','documents','invitations','activity_log']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;
revoke all on sequence public.case_number_seq from anon, authenticated;

-- Which columns the app may write. Firm, account links and authorship are not here.
grant update (status, case_number, grounds, date_filed, county_filed, court_index_number,
  maintenance_guideline, child_support_guideline, custodial_income, non_custodial_income,
  children_count), delete on public.cases to authenticated;
grant update (first_name, last_name, email, phone, residency_status, address_line_1,
  address_line_2, city, state, zip_code) on public.parties to authenticated;
grant insert, update, delete on public.children, public.assets, public.expenses,
  public.deadlines to authenticated;
grant insert, update (visibility) on public.notes to authenticated;
grant insert, update (visibility, category), delete on public.documents to authenticated;
grant insert, delete on public.case_assignments to authenticated;

create policy firms_read on public.firms for select to authenticated
  using (id = (select private.my_firm()));

create policy profiles_read on public.profiles for select to authenticated
  using (id = (select auth.uid())
    or ((select private.is_staff()) and firm_id = (select private.my_firm()) and role <> 'client'));

create policy cases_read on public.cases for select to authenticated
  using (private.can_access_case(id) or private.is_case_client(id));
create policy cases_update on public.cases for update to authenticated
  using (private.can_access_case(id)) with check (private.can_access_case(id));
create policy cases_delete on public.cases for delete to authenticated
  using ((select private.is_admin()) and firm_id = (select private.my_firm()));

create policy assignments_read on public.case_assignments for select to authenticated
  using (private.can_access_case(case_id));
create policy assignments_add on public.case_assignments for insert to authenticated
  with check ((select private.is_admin()) and private.can_access_case(case_id)
    and private.firm_staff(user_id) and assigned_by = (select auth.uid()));
create policy assignments_remove on public.case_assignments for delete to authenticated
  using ((select private.is_admin()) and private.can_access_case(case_id));

create policy parties_read on public.parties for select to authenticated
  using (private.can_access_case(case_id)
    or (user_id = (select auth.uid()) and private.is_case_client(case_id)));
create policy parties_update on public.parties for update to authenticated
  using (private.can_access_case(case_id)) with check (private.can_access_case(case_id));

create policy children_staff on public.children for all to authenticated
  using (private.can_access_case(case_id)) with check (private.can_access_case(case_id));
create policy assets_staff on public.assets for all to authenticated
  using (private.can_access_case(case_id)) with check (private.can_access_case(case_id));
create policy expenses_staff on public.expenses for all to authenticated
  using (private.can_access_case(case_id)) with check (private.can_access_case(case_id));
create policy deadlines_staff on public.deadlines for all to authenticated
  using (private.can_access_case(case_id)) with check (private.can_access_case(case_id));
create policy assets_client_read on public.assets for select to authenticated
  using (private.is_case_client(case_id));
create policy expenses_client_read on public.expenses for select to authenticated
  using (private.is_case_client(case_id));
create policy deadlines_client_read on public.deadlines for select to authenticated
  using (private.is_case_client(case_id));

create policy notes_read on public.notes for select to authenticated
  using (private.can_access_case(case_id)
    or (visibility = 'shared' and private.is_case_client(case_id)));
create policy notes_add on public.notes for insert to authenticated
  with check (private.can_access_case(case_id) and user_id = (select auth.uid()));
create policy notes_share on public.notes for update to authenticated
  using (private.can_access_case(case_id)) with check (private.can_access_case(case_id));

create policy documents_read on public.documents for select to authenticated
  using (private.can_access_case(case_id)
    or (visibility = 'shared' and private.is_case_client(case_id)));
create policy documents_add on public.documents for insert to authenticated
  with check (private.can_access_case(case_id) and uploaded_by = (select auth.uid())
    and private.path_case(file_path) = case_id);
create policy documents_share on public.documents for update to authenticated
  using (private.can_access_case(case_id)) with check (private.can_access_case(case_id));
create policy documents_remove on public.documents for delete to authenticated
  using (private.can_access_case(case_id));

create policy invitations_read on public.invitations for select to authenticated
  using ((firm_id = (select private.my_firm()) and (select private.is_admin()))
    or exists (select 1 from public.parties p
      where p.id = party_id and private.can_access_case(p.case_id)));

create policy activity_read on public.activity_log for select to authenticated
  using ((firm_id = (select private.my_firm()) and (select private.is_admin()))
    or private.can_access_case(case_id));

create policy case_files_read on storage.objects for select to authenticated
  using (bucket_id = 'case-files'
    and (private.can_access_case(private.path_case(name)) or private.shared_file(name)));
create policy case_files_add on storage.objects for insert to authenticated
  with check (bucket_id = 'case-files' and private.can_access_case(private.path_case(name)));
create policy case_files_remove on storage.objects for delete to authenticated
  using (bucket_id = 'case-files' and private.can_access_case(private.path_case(name)));

-- 7. Automatic behaviour ------------------------------------------------------
-- Every new account starts as a client with no case.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, role, email)
  values (new.id, new.raw_user_meta_data->>'full_name', 'client', new.email);
  return new;
end $$;

-- An invitation takes effect only for an account the firm itself invited
-- (invited_at is set by the server, never by public sign-up) and only once the
-- person has opened the link (email_confirmed_at).
create function private.accept_invitations() returns trigger
language plpgsql security definer set search_path = '' as $$
declare inv record;
begin
  if new.invited_at is null or new.email_confirmed_at is null then return new; end if;
  for inv in
    update public.invitations set accepted_at = now()
    where email = lower(new.email) and accepted_at is null and expires_at > now()
    returning *
  loop
    update public.profiles set firm_id = inv.firm_id,
      role = case when inv.role = 'client' then role else inv.role end,
      full_name = coalesce(full_name, inv.full_name)
    where id = new.id;
    update public.parties set user_id = new.id where id = inv.party_id and is_client;
  end loop;
  return new;
end $$;
create trigger on_invitation_accepted after update of invited_at, email_confirmed_at on auth.users
  for each row execute function private.accept_invitations();

-- CPLR 306-b: keep the 120-day service deadline in step with the filing date.
create function private.sync_service_deadline() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.date_filed is not distinct from old.date_filed then return new; end if;
  if new.date_filed is null then
    delete from public.deadlines where case_id = new.id and kind = 'service' and completed is not true;
  elsif exists (select 1 from public.deadlines where case_id = new.id and kind = 'service') then
    update public.deadlines set due_date = new.date_filed + 120
    where case_id = new.id and kind = 'service' and completed is not true;
  else
    insert into public.deadlines (case_id, title, due_date, completed, kind)
    values (new.id, 'Service of Process (120-Day Rule)', new.date_filed + 120, false, 'service');
  end if;
  return new;
end $$;
create trigger cases_service_deadline after insert or update of date_filed on public.cases
  for each row execute function private.sync_service_deadline();

-- Records who changed what and which fields, but not the contents.
create function private.log_activity() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  r jsonb := coalesce(n, o);
  v_case uuid := case when tg_table_name = 'cases' then (r->>'id')::uuid else (r->>'case_id')::uuid end;
  v_firm uuid;
  v_fields text[];
begin
  if tg_op = 'UPDATE' then
    select array_agg(key order by key) into v_fields from jsonb_each(n) where value is distinct from o->key;
    if v_fields is null then return null; end if;
  end if;
  if tg_table_name = 'cases' then v_firm := (r->>'firm_id')::uuid;
  else select firm_id into v_firm from public.cases where id = v_case; end if;
  -- Rows removed along with their case are covered by the case's own entry.
  if v_firm is null then return null; end if;
  insert into public.activity_log (firm_id, case_id, actor_id, actor_type, action, entity, entity_id, changed_fields)
  values (v_firm, v_case, auth.uid(), case when auth.uid() is null then 'system' else 'user' end,
    lower(tg_op), tg_table_name, coalesce(r->>'id', r->>'user_id')::uuid, v_fields);
  return null;
end $$;
do $$
declare t text;
begin
  foreach t in array array['cases','case_assignments','parties','children','assets','expenses',
    'deadlines','notes','documents']
  loop execute format('create trigger log_activity after insert or update or delete on public.%I
    for each row execute function private.log_activity()', t); end loop;
end $$;

-- 8. Functions the app calls ---------------------------------------------------
drop function if exists public.check_for_conflict(text);
drop function if exists public.search_cases_for_user(uuid, text, text, integer, integer);

create function private.words(p text) returns text[]
language sql immutable set search_path = '' as $$
  select array_remove(regexp_split_to_array(
    trim(regexp_replace(lower(coalesce(p, '')), '[^[:alnum:]]+', ' ', 'g')), ' '), '')
$$;

-- Searches the whole firm. For cases the user can't open it says only that there
-- is a match. Matches part of a name, or the same first and last name with any
-- middle name.
create function public.check_for_conflict(search_name text)
returns table (full_name text, party_role text, was_client boolean, case_id uuid, case_number text)
language plpgsql stable security definer set search_path = '' as $$
declare q text[] := private.words(search_name);
begin
  if not private.is_staff() then raise exception 'Not allowed' using errcode = '42501'; end if;
  if length(array_to_string(q, '')) < 2 then return; end if;
  return query
  select case when a.ok then p.first_name || ' ' || p.last_name end, case when a.ok then p.role end,
    case when a.ok then p.is_client end, case when a.ok then c.id end, case when a.ok then c.case_number end
  from public.parties p
  join public.cases c on c.id = p.case_id and c.firm_id = private.my_firm()
  cross join lateral (select private.words(p.first_name || ' ' || p.last_name) as w) n
  cross join lateral (select private.can_access_case(c.id) as ok) a
  where strpos(array_to_string(n.w, ' '), array_to_string(q, ' ')) > 0
    or (cardinality(q) > 1 and cardinality(n.w) > 1
      and n.w[1] = q[1] and n.w[cardinality(n.w)] = q[cardinality(q)])
  order by a.ok desc, c.created_at desc
  limit 20;
end $$;

-- Opens a case with its parties and assets. All of it is saved, or none of it.
create function public.create_case(p jsonb) returns table (id uuid, case_number text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_id uuid; v_number text; v_party jsonb; v_side text;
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
      address_line_1, address_line_2, city, state, zip_code)
    values (v_id, case v_side when 'client' then 'plaintiff' else 'defendant' end, v_side = 'client',
      trim(v_party->>'first_name'), trim(v_party->>'last_name'), nullif(lower(trim(v_party->>'email')), ''),
      nullif(v_party->>'phone', ''), nullif(v_party->>'address_line_1', ''), nullif(v_party->>'address_line_2', ''),
      nullif(v_party->>'city', ''), nullif(v_party->>'state', ''), nullif(v_party->>'zip_code', ''));
  end loop;

  insert into public.assets (case_id, asset_type, description, estimated_value)
  select v_id, a->>'asset_type', a->>'description', coalesce((a->>'estimated_value')::numeric, 0)
  from jsonb_array_elements(coalesce(p->'assets', '[]')) a;

  if (p->>'conflict_reviewed')::boolean is true then
    insert into public.activity_log (firm_id, case_id, actor_id, action, entity, entity_id)
    values (private.my_firm(), v_id, auth.uid(), 'conflict_reviewed', 'cases', v_id);
  end if;
  return query select v_id, v_number;
end $$;

-- Runs with the caller's own access, so it only ever returns cases they may see.
create function public.search_cases(p_search text default null, p_status text default null,
  p_from int default 0, p_size int default 10)
returns table (id uuid, case_number text, status text, grounds text, client_name text,
  next_deadline_title text, next_deadline_date date, total_count bigint)
language sql stable security invoker set search_path = '' as $$
  select c.id, c.case_number, c.status, c.grounds, cl.name, d.title, d.due_date, count(*) over ()
  from public.cases c
  left join lateral (select concat_ws(' ', p.first_name, p.last_name) as name from public.parties p
    where p.case_id = c.id and p.is_client limit 1) cl on true
  left join lateral (select x.title, x.due_date from public.deadlines x
    where x.case_id = c.id and x.completed is not true order by x.due_date limit 1) d on true
  where (coalesce(p_status, '') in ('', 'all') or c.status = p_status)
    and (coalesce(trim(p_search), '') = ''
      or strpos(lower(c.case_number), lower(trim(p_search))) > 0
      or exists (select 1 from public.parties p where p.case_id = c.id
        and strpos(lower(concat_ws(' ', p.first_name, p.last_name)), lower(trim(p_search))) > 0))
  order by c.created_at desc, c.id
  limit least(greatest(p_size, 1), 100) offset greatest(p_from, 0)
$$;

create function public.dashboard_stats()
returns table (active bigint, pending_service bigint, urgent_deadlines bigint, in_discovery bigint)
language sql stable security invoker set search_path = '' as $$
  with open_cases as (select id, status from public.cases where status <> 'closed'),
  due as (select d.* from public.deadlines d join open_cases c on c.id = d.case_id where d.completed is not true)
  select (select count(*) from open_cases),
    (select count(distinct case_id) from due where kind = 'service'),
    (select count(*) from due where due_date <= (now() at time zone 'America/New_York')::date + 7),
    (select count(*) from open_cases where status = 'discovery')
$$;

create function public.invite_staff(p_email text, p_full_name text, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_email text := lower(trim(p_email));
begin
  if not private.is_admin() then raise exception 'Only an admin can invite staff' using errcode = '42501'; end if;
  if p_role not in ('admin','attorney','paralegal') then raise exception 'Unknown role' using errcode = '22023'; end if;
  if exists (select 1 from auth.users where lower(email) = v_email and email_confirmed_at is not null) then
    raise exception 'ACCOUNT_EXISTS' using errcode = 'P0001';
  end if;
  delete from public.invitations where email = v_email and accepted_at is null and party_id is null;
  insert into public.invitations (firm_id, email, full_name, role, invited_by)
  values (private.my_firm(), v_email, nullif(trim(p_full_name), ''), p_role, auth.uid());
end $$;

-- Returns 'linked' if the client already had an account, otherwise 'invited'.
create function public.invite_client(p_party uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v public.parties; v_email text; v_user uuid; v_role text;
begin
  select * into v from public.parties where id = p_party;
  if v.id is null or not private.can_access_case(v.case_id) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if v.is_client is not true then raise exception 'Only the client can be invited' using errcode = '42501'; end if;
  if v.user_id is not null then return 'linked'; end if;
  v_email := lower(trim(v.email));
  if coalesce(v_email, '') = '' then raise exception 'EMAIL_REQUIRED' using errcode = 'P0001'; end if;
  if exists (select 1 from public.parties where case_id = v.case_id and id <> v.id and lower(trim(email)) = v_email) then
    raise exception 'EMAIL_SAME_AS_SPOUSE' using errcode = 'P0001';
  end if;
  select u.id, pr.role into v_user, v_role from auth.users u join public.profiles pr on pr.id = u.id
  where lower(u.email) = v_email and u.email_confirmed_at is not null;
  if v_user is not null then
    if v_role <> 'client' then raise exception 'ACCOUNT_IS_STAFF' using errcode = 'P0001'; end if;
    update public.parties set user_id = v_user where id = v.id;
    update public.profiles set firm_id = coalesce(firm_id, private.my_firm()) where id = v_user;
    return 'linked';
  end if;
  delete from public.invitations where party_id = v.id and accepted_at is null;
  insert into public.invitations (firm_id, email, full_name, role, party_id, invited_by)
  values (private.my_firm(), v_email, concat_ws(' ', v.first_name, v.last_name), 'client', v.id, auth.uid());
  return 'invited';
end $$;

create function public.update_staff(p_user uuid, p_role text, p_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Only an admin can change staff' using errcode = '42501'; end if;
  if p_role not in ('admin','attorney','paralegal') then raise exception 'Unknown role' using errcode = '22023'; end if;
  if p_user = auth.uid() then raise exception 'OWN_ACCOUNT' using errcode = 'P0001'; end if;
  update public.profiles set role = p_role, is_active = p_active
  where id = p_user and firm_id = private.my_firm() and role <> 'client';
  if not found then raise exception 'Staff member not found' using errcode = 'P0002'; end if;
end $$;

-- Only signed-in users may call these, and each one checks the role itself.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on all functions in schema private from public;
grant usage on schema private to authenticated;
grant execute on all functions in schema private to authenticated;
revoke execute on function private.accept_invitations(), private.sync_service_deadline(),
  private.log_activity() from authenticated;
do $$
declare f regprocedure;
begin
  foreach f in array array['public.check_for_conflict(text)','public.create_case(jsonb)',
    'public.search_cases(text,text,int,int)','public.dashboard_stats()','public.invite_staff(text,text,text)',
    'public.invite_client(uuid)','public.update_staff(uuid,text,boolean)']::regprocedure[]
  loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

commit;
