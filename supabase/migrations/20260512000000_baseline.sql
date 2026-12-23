-- BASELINE: the database as it existed before step 1.
-- Only for setting up a NEW, empty Supabase project. Never run this on the live
-- project: these tables already exist there.
-- The original access rules are left out on purpose. They let any signed-in user
-- read everything, and the next migration replaces them.

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role text default 'attorney' check (role in ('attorney','admin','paralegal','client')),
  created_at timestamptz default now(),
  email text unique
);
create table public.cases (
  id uuid primary key default gen_random_uuid(),
  case_number text unique,
  status text default 'intake' check (status in ('intake','pending','discovery','trial','closed')),
  grounds text not null,
  date_filed date,
  county_filed text,
  created_at timestamptz default now(),
  maintenance_guideline numeric,
  child_support_guideline numeric,
  custodial_income numeric,
  non_custodial_income numeric,
  children_count integer default 1
);
create table public.parties (
  id uuid primary key default gen_random_uuid(),
  case_id uuid references public.cases(id) on delete cascade,
  role text check (role in ('plaintiff','defendant')),
  first_name text not null,
  last_name text not null,
  email text,
  phone text,
  ssn_encrypted text,
  residency_status boolean default false,
  is_client boolean default false,
  user_id uuid references auth.users(id),
  address_line_1 text,
  address_line_2 text,
  city text,
  state text,
  zip_code text
);
create table public.children (
  id uuid primary key default gen_random_uuid(),
  case_id uuid references public.cases(id) on delete cascade,
  full_name text not null,
  dob date not null,
  current_custody_status text,
  child_support_subject boolean default true
);
create table public.assets (
  id uuid primary key default gen_random_uuid(),
  case_id uuid references public.cases(id) on delete cascade,
  asset_type text not null,
  description text,
  estimated_value numeric,
  is_marital_property boolean default true
);
create table public.deadlines (
  id uuid primary key default gen_random_uuid(),
  case_id uuid references public.cases(id) on delete cascade,
  title text not null,
  due_date date not null,
  completed boolean default false
);
create table public.notes (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  content text not null,
  created_at timestamptz default now(),
  user_id uuid references public.profiles(id)
);
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  file_path text not null,
  file_name text not null,
  file_size integer,
  content_type text,
  category text default 'Discovery',
  uploaded_by uuid references public.profiles(id),
  created_at timestamptz default now()
);
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  category text not null,
  description text not null,
  amount numeric not null default 0,
  created_at timestamptz default now()
);

insert into storage.buckets (id, name, public)
values ('case-files', 'case-files', false) on conflict (id) do nothing;

-- Replaced by the next migration; created here so the trigger can exist.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, role, email)
  values (new.id, new.raw_user_meta_data->>'full_name', 'client', new.email);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
