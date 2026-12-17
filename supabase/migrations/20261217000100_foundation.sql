-- =====================================================================
-- Modulus CRM · 0001 · Foundation
-- Campuses, staff, multi-role RBAC, configuration and shared helpers.
-- Every module (Admissions today; Academics, Finance, Transport later)
-- builds on these tables.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;
create extension if not exists citext with schema extensions;

-- Internal helpers live in a schema that the Data API does not expose.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated, service_role;

-- ---------------------------------------------------------------------
-- Organisation structure
-- ---------------------------------------------------------------------
create table public.campuses (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique check (code ~ '^[A-Z]{2,5}$'),   -- MKP, MKB, MMD ...
  name        text not null,
  city        text,
  address     text,
  phone       text,
  is_active   boolean not null default true,      -- CRM live at this campus
  accepts_web_enquiries boolean not null default true,
  sort_order  int not null default 0,
  created_at  timestamptz not null default now()
);
comment on table public.campuses is 'Centres. Enquiries, staff roles and tasks are scoped to a campus.';

create table public.departments (
  id         uuid primary key default gen_random_uuid(),
  code       text not null unique,
  name       text not null,
  is_active  boolean not null default true
);
comment on table public.departments is 'Top-level modules (administration, academics, finance...). Lets future modules share staff and RBAC.';

