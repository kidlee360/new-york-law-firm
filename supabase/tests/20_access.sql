-- Each check stops the run with a message if the rule doesn't hold.
create schema t;
grant usage, create on schema t to authenticated, anon;
create function t.be(n int) returns void language sql as $$ select set_config('test.uid', '00000000-0000-0000-0000-00000000000' || n, false) $$;
create function t.is(label text, got text, want text) returns void language plpgsql as $$
begin if got is distinct from want then raise exception 'FAIL %: got %, wanted %', label, got, want; end if; raise notice 'ok - %', label; end $$;
create function t.rows(q text) returns text language plpgsql as $$
declare n bigint; begin execute q; get diagnostics n = row_count; return n::text; end $$;
create function t.denied(label text, q text, like_msg text default '%') returns void language plpgsql as $$
begin
  begin execute q; exception when others then
    if sqlerrm not ilike like_msg then raise exception 'FAIL %: wrong error: %', label, sqlerrm; end if;
    raise notice 'ok - % (%)', label, sqlerrm; return; end;
  raise exception 'FAIL %: was allowed', label;
end $$;
\set c1 '''c0000000-0000-0000-0000-000000000001'''
\set c2 '''c0000000-0000-0000-0000-000000000002'''

-- Upgrade of existing data
select t.is('creator becomes first assignee', (select string_agg(right(case_id::text,1) || '>' || right(user_id::text,1), ',' order by case_id) from public.case_assignments), '1>2,2>1');
select t.is('confirmed client account linked, spouse and unconfirmed not', (select string_agg(first_name || ':' || coalesce(right(user_id::text,1),'-'), ',' order by first_name) from public.parties), 'Ann:4,Robert:-,Uma:-,Zed:-');
select t.is('off-by-one deadline corrected', (select due_date::text from public.deadlines), '2026-05-10');
select t.is('existing notes and documents start internal', (select count(*)::text from (select visibility from public.notes union all select visibility from public.documents) x where visibility <> 'internal'), '0');
update public.documents set visibility = 'shared' where file_name = 'shared.pdf';

set role authenticated;
-- Attorney: only assigned cases
select t.be(2);
select t.is('attorney sees only assigned case', (select string_agg(case_number, ',') from public.cases), 'MAT-111111');
select t.is('attorney cannot read other parties', (select count(*)::text from public.parties where case_id = :c2), '0');
select t.is('attorney cannot edit unassigned case', t.rows(format('update public.cases set status = ''trial'' where id = %L', :c2)), '0');
select t.is('attorney cannot delete a case', t.rows('delete from public.cases'), '0');
select t.denied('attorney cannot assign people', format('insert into public.case_assignments (case_id, user_id, assigned_by) values (%L, auth.uid(), auth.uid())', :c2));
select t.denied('nobody can change their own role', 'update public.profiles set role = ''admin''');
select t.denied('nobody can move a case to another firm', 'update public.cases set firm_id = gen_random_uuid()');
select t.denied('nobody can link an account to a party directly', 'update public.parties set user_id = auth.uid()');
select t.denied('cannot move an asset into an unassigned case', format('insert into public.assets (case_id, asset_type) values (%L, ''other'')', :c2));
select t.denied('cannot post a note as someone else', format('insert into public.notes (case_id, content, user_id) values (%L, ''x'', ''00000000-0000-0000-0000-000000000001'')', :c1));
select t.denied('cannot file a document under another case path', format('insert into public.documents (case_id, file_path, file_name, uploaded_by) values (%L, ''c0000000-0000-0000-0000-000000000002/x.pdf'', ''x'', auth.uid())', :c1));
select t.denied('cannot upload into an unassigned case folder', 'insert into storage.objects (bucket_id, name) values (''case-files'', ''c0000000-0000-0000-0000-000000000002/x.pdf'')');
select t.denied('cannot upload to a junk path', 'insert into storage.objects (bucket_id, name) values (''case-files'', ''junk/x.pdf'')');
select t.is('conflict: full name matches', (select full_name from public.check_for_conflict('Robert  spouse')), 'Robert Spouse');
select t.is('conflict: middle name still matches', (select full_name from public.check_for_conflict('Robert A. Spouse')), 'Robert Spouse');
select t.is('conflict: hidden case gives a match but no details', (select count(*) || '/' || count(full_name) || '/' || count(case_id) || '/' || count(case_number) from public.check_for_conflict('Zed Other')), '1/0/0/0');
select t.is('conflict: wildcard is not a match-all', (select count(*)::text from public.check_for_conflict('%%')), '0');
select t.denied('attorney cannot invite staff', 'select public.invite_staff(''x@t.io'', ''X'', ''admin'')', '%admin%');
select t.denied('attorney cannot invite client on unassigned case', 'select public.invite_client((select id from public.parties limit 1 offset 99))', '%allowed%');
select t.denied('spouse can never be invited', 'select public.invite_client((select id from public.parties where not is_client))', '%Only the client%');

