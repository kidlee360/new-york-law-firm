-- Intake drafts. Runs after 20_access.sql. 1 admin, 2 attorney, 3 paralegal, 4 client, 7 other firm's admin.
\set d3 '''d0000000-0000-0000-0000-000000000003'''
set role authenticated;
select t.be(3);
insert into public.intake_drafts (id, client_name, data) values (:d3, 'Dora Draft', '{"client":{"first_name":"Dora"}}');
select t.is('draft belongs to its author and firm', (select right(created_by::text, 1) || '/' || (firm_id = private.my_firm()) from public.intake_drafts), '3/true');
select t.is('author can change it', t.rows('update public.intake_drafts set client_name = ''Dora D'''), '1');
select t.denied('cannot create a draft for someone else', $q$insert into public.intake_drafts (id, data, created_by) values (gen_random_uuid(), '{}', '00000000-0000-0000-0000-000000000002')$q$);
select t.denied('cannot hand a draft to another firm', 'update public.intake_drafts set firm_id = gen_random_uuid()');
select t.denied('oversized draft refused', $q$update public.intake_drafts set data = jsonb_build_object('x', repeat('x', 100001))$q$);

select t.be(2); select t.is('other staff cannot see it', (select count(*)::text from public.intake_drafts), '0');
select t.is('... or change or delete it', t.rows('update public.intake_drafts set client_name = ''x''') || t.rows('delete from public.intake_drafts'), '00');
select t.be(4); select t.is('client cannot see drafts', (select count(*)::text from public.intake_drafts), '0');
select t.denied('client cannot create a draft', $q$insert into public.intake_drafts (id, data) values (gen_random_uuid(), '{}')$q$);
select t.be(7); select t.is('another firm''s admin cannot see drafts', (select count(*)::text from public.intake_drafts), '0');

-- Someone else's draft survives being named by a person who can't see it
select t.be(2);
create temp table other_case as select * from public.create_case('{"grounds":"170.7","draft_id":"d0000000-0000-0000-0000-000000000003","client":{"first_name":"Not","last_name":"Mine"},"spouse":{"first_name":"Nor","last_name":"This"}}');
select t.be(3); select t.is('draft not removed by staff who cannot see it', (select count(*)::text from public.intake_drafts), '1');
select t.is('... and its author gains no access to that case', (select count(*)::text from public.cases where id = (select id from other_case)), '0');

-- A failed case keeps the draft
select t.be(1); select t.is('admin sees the draft', (select client_name from public.intake_drafts), 'Dora D');
select t.denied('bad child date stops everything', $q$select public.create_case('{"grounds":"170.7","draft_id":"d0000000-0000-0000-0000-000000000003","client":{"first_name":"Dora","last_name":"Draft"},"spouse":{"first_name":"Dan","last_name":"Draft"},"children":[{"full_name":"Kid","dob":"nonsense"}]}')$q$);
select t.is('... and the draft is still there', (select count(*)::text from public.intake_drafts), '1');

create temp table drafted as select * from public.create_case('{"grounds":"170.7","draft_id":"d0000000-0000-0000-0000-000000000003","children_count":1,
  "client":{"first_name":"Dora","last_name":"Draft","annual_income":40000},"spouse":{"first_name":"Dan","last_name":"Draft","annual_income":0},
  "children":[{"full_name":"Kid Draft","dob":"2015-03-02","lives_with":"client","child_support_subject":true}]}');
select t.is('draft is gone once the case is open', (select count(*)::text from public.intake_drafts), '0');
select t.is('admin and draft author are both assigned', (select string_agg(right(user_id::text, 1), ',' order by user_id) from public.case_assignments where case_id = (select id from drafted)), '1,3');
select t.is('incomes saved, zero kept as zero', (select string_agg(annual_income::text, '/' order by first_name) from public.parties where case_id = (select id from drafted)), '0/40000');
select t.is('children saved', (select full_name || '/' || dob || '/' || current_custody_status from public.children where case_id = (select id from drafted)), 'Kid Draft/2015-03-02/client');
reset role; set role anon;
select t.denied('signed-out visitors cannot read drafts', 'select * from public.intake_drafts');