-- ---------------------------------------------------------------------
-- Staff & roles (one login, many roles)
-- ---------------------------------------------------------------------
create table public.staff (
  id            uuid primary key references auth.users (id) on delete restrict,
  full_name     text not null,
  email         extensions.citext not null unique,
  phone         text,
  designation   text,
  avatar_url    text,
  is_active     boolean not null default true,
  last_seen_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
comment on table public.staff is 'One row per employee login. Deactivate instead of deleting so history keeps their name.';

create table public.roles (
  code         text primary key,
  name         text not null,
  short_name   text not null,
  description  text,
  is_global    boolean not null default false,   -- role is not tied to one campus (Director, Super Admin)
  sort_order   int not null default 0
);

create table public.permissions (
  code         text primary key,
  module       text not null,
  description  text not null
);

create table public.role_permissions (
  role_code        text not null references public.roles (code) on delete cascade,
  permission_code  text not null references public.permissions (code) on delete cascade,
  primary key (role_code, permission_code)
);

create table public.staff_roles (
  id          uuid primary key default gen_random_uuid(),
  staff_id    uuid not null references public.staff (id) on delete cascade,
  role_code   text not null references public.roles (code),
  campus_id   uuid references public.campuses (id),   -- null = all campuses
  granted_by  uuid references public.staff (id),
  granted_at  timestamptz not null default now()
);
create unique index staff_roles_unique
  on public.staff_roles (staff_id, role_code, coalesce(campus_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index staff_roles_campus_idx on public.staff_roles (campus_id, role_code);

-- ---------------------------------------------------------------------
-- Academic configuration
-- ---------------------------------------------------------------------
create table public.academic_years (
  id          uuid primary key default gen_random_uuid(),
  label       text not null unique,           -- 2027-28
  code        text not null unique check (code ~ '^[0-9]{2}$'),  -- 27, used in enquiry numbers
  starts_on   date not null,
  ends_on     date not null,
  is_current  boolean not null default false
);
create unique index academic_years_one_current on public.academic_years (is_current) where is_current;

create table public.courses (
  id              uuid primary key default gen_random_uuid(),
  code            text not null unique,          -- JEE, NEET, FOUNDATION, SCHOOL
  name            text not null,
  description     text,
  duration_years  int not null default 1 check (duration_years between 1 and 6),
  min_class       int not null check (min_class between 1 and 12),
  max_class       int not null check (max_class between 1 and 12),
  is_active       boolean not null default true,
  sort_order      int not null default 0,
  check (min_class <= max_class)
);
comment on column public.courses.duration_years is 'JEE and NEET are 2-year programmes (Class 11-12); Foundation is per-year.';

create table public.course_campuses (
  course_id  uuid not null references public.courses (id) on delete cascade,
  campus_id  uuid not null references public.campuses (id) on delete cascade,
  primary key (course_id, campus_id)
);

-- Generic, admin-editable pick lists (boards, sources, reasons ...)
create table public.pick_list_items (
  id            uuid primary key default gen_random_uuid(),
  list          text not null,      -- board | source | channel | no_response_reason | close_reason | join_reason | concern | followup_purpose | relation
  code          text not null,
  label         text not null,
  needs_detail  boolean not null default false,   -- e.g. 'Other' or 'Joined competitor' needs text
  meta          jsonb not null default '{}'::jsonb,
  is_active     boolean not null default true,
  sort_order    int not null default 0,
  unique (list, code)
);

create table public.settings (
  key          text primary key,
  value        jsonb not null,
  description  text,
  updated_by   uuid references public.staff (id),
  updated_at   timestamptz not null default now()
);

create table public.holidays (
  id         uuid primary key default gen_random_uuid(),
  campus_id  uuid references public.campuses (id) on delete cascade,  -- null = all campuses
  day        date not null,
  label      text not null
);
create unique index holidays_unique on public.holidays (coalesce(campus_id, '00000000-0000-0000-0000-000000000000'::uuid), day);

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------
create or replace function private.today() returns date
language sql stable as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

create or replace function private.setting(p_key text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select value from public.settings where key = p_key
$$;

create or replace function private.setting_int(p_key text, p_default int) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce((select (value #>> '{}')::int from public.settings where key = p_key), p_default)
$$;

create or replace function private.is_working_day(p_day date, p_campus uuid default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select extract(isodow from p_day) <> 7
     and not exists (select 1 from public.holidays h
                     where h.day = p_day and (h.campus_id is null or h.campus_id = p_campus))
$$;

-- Working days strictly after p_from up to and including p_to (Sundays and holidays skipped)
create or replace function private.working_days_between(p_from date, p_to date, p_campus uuid default null) returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from generate_series(p_from + 1, p_to, interval '1 day') d
  where private.is_working_day(d::date, p_campus)
$$;

create or replace function private.add_working_days(p_from date, p_days int, p_campus uuid default null) returns date
language plpgsql stable security definer set search_path = '' as $$
declare d date := p_from; n int := 0;
begin
  while n < p_days loop
    d := d + 1;
    if private.is_working_day(d, p_campus) then n := n + 1; end if;
  end loop;
  return d;
end $$;

create or replace function private.next_working_day(p_from date, p_campus uuid default null) returns date
language plpgsql stable security definer set search_path = '' as $$
declare d date := p_from;
begin
  while not private.is_working_day(d, p_campus) loop d := d + 1; end loop;
  return d;
end $$;

create or replace function private.is_active_staff(p_staff uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff s where s.id = p_staff and s.is_active)
$$;

-- Does the staff member hold this role at this campus (or globally)?
create or replace function private.has_role(p_role text, p_campus uuid default null, p_staff uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.staff_roles sr join public.staff s on s.id = sr.staff_id
    where sr.staff_id = p_staff and s.is_active and sr.role_code = p_role
      and (sr.campus_id is null or p_campus is null or sr.campus_id = p_campus))
$$;

create or replace function private.has_perm(p_perm text, p_campus uuid default null, p_staff uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.staff_roles sr
    join public.staff s on s.id = sr.staff_id
    join public.role_permissions rp on rp.role_code = sr.role_code
    where sr.staff_id = p_staff and s.is_active
      and (rp.permission_code = p_perm or sr.role_code = 'super_admin')
      and (sr.campus_id is null or p_campus is null or sr.campus_id = p_campus))
$$;

create or replace function private.can_view_campus(p_campus uuid, p_staff uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.staff_roles sr join public.staff s on s.id = sr.staff_id
    where sr.staff_id = p_staff and s.is_active
      and (sr.campus_id is null or sr.campus_id = p_campus))
$$;

create or replace function private.is_manager(p_campus uuid default null, p_staff uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_role('super_admin', p_campus, p_staff)
      or private.has_role('director', p_campus, p_staff)
      or private.has_role('center_head', p_campus, p_staff)
$$;

-- Staff who share a campus with the caller (or everyone, for global roles)
create or replace function private.staff_visible(p_staff uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_staff = auth.uid()
      or exists (select 1 from public.staff_roles me
                 where me.staff_id = auth.uid() and me.campus_id is null)
      or exists (select 1 from public.staff_roles me
                 join public.staff_roles them on them.campus_id = me.campus_id
                 where me.staff_id = auth.uid() and them.staff_id = p_staff)
$$;

create or replace function private.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at := now(); return new; end $$;

create trigger staff_touch before update on public.staff
  for each row execute function private.touch_updated_at();

-- Append-only guard used by every permanent record
create or replace function private.forbid_change() returns trigger
language plpgsql as $$
begin
  raise exception '% records are permanent and cannot be % (add a correction instead)',
    tg_table_name, case tg_op when 'DELETE' then 'deleted' else 'edited' end
    using errcode = 'P0001';
end $$;