-- Paralegal: same rules, and can open cases
select t.be(3);
select t.is('unassigned paralegal sees nothing', (select count(*)::text from public.cases), '0');
create temp table new_case as select * from public.create_case('{"grounds":"170.7","date_filed":"","client":{"first_name":"New","last_name":"Person"},"spouse":{"first_name":"Old","last_name":"Person"},"assets":[{"asset_type":"vehicle","description":"Car","estimated_value":5}]}');
select t.is('paralegal can open a case with no filing date', (select count(*)::text from public.cases c join new_case n on n.id = c.id), '1');
select t.is('no filing date means no deadline', (select count(*)::text from public.deadlines), '0');
select t.is('parties and assets saved', (select (select count(*) from public.parties) || '/' || (select count(*) from public.assets)), '2/1');
update public.cases set date_filed = '2026-01-10';
select t.is('filing date creates the service deadline', (select due_date::text from public.deadlines), '2026-05-10');
update public.cases set date_filed = '2026-02-10';
select t.is('changing it moves the deadline', (select string_agg(due_date::text, ',') from public.deadlines), '2026-06-10');
select t.denied('conflict must be reviewed', $q$select public.create_case('{"grounds":"170.7","client":{"first_name":"A","last_name":"B"},"spouse":{"first_name":"Robert","last_name":"Spouse"}}')$q$, 'CONFLICT_REVIEW_REQUIRED');
select t.denied('paralegal cannot clear a conflict', $q$select public.create_case('{"conflict_reviewed":true,"grounds":"170.7","client":{"first_name":"A","last_name":"B"},"spouse":{"first_name":"Robert","last_name":"Spouse"}}')$q$, 'CONFLICT_NEEDS_ATTORNEY');
select t.denied('failed case leaves nothing behind', $q$select public.create_case('{"grounds":"170.7","date_filed":"nonsense","client":{"first_name":"Half","last_name":"Saved"},"spouse":{"first_name":"Q","last_name":"R"}}')$q$);
select t.is('... confirmed', (select count(*)::text from public.parties where first_name = 'Half'), '0');

-- Client: own case, shared items only
select t.be(4);
select t.is('client sees own case', (select string_agg(case_number, ',') from public.cases), 'MAT-111111');
select t.is('client sees no internal notes', (select count(*)::text from public.notes), '0');
select t.is('client sees shared documents only', (select string_agg(file_name, ',') from public.documents), 'shared.pdf');
select t.is('client can open shared files only', (select string_agg(name, ',') from storage.objects), 'c0000000-0000-0000-0000-000000000001/shared.pdf');
select t.is('client sees only their own party record', (select string_agg(first_name, ',') from public.parties), 'Ann');
select t.is('client cannot edit the case', t.rows('update public.cases set status = ''closed'''), '0');
select t.denied('client cannot run conflict checks', 'select * from public.check_for_conflict(''Robert'')', '%allowed%');
select t.denied('client cannot open a case', 'select public.create_case(''{}'')', '%staff%');
select t.is('client sees no staff, history or invitations', (select (select count(*) from public.profiles) || '/' || (select count(*) from public.activity_log) || '/' || (select count(*) from public.invitations)), '1/0/0');

-- Opposing spouse with an account
select t.be(5);
select t.is('spouse sees nothing at all', (select (select count(*) from public.cases) || '/' || (select count(*) from public.parties) || '/' || (select count(*) from public.notes) || '/' || (select count(*) from public.documents) || '/' || (select count(*) from storage.objects)), '0/0/0/0/0');

