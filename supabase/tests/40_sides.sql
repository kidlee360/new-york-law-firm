-- Which side the client is on, and the deadlines that follow. 1 admin, 2 attorney, 3 paralegal, 4 client.
create function t.dates(p uuid) returns text language sql security definer as $$
  select coalesce(string_agg(kind || ':' || due_date || case when completed then ':done' else '' end, ' ' order by kind), 'none')
  from public.deadlines where case_id = p $$;
grant execute on function t.dates(uuid) to authenticated;
set role authenticated;
select t.be(2);
create temp table def as select * from public.create_case('{"grounds":"170.7","client_role":"defendant","date_filed":"2026-03-01","date_served":"2026-03-10","service_method":"in_state",
  "client":{"first_name":"Dee","last_name":"Fendant"},"spouse":{"first_name":"Pete","last_name":"Laintiff"}}');
select t.is('client recorded as defendant, spouse as plaintiff', (select string_agg(first_name || ':' || role, ' ' order by first_name) from public.parties where case_id = (select id from def)), 'Dee:defendant Pete:plaintiff');
select t.is('defendant: 20 days to respond, no deadline to serve', t.dates((select id from def)), 'response:2026-03-30');
update public.cases set service_method = 'other' where id = (select id from def);
select t.is('30 days when served any other way', t.dates((select id from def)), 'response:2026-04-09');

select public.set_client_role((select id from def), 'plaintiff');
select t.is('both sides swap together', (select string_agg(first_name || ':' || role, ' ' order by first_name) from public.parties where case_id = (select id from def)), 'Dee:plaintiff Pete:defendant');
select t.is('response deadline is renamed', (select title from public.deadlines where case_id = (select id from def) and kind = 'response'), 'Defendant''s response due (CPLR 320)');

create temp table pla as select * from public.create_case('{"grounds":"170.7","date_filed":"2026-03-01","client":{"first_name":"Una","last_name":"Plain"},"spouse":{"first_name":"Uri","last_name":"Plain"}}');
select t.is('calls that name no side still mean plaintiff', t.dates((select id from pla)), 'service:2026-06-29');
update public.cases set date_filed = '2026-03-02' where id = (select id from pla);
select t.is('changing the filing date moves it', t.dates((select id from pla)), 'service:2026-06-30');
update public.cases set date_served = '2026-04-01' where id = (select id from pla);
select t.is('recording service completes it and starts the response time', t.dates((select id from pla)), 'response:2026-04-21 service:2026-06-30:done');
update public.cases set date_served = null where id = (select id from pla);
select t.is('clearing service reopens it', t.dates((select id from pla)), 'service:2026-06-30');
select public.set_client_role((select id from pla), 'defendant');
select t.is('no deadline to serve once the client is the defendant', t.dates((select id from pla)), 'none');
update public.cases set date_served = '2026-04-01' where id = (select id from pla);
update public.deadlines set completed = true where case_id = (select id from pla);
update public.cases set date_served = '2026-04-05' where id = (select id from pla);
select t.is('a completed deadline is left alone', t.dates((select id from pla)), 'response:2026-04-21:done');
update public.cases set status = 'pending' where id = (select id from pla);
select t.is('... and saving other details adds nothing', t.dates((select id from pla)), 'response:2026-04-21:done');

select t.denied('unknown side refused', $q$select public.set_client_role((select id from pla), 'judge')$q$);
select t.denied('... also on a new case', $q$select public.create_case('{"grounds":"170.7","client_role":"judge","client":{"first_name":"A","last_name":"Zed"},"spouse":{"first_name":"B","last_name":"Zed"}}')$q$);
select t.denied('one side cannot be changed alone', $q$update public.parties set role = 'plaintiff'$q$);
select t.denied('deadline function is not callable', $q$select private.sync_deadlines((select id from pla))$q$);
select t.be(3); select t.denied('unassigned staff cannot change sides', $q$select public.set_client_role((select id from pla), 'plaintiff')$q$);
select t.be(4); select t.denied('clients cannot change sides', $q$select public.set_client_role((select id from pla), 'plaintiff')$q$);
reset role; set role anon;
select t.denied('signed-out visitors cannot change sides', $q$select public.set_client_role(gen_random_uuid(), 'plaintiff')$q$);
