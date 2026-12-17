-- =====================================================================
-- Modulus CRM · 0002 · Administration → Admissions: tables
-- =====================================================================

create type public.enquiry_stage as enum
  ('new', 'visited', 'counseling', 'mset', 'decision', 'admitted', 'not_admitted');
create type public.interest_level as enum ('interested', 'undecided', 'not_interested');
create type public.contact_outcome as enum ('reached', 'no_response');
create type public.contact_method as enum ('call', 'whatsapp', 'in_person', 'video');
create type public.task_status as enum ('pending', 'done', 'cancelled');
create type public.task_priority as enum ('normal', 'high', 'urgent');

-- ---------------------------------------------------------------------
-- Number sequences (never reused)
-- ---------------------------------------------------------------------
create table public.number_sequences (
  scope       text not null,                -- 'enquiry' | 'student' | 'mset' | 'receipt'
  campus_id   uuid not null references public.campuses (id),
  year_code   text not null default '',
  last_value  int not null default 0,
  primary key (scope, campus_id, year_code)
);

create or replace function private.next_number(p_scope text, p_campus uuid, p_year text default '') returns int
language sql security definer set search_path = '' as $$
  insert into public.number_sequences as s (scope, campus_id, year_code, last_value)
  values (p_scope, p_campus, coalesce(p_year, ''), 1)
  on conflict (scope, campus_id, year_code) do update set last_value = s.last_value + 1
  returning last_value
$$;

create or replace function private.normalize_phone(p text) returns text
language sql immutable as $$
  select nullif(right(regexp_replace(coalesce(p, ''), '\D', '', 'g'), 10), '')
$$;

