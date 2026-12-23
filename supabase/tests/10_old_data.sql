-- Data as the old app would have left it, loaded before step 1 runs.
insert into auth.users (id, email, email_confirmed_at) select ('00000000-0000-0000-0000-00000000000' || n)::uuid, e, c from (values
  (1,'admin@t.io',now()),(2,'att@t.io',now()),(3,'para@t.io',now()),(4,'client@t.io',now()),(5,'spouse@t.io',now()),(6,'unconfirmed@t.io',null)) v(n,e,c);
update public.profiles set role = 'admin', full_name = 'Ada Admin' where email = 'admin@t.io';
update public.profiles set role = 'attorney', full_name = 'Al Attorney' where email = 'att@t.io';
update public.profiles set role = 'paralegal', full_name = 'Pat Para' where email = 'para@t.io';
insert into public.cases (id, case_number, grounds, date_filed) values
  ('c0000000-0000-0000-0000-000000000001','MAT-111111','170.7','2026-01-10'),
  ('c0000000-0000-0000-0000-000000000002','MAT-222222','170.7',null);
insert into public.parties (case_id, role, first_name, last_name, email, is_client, user_id) values
  ('c0000000-0000-0000-0000-000000000001','plaintiff','Ann','Client','Client@T.io',true,'00000000-0000-0000-0000-000000000002'),
  ('c0000000-0000-0000-0000-000000000001','defendant','Robert','Spouse','spouse@t.io',false,'00000000-0000-0000-0000-000000000002'),
  ('c0000000-0000-0000-0000-000000000002','plaintiff','Uma','Unconfirmed','unconfirmed@t.io',true,'00000000-0000-0000-0000-000000000001'),
  ('c0000000-0000-0000-0000-000000000002','defendant','Zed','Other',null,false,'00000000-0000-0000-0000-000000000001');
insert into public.deadlines (case_id, title, due_date) values
  ('c0000000-0000-0000-0000-000000000001','Service of Process (120-Day Rule)','2026-05-09');
insert into public.notes (case_id, content, user_id) values ('c0000000-0000-0000-0000-000000000001','SECRET','00000000-0000-0000-0000-000000000002');
insert into public.documents (case_id, file_path, file_name) values
  ('c0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001/private.pdf','private.pdf'),
  ('c0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001/shared.pdf','shared.pdf');
insert into storage.objects (bucket_id, name) select 'case-files', file_path from public.documents;
create policy "authenticated users can view cases" on public.cases for select to authenticated using (true);
create policy "Users can update own profile" on public.profiles for update using (auth.uid() = id);
create policy "Allow authenticated users to read files" on storage.objects for select to authenticated using (bucket_id = 'case-files');