-- Admin
select t.be(1);
select t.is('admin sees every case', (select count(*)::text from public.cases), '3');
select t.is('search by full client name', (select case_number from public.search_cases('ann client')), 'MAT-111111');
select t.is('search reports the full total', (select total_count::text from public.search_cases(null, null, 0, 1)), '3');
select t.is('stats count open cases and service', (select active || '/' || pending_service from public.dashboard_stats()), '3/2');
insert into public.case_assignments (case_id, user_id, assigned_by) values (:c2, '00000000-0000-0000-0000-000000000002', auth.uid());
select t.denied('admin cannot assign a client account to a case', format('insert into public.case_assignments (case_id, user_id, assigned_by) values (%L, ''00000000-0000-0000-0000-000000000004'', auth.uid())', :c2));
select t.be(2); select t.is('assigned attorney now sees both', (select count(*)::text from public.cases), '2');
select t.be(1); delete from public.case_assignments where case_id = :c2 and user_id = '00000000-0000-0000-0000-000000000002';
select t.be(2); select t.is('and loses it when removed', (select count(*)::text from public.cases), '1');
select t.be(1);
select t.denied('admin cannot lock themselves out', 'select public.update_staff(auth.uid(), ''paralegal'', true)', 'OWN_ACCOUNT');
select public.update_staff('00000000-0000-0000-0000-000000000002', 'attorney', false);
select t.be(2); select t.is('deactivated staff see nothing', (select count(*)::text from public.cases), '0');
select t.be(1); select public.update_staff('00000000-0000-0000-0000-000000000002', 'attorney', true);

-- Invitations
select public.invite_staff('New.Hire@t.io', 'New Hire', 'attorney');
select t.denied('existing accounts cannot be turned into staff', 'select public.invite_staff(''spouse@t.io'', ''S'', ''admin'')', 'ACCOUNT_EXISTS');
select t.is('client invitation created', public.invite_client((select id from public.parties where first_name = 'Uma')), 'invited');
reset role;
insert into auth.users (id, email, email_confirmed_at) values ('00000000-0000-0000-0000-000000000007', 'new.hire@t.io', now());
select t.is('public sign-up with an invited email gets no access', (select role || '/' || coalesce(firm_id::text, 'none') from public.profiles where email = 'new.hire@t.io'), 'client/none');
insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000008', 'fresh@t.io');
set role authenticated; select t.be(1); select public.invite_staff('fresh@t.io', 'Fresh', 'paralegal'); reset role;
update auth.users set invited_at = now() where email in ('fresh@t.io','unconfirmed@t.io');
select t.is('not active until the link is opened', (select role from public.profiles where email = 'fresh@t.io'), 'client');
update auth.users set email_confirmed_at = now() where email in ('fresh@t.io','unconfirmed@t.io');
select t.is('invited staff get their role and firm', (select role || '/' || (firm_id is not null) from public.profiles where email = 'fresh@t.io'), 'paralegal/true');
select t.is('invited client is linked to their case', (select right(user_id::text, 1) from public.parties where first_name = 'Uma'), '6');

-- Another firm
insert into public.firms (id, name) values ('f0000000-0000-0000-0000-000000000002', 'Other Firm');
update public.profiles set firm_id = 'f0000000-0000-0000-0000-000000000002', role = 'admin' where email = 'new.hire@t.io';
set role authenticated; select t.be(7);
select t.is('admin of another firm sees nothing of this one', (select (select count(*) from public.cases) || '/' || (select count(*) from public.activity_log) || '/' || (select count(*) from public.check_for_conflict('Robert Spouse')) || '/' || (select count(*) from public.firms)), '0/0/0/1');

-- Delete, history, signed-out visitors
select t.be(1);
select t.is('admin can delete a case', t.rows(format('delete from public.cases where id = %L', :c1)), '1');
select t.is('history survives and names who did it', (select right(actor_id::text, 1) || actor_type from public.activity_log where case_id = :c1 and action = 'delete' and entity = 'cases'), '1user');
select t.denied('history cannot be rewritten', 'delete from public.activity_log');
reset role; set role anon;
select t.denied('signed-out visitors cannot read cases', 'select * from public.cases');
select t.denied('signed-out visitors cannot run conflict checks', 'select * from public.check_for_conflict(''Robert'')');