-- ---------------------------------------------------------------------
-- Enquiries: one row per student per admission attempt
-- ---------------------------------------------------------------------
create table public.enquiries (
  id                 uuid primary key default gen_random_uuid(),
  campus_id          uuid not null references public.campuses (id),
  academic_year_id   uuid not null references public.academic_years (id),
  enquiry_no         text not null unique,          -- MKP-27-000142
  student_code       text unique,                   -- MKP-0001, issued on admission
  enquiry_date       date not null default private.today(),
  channel            text not null default 'walk_in',   -- walk_in | phone | website | whatsapp | referral | mset
  source             text,                              -- pick list 'source'
  source_detail      text,                              -- referrer name, ad name ...

  -- student
  student_name       text not null check (length(trim(student_name)) > 1),
  dob                date,
  gender             text check (gender in ('male', 'female', 'other')),
  present_class      int check (present_class between 1 and 12),
  admission_class    int check (admission_class between 1 and 12),
  school_name        text,
  board              text,                              -- pick list 'board'
  course_id          uuid references public.courses (id),
  admission_type     text check (admission_type in ('day', 'hostel')),
  academic_performance text,
  student_goal       text,

  -- parent & contact
  parent_name        text,
  parent_relation    text,
  parent_occupation  text,
  mobile1            text not null,
  mobile2            text,
  mobile1_norm       text generated always as (private.normalize_phone(mobile1)) stored,
  mobile2_norm       text generated always as (private.normalize_phone(mobile2)) stored,
  email              text,
  address            text,
  locality           text,
  sibling_details    text,
  preferred_contact_time text,
  preferred_language text,

  -- what the family wants
  primary_concern    text,
  other_institutes   text,
  fee_expectation    text,
  expected_decision_date date,
  initial_remarks    text,                              -- remarks written on the paper form

  -- journey
  stage              public.enquiry_stage not null default 'new',
  stage_before_close public.enquiry_stage,
  interest_level     public.interest_level,
  expected_visit_date date,
  first_visit_at     timestamptz,

  -- ownership
  counselor_id       uuid references public.staff (id),
  telecaller_id      uuid references public.staff (id),   -- null = counselor handles follow-ups
  -- contact tracking (maintained by the system)
  last_contact_at    timestamptz,
  last_contact_by    uuid references public.staff (id),
  last_reached_at    timestamptz,
  consecutive_no_response int not null default 0,
  no_response_since  timestamptz,
  last_decision_activity_at timestamptz,
  decision_due_date  date,                              -- set by Center Head to pause the no-decision flag
  do_not_contact     boolean not null default false,
  dnc_reason         text,
  dnc_at             timestamptz,
  dnc_by             uuid references public.staff (id),
  closed_at          timestamptz,

  form_complete      boolean generated always as (
                       dob is not null and parent_name is not null and present_class is not null
                       and admission_class is not null and board is not null and course_id is not null
                       and admission_type is not null and school_name is not null and source is not null) stored,
  meta               jsonb not null default '{}'::jsonb,   -- extra website fields etc.

  created_by         uuid references public.staff (id),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index enquiries_campus_stage_idx on public.enquiries (campus_id, stage);
create index enquiries_counselor_idx on public.enquiries (counselor_id) where stage not in ('admitted', 'not_admitted');
create index enquiries_telecaller_idx on public.enquiries (telecaller_id) where stage not in ('admitted', 'not_admitted');
create index enquiries_mobile1_idx on public.enquiries (mobile1_norm);
create index enquiries_mobile2_idx on public.enquiries (mobile2_norm);
create index enquiries_created_idx on public.enquiries (campus_id, created_at desc);
create index enquiries_search_idx on public.enquiries using gin (
  to_tsvector('simple', coalesce(student_name, '') || ' ' || coalesce(parent_name, '') || ' ' || enquiry_no));

create trigger enquiries_touch before update on public.enquiries
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------
-- Interaction history (all permanent)
-- ---------------------------------------------------------------------
create table public.visits (
  id           uuid primary key default gen_random_uuid(),
  enquiry_id   uuid not null references public.enquiries (id),
  campus_id    uuid not null references public.campuses (id),
  visited_on   date not null default private.today(),
  visitors     text,
  notes        text,
  form_photo_path text,
  recorded_by  uuid not null references public.staff (id),
  created_at   timestamptz not null default now()
);
create index visits_enquiry_idx on public.visits (enquiry_id);

create table public.follow_ups (
  id                  uuid primary key default gen_random_uuid(),
  enquiry_id          uuid not null references public.enquiries (id),
  campus_id           uuid not null references public.campuses (id),
  staff_id            uuid not null references public.staff (id),
  task_id             uuid,
  method              public.contact_method not null default 'call',
  outcome             public.contact_outcome not null,
  no_response_reason  text,                 -- pick list 'no_response_reason'
  interest_level      public.interest_level,
  previous_interest   public.interest_level,
  purpose             text,                 -- pick list 'followup_purpose'
  remarks             text not null check (length(trim(remarks)) >= 3),
  next_action         text,
  next_followup_date  date,
  next_followup_time  time,
  next_purpose        text,
  duration_minutes    int check (duration_minutes >= 0),
  created_at          timestamptz not null default now(),
  check ((outcome = 'reached' and interest_level is not null and no_response_reason is null)
      or (outcome = 'no_response' and interest_level is null and no_response_reason is not null))
);
create index follow_ups_enquiry_idx on public.follow_ups (enquiry_id, created_at desc);
create index follow_ups_staff_idx on public.follow_ups (staff_id, created_at desc);
comment on table public.follow_ups is 'Every call/meeting attempt. Permanent: no one can edit or delete a row.';

create table public.counseling_sessions (
  id                 uuid primary key default gen_random_uuid(),
  enquiry_id         uuid not null references public.enquiries (id),
  campus_id          uuid not null references public.campuses (id),
  counselor_id       uuid not null references public.staff (id),
  session_no         int not null,
  mode               text not null default 'in_person' check (mode in ('in_person', 'phone', 'video')),
  is_post_mset       boolean not null default false,
  attendees          text,
  discussion         text not null check (length(trim(discussion)) >= 3),
  explained          text,
  interest_level     public.interest_level not null,
  previous_interest  public.interest_level,
  next_action        text,
  next_followup_date date,
  created_at         timestamptz not null default now()
);
create index counseling_enquiry_idx on public.counseling_sessions (enquiry_id, created_at desc);

create table public.parent_concerns (
  id              uuid primary key default gen_random_uuid(),
  enquiry_id      uuid not null references public.enquiries (id),
  campus_id       uuid not null references public.campuses (id),
  category        text not null,          -- pick list 'concern'
  description     text not null,
  status          text not null default 'pending' check (status in ('pending', 'addressed')),
  raised_by       uuid not null references public.staff (id),
  raised_at       timestamptz not null default now(),
  session_id      uuid references public.counseling_sessions (id),
  addressed_by    uuid references public.staff (id),
  addressed_at    timestamptz,
  addressed_note  text
);
create index parent_concerns_enquiry_idx on public.parent_concerns (enquiry_id);

create table public.enquiry_notes (
  id            uuid primary key default gen_random_uuid(),
  enquiry_id    uuid not null references public.enquiries (id),
  campus_id     uuid not null references public.campuses (id),
  author_id     uuid not null references public.staff (id),
  kind          text not null default 'note' check (kind in ('note', 'correction', 'management')),
  body          text not null check (length(trim(body)) >= 3),
  corrects_type text check (corrects_type in ('follow_up', 'counseling', 'note', 'visit')),
  corrects_id   uuid,
  created_at    timestamptz not null default now(),
  check ((kind = 'correction') = (corrects_id is not null))
);
create index enquiry_notes_enquiry_idx on public.enquiry_notes (enquiry_id, created_at desc);
comment on table public.enquiry_notes is 'Free notes, management remarks and corrections. Corrections point at the original record, which stays untouched.';

create table public.assignment_history (
  id           uuid primary key default gen_random_uuid(),
  enquiry_id   uuid not null references public.enquiries (id),
  campus_id    uuid not null references public.campuses (id),
  kind         text not null check (kind in ('counselor', 'telecaller')),
  from_staff   uuid references public.staff (id),
  to_staff     uuid references public.staff (id),
  reason       text,
  assigned_by  uuid references public.staff (id),
  is_automatic boolean not null default false,
  created_at   timestamptz not null default now()
);
create index assignment_history_enquiry_idx on public.assignment_history (enquiry_id, created_at desc);

create table public.outcomes (
  id                 uuid primary key default gen_random_uuid(),
  enquiry_id         uuid not null references public.enquiries (id),
  campus_id          uuid not null references public.campuses (id),
  outcome            text not null check (outcome in ('admitted', 'not_admitted', 'reopened')),
  primary_reason     text,                 -- pick list close_reason / join_reason
  secondary_reasons  text[] not null default '{}',
  competitor         text,
  retention_efforts  text,
  remarks            text not null check (length(trim(remarks)) >= 3),
  recorded_by        uuid not null references public.staff (id),
  created_at         timestamptz not null default now()
);
create index outcomes_enquiry_idx on public.outcomes (enquiry_id, created_at desc);

-- ---------------------------------------------------------------------
-- Work management
-- ---------------------------------------------------------------------
create table public.tasks (
  id               uuid primary key default gen_random_uuid(),
  campus_id        uuid not null references public.campuses (id),
  module           text not null default 'admissions',
  enquiry_id       uuid references public.enquiries (id),
  task_type        text not null default 'follow_up'
                   check (task_type in ('follow_up', 'visit', 'counseling', 'mset', 'payment', 'callback', 'review', 'general')),
  purpose          text,                    -- pick list 'followup_purpose'
  title            text not null,
  description      text,
  assigned_to      uuid not null references public.staff (id),
  assigned_by      uuid references public.staff (id),
  due_date         date not null,
  due_time         time,
  priority         public.task_priority not null default 'normal',
  status           public.task_status not null default 'pending',
  is_automatic     boolean not null default false,
  source_type      text,                    -- follow_up | counseling | escalation | system
  source_id        uuid,
  completed_at     timestamptz,
  completed_by     uuid references public.staff (id),
  completion_note  text,
  reschedule_count int not null default 0,
  original_due_date date,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index tasks_assignee_idx on public.tasks (assigned_to, status, due_date);
create index tasks_enquiry_idx on public.tasks (enquiry_id, status);
create index tasks_campus_due_idx on public.tasks (campus_id, status, due_date);
-- At most one open follow-up per enquiry, so parents aren't called twice for the same thing
create unique index tasks_one_open_followup on public.tasks (enquiry_id)
  where status = 'pending' and task_type = 'follow_up';

create trigger tasks_touch before update on public.tasks
  for each row execute function private.touch_updated_at();

create table public.task_events (
  id         uuid primary key default gen_random_uuid(),
  task_id    uuid not null references public.tasks (id),
  event      text not null,             -- created | rescheduled | reassigned | completed | cancelled
  actor_id   uuid references public.staff (id),
  details    jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index task_events_task_idx on public.task_events (task_id, created_at);

create table public.notifications (
  id            uuid primary key default gen_random_uuid(),
  recipient_id  uuid not null references public.staff (id),
  campus_id     uuid references public.campuses (id),
  kind          text not null,
  title         text not null,
  body          text,
  link          text,
  enquiry_id    uuid references public.enquiries (id),
  task_id       uuid references public.tasks (id),
  read_at       timestamptz,
  created_at    timestamptz not null default now()
);
create index notifications_recipient_idx on public.notifications (recipient_id, read_at, created_at desc);

create table public.escalations (
  id                uuid primary key default gen_random_uuid(),
  enquiry_id        uuid not null references public.enquiries (id),
  campus_id         uuid not null references public.campuses (id),
  kind              text not null check (kind in ('no_response', 'no_decision', 'manual')),
  level             text not null default 'center_head' check (level in ('center_head', 'director')),
  status            text not null default 'open' check (status in ('open', 'resolved')),
  reason            text not null,
  raised_by         uuid references public.staff (id),       -- null = system
  raised_at         timestamptz not null default now(),
  escalated_at      timestamptz,
  resolved_by       uuid references public.staff (id),
  resolved_at       timestamptz,
  resolution_note   text,
  new_decision_date date
);
create unique index escalations_one_open on public.escalations (enquiry_id, kind) where status = 'open';
create index escalations_campus_idx on public.escalations (campus_id, status, level);

create table public.activity_log (
  id          bigint generated always as identity primary key,
  campus_id   uuid references public.campuses (id),
  enquiry_id  uuid references public.enquiries (id),
  actor_id    uuid references public.staff (id),
  action      text not null,
  summary     text,
  details     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index activity_log_enquiry_idx on public.activity_log (enquiry_id, created_at desc);
create index activity_log_campus_idx on public.activity_log (campus_id, created_at desc);

create table public.documents (
  id            uuid primary key default gen_random_uuid(),
  enquiry_id    uuid not null references public.enquiries (id),
  campus_id     uuid not null references public.campuses (id),
  kind          text not null default 'other',   -- enquiry_form | payment_proof | marks_memo | id_proof | other
  file_path     text not null,                   -- storage path in bucket 'enquiry-docs'
  file_name     text,
  uploaded_by   uuid not null references public.staff (id),
  created_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- MSET, scholarships, concessions, fees, payments
-- (schema in place now; screens arrive in the next build steps)
-- ---------------------------------------------------------------------
create table public.mset_sessions (
  id           uuid primary key default gen_random_uuid(),
  campus_id    uuid not null references public.campuses (id),
  academic_year_id uuid references public.academic_years (id),
  exam_date    date not null,
  start_time   time,
  venue        text,
  capacity     int check (capacity > 0),
  status       text not null default 'scheduled' check (status in ('scheduled', 'completed', 'cancelled')),
  results_published_at timestamptz,
  created_by   uuid references public.staff (id),
  created_at   timestamptz not null default now()
);

create table public.mset_subjects (
  id         uuid primary key default gen_random_uuid(),
  code       text not null,
  name       text not null,
  course_id  uuid references public.courses (id),     -- null = all courses
  max_marks  numeric(6,2) not null check (max_marks > 0),
  sort_order int not null default 0,
  is_active  boolean not null default true
);

create table public.mset_registrations (
  id               uuid primary key default gen_random_uuid(),
  enquiry_id       uuid not null references public.enquiries (id),
  campus_id        uuid not null references public.campuses (id),
  session_id       uuid references public.mset_sessions (id),
  registration_no  text not null unique,
  attempt_no       int not null default 1,
  registered_via   text not null default 'staff' check (registered_via in ('website', 'staff')),
  status           text not null default 'registered'
                   check (status in ('registered', 'appeared', 'absent', 'rescheduled', 'cancelled')),
  practice_papers_shared_at timestamptz,
  fee_payment_id   uuid,
  registered_by    uuid references public.staff (id),
  created_at       timestamptz not null default now()
);
create index mset_registrations_enquiry_idx on public.mset_registrations (enquiry_id);

create table public.mset_scores (
  id               uuid primary key default gen_random_uuid(),
  registration_id  uuid not null references public.mset_registrations (id),
  subject_id       uuid not null references public.mset_subjects (id),
  marks            numeric(6,2) not null check (marks >= 0),
  max_marks        numeric(6,2) not null check (max_marks > 0),
  entered_by       uuid references public.staff (id),
  entered_at       timestamptz not null default now(),
  unique (registration_id, subject_id)
);

create table public.mset_results (
  registration_id    uuid primary key references public.mset_registrations (id),
  total_marks        numeric(7,2) not null,
  max_total          numeric(7,2) not null,
  percentage         numeric(5,2) generated always as (round(total_marks * 100 / nullif(max_total, 0), 2)) stored,
  scholarship_slab_id uuid,
  entered_by         uuid references public.staff (id),
  entered_at         timestamptz not null default now(),
  published_by       uuid references public.staff (id),
  published_at       timestamptz
);

create table public.scholarship_slabs (
  id               uuid primary key default gen_random_uuid(),
  campus_id        uuid references public.campuses (id),
  course_id        uuid references public.courses (id),
  academic_year_id uuid references public.academic_years (id),
  min_percentage   numeric(5,2) not null,
  max_percentage   numeric(5,2) not null,
  scholarship_pct  numeric(5,2) not null check (scholarship_pct between 0 and 100),
  applies_to       text not null default 'tuition' check (applies_to in ('tuition', 'total')),
  label            text,
  is_active        boolean not null default true,
  check (min_percentage <= max_percentage)
);

create table public.fee_structures (
  id               uuid primary key default gen_random_uuid(),
  campus_id        uuid not null references public.campuses (id),
  academic_year_id uuid not null references public.academic_years (id),
  course_id        uuid not null references public.courses (id),
  admission_class  int,
  admission_type   text check (admission_type in ('day', 'hostel')),
  tuition_fee      numeric(12,2) not null default 0,
  other_fees       numeric(12,2) not null default 0,
  hostel_fee       numeric(12,2) not null default 0,
  booking_amount   numeric(12,2) not null default 23000,
  is_active        boolean not null default true
);

create table public.concessions (
  id                uuid primary key default gen_random_uuid(),
  enquiry_id        uuid not null references public.enquiries (id),
  campus_id         uuid not null references public.campuses (id),
  requested_by      uuid not null references public.staff (id),
  requested_amount  numeric(12,2),
  requested_pct     numeric(5,2),
  reason            text not null,
  status            text not null default 'requested' check (status in ('requested', 'approved', 'rejected', 'withdrawn')),
  decided_by        uuid references public.staff (id),
  decided_amount    numeric(12,2),
  decided_pct       numeric(5,2),
  decision_note     text,
  decided_at        timestamptz,
  director_notified_at timestamptz,
  created_at        timestamptz not null default now()
);
create unique index concessions_one_open on public.concessions (enquiry_id) where status = 'requested';

create table public.payments (
  id              uuid primary key default gen_random_uuid(),
  enquiry_id      uuid not null references public.enquiries (id),
  campus_id       uuid not null references public.campuses (id),
  kind            text not null check (kind in ('mset_fee', 'booking', 'installment', 'other')),
  amount          numeric(12,2) not null check (amount > 0),
  mode            text not null check (mode in ('cash', 'upi', 'bank_transfer', 'cheque', 'card', 'online')),
  reference       text,
  paid_on         date not null default private.today(),
  receipt_no      text unique,
  proof_path      text,
  status          text not null default 'pending_verification'
                  check (status in ('pending_verification', 'verified', 'rejected')),
  recorded_by     uuid not null references public.staff (id),
  recorded_at     timestamptz not null default now(),
  verified_by     uuid references public.staff (id),
  verified_at     timestamptz,
  verification_note text
);
create index payments_enquiry_idx on public.payments (enquiry_id);

-- ---------------------------------------------------------------------
-- Permanent records cannot be edited or deleted by anyone
-- ---------------------------------------------------------------------
create trigger follow_ups_immutable before update or delete on public.follow_ups
  for each row execute function private.forbid_change();
create trigger counseling_immutable before update or delete on public.counseling_sessions
  for each row execute function private.forbid_change();
create trigger notes_immutable before update or delete on public.enquiry_notes
  for each row execute function private.forbid_change();
create trigger outcomes_immutable before update or delete on public.outcomes
  for each row execute function private.forbid_change();
create trigger assignment_history_immutable before update or delete on public.assignment_history
  for each row execute function private.forbid_change();
create trigger activity_log_immutable before update or delete on public.activity_log
  for each row execute function private.forbid_change();
create trigger visits_immutable before update or delete on public.visits
  for each row execute function private.forbid_change();
create trigger task_events_immutable before update or delete on public.task_events
  for each row execute function private.forbid_change();

create trigger enquiries_no_delete before delete on public.enquiries
  for each row execute function private.forbid_change();

-- Concerns may only move from pending to addressed; the original text never changes
create or replace function private.guard_concern() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Parent concerns cannot be deleted';
  end if;
  if new.description is distinct from old.description or new.category is distinct from old.category
     or new.raised_by is distinct from old.raised_by or new.raised_at is distinct from old.raised_at
     or new.enquiry_id is distinct from old.enquiry_id then
    raise exception 'The original concern cannot be edited';
  end if;
  if old.status = 'addressed' then
    raise exception 'This concern is already marked as addressed';
  end if;
  return new;
end $$;
create trigger parent_concerns_guard before update or delete on public.parent_concerns
  for each row execute function private.guard_concern();
