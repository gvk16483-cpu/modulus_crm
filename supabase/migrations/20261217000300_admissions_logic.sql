-- =====================================================================
-- Modulus CRM · 0003 · Admissions business rules
-- All writes go through these functions, so the rules hold no matter
-- which screen (or API call) is used.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Internal helpers
-- ---------------------------------------------------------------------
create or replace function private.require(p_ok boolean, p_message text) returns void
language plpgsql as $$
begin
  if not coalesce(p_ok, false) then
    raise exception '%', p_message using errcode = 'P0001';
  end if;
end $$;

create or replace function private.log(p_campus uuid, p_enquiry uuid, p_action text, p_summary text,
                                       p_details jsonb default '{}'::jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.activity_log (campus_id, enquiry_id, actor_id, action, summary, details)
  values (p_campus, p_enquiry, auth.uid(), p_action, p_summary, coalesce(p_details, '{}'::jsonb))
$$;

create or replace function private.notify(p_recipient uuid, p_campus uuid, p_kind text, p_title text,
                                          p_body text default null, p_enquiry uuid default null,
                                          p_task uuid default null) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (recipient_id, campus_id, kind, title, body, enquiry_id, task_id, link)
  select p_recipient, p_campus, p_kind, p_title, p_body, p_enquiry, p_task,
         case when p_enquiry is not null then '/enquiries/' || p_enquiry end
  where p_recipient is not null and p_recipient is distinct from auth.uid()
$$;

-- Notify everyone holding a role at a campus (e.g. all Center Heads)
create or replace function private.notify_role(p_role text, p_campus uuid, p_kind text, p_title text,
                                               p_body text default null, p_enquiry uuid default null) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (recipient_id, campus_id, kind, title, body, enquiry_id, link)
  select distinct sr.staff_id, p_campus, p_kind, p_title, p_body, p_enquiry,
         case when p_enquiry is not null then '/enquiries/' || p_enquiry end
  from public.staff_roles sr join public.staff s on s.id = sr.staff_id
  where s.is_active and sr.role_code = p_role
    and (sr.campus_id = p_campus or sr.campus_id is null)
    and sr.staff_id is distinct from auth.uid()
$$;

create or replace function private.active_staff_with_role(p_role text, p_campus uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select distinct sr.staff_id from public.staff_roles sr join public.staff s on s.id = sr.staff_id
  where s.is_active and sr.role_code = p_role and sr.campus_id = p_campus
$$;

create or replace function private.is_open(e public.enquiries) returns boolean
language sql immutable as $$ select e.stage not in ('admitted', 'not_admitted') $$;

create or replace function private.followup_owner(e public.enquiries) returns uuid
language sql immutable as $$ select coalesce(e.telecaller_id, e.counselor_id) $$;

create or replace function private.get_enquiry(p_id uuid) returns public.enquiries
language plpgsql security definer set search_path = '' as $$
declare e public.enquiries;
begin
  select * into e from public.enquiries where id = p_id for update;
  perform private.require(found, 'Enquiry not found');
  perform private.require(private.can_view_campus(e.campus_id), 'You do not have access to this campus');
  return e;
end $$;

create or replace function private.check_followup_date(p_date date, p_campus uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require(p_date >= private.today(), 'The next follow-up date cannot be in the past');
  perform private.require(private.is_working_day(p_date, p_campus),
    'That date is a Sunday or a holiday. Please pick a working day');
end $$;

create or replace function private.purpose_label(p_code text) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select label from public.pick_list_items where list = 'followup_purpose' and code = p_code), 'Follow-up')
$$;

-- Replace the open follow-up for an enquiry with a new one
create or replace function private.schedule_followup(p_enquiry public.enquiries, p_date date, p_time time,
                                                     p_purpose text, p_note text, p_source_type text,
                                                     p_source_id uuid, p_assignee uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_task uuid;
  v_assignee uuid := coalesce(p_assignee, private.followup_owner(p_enquiry), auth.uid());
begin
  update public.tasks set status = 'cancelled', completed_at = now(), completed_by = auth.uid(),
         completion_note = 'Replaced by a newer follow-up'
   where enquiry_id = p_enquiry.id and status = 'pending' and task_type = 'follow_up';

  insert into public.tasks (campus_id, enquiry_id, task_type, purpose, title, description, assigned_to,
                            assigned_by, due_date, due_time, is_automatic, source_type, source_id, original_due_date)
  values (p_enquiry.campus_id, p_enquiry.id, 'follow_up', p_purpose,
          private.purpose_label(p_purpose) || ' · ' || p_enquiry.student_name, p_note, v_assignee,
          auth.uid(), p_date, p_time, false, p_source_type, p_source_id, p_date)
  returning id into v_task;

  insert into public.task_events (task_id, event, actor_id, details)
  values (v_task, 'created', auth.uid(), jsonb_build_object('due_date', p_date, 'assigned_to', v_assignee));

  perform private.notify(v_assignee, p_enquiry.campus_id, 'task_assigned',
    'Follow-up scheduled: ' || p_enquiry.student_name,
    private.purpose_label(p_purpose) || ' on ' || to_char(p_date, 'DD Mon'), p_enquiry.id, v_task);
  return v_task;
end $$;

create or replace function private.raise_escalation(p_enquiry public.enquiries, p_kind text, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  insert into public.escalations (enquiry_id, campus_id, kind, reason, raised_by)
  values (p_enquiry.id, p_enquiry.campus_id, p_kind, p_reason,
          case when p_kind = 'manual' then auth.uid() end)
  on conflict (enquiry_id, kind) where status = 'open' do nothing
  returning id into v_id;

  if v_id is not null then
    perform private.notify_role('center_head', p_enquiry.campus_id, 'escalation',
      'Flagged: ' || p_enquiry.student_name, p_reason, p_enquiry.id);
    perform private.notify(p_enquiry.counselor_id, p_enquiry.campus_id, 'escalation',
      'Flagged to Center Head: ' || p_enquiry.student_name, p_reason, p_enquiry.id);
    insert into public.activity_log (campus_id, enquiry_id, actor_id, action, summary)
    values (p_enquiry.campus_id, p_enquiry.id, auth.uid(), 'escalation.raised', p_reason);
  end if;
end $$;

-- Pick a counselor / telecaller automatically when the campus has exactly one
create or replace function private.only_staff_with_role(p_role text, p_campus uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select case when count(*) = 1 then (array_agg(x))[1] end
  from private.active_staff_with_role(p_role, p_campus) x
$$;

-- ---------------------------------------------------------------------
-- Enquiries
-- ---------------------------------------------------------------------
create or replace function private.apply_enquiry_fields(e public.enquiries, p jsonb) returns public.enquiries
language plpgsql stable as $$
begin
  -- Only these fields can be typed in by staff. Ownership, stage and tracking are system-managed.
  if p ? 'student_name'        then e.student_name := trim(p->>'student_name'); end if;
  if p ? 'dob'                 then e.dob := nullif(p->>'dob', '')::date; end if;
  if p ? 'gender'              then e.gender := nullif(p->>'gender', ''); end if;
  if p ? 'present_class'       then e.present_class := nullif(p->>'present_class', '')::int; end if;
  if p ? 'admission_class'     then e.admission_class := nullif(p->>'admission_class', '')::int; end if;
  if p ? 'school_name'         then e.school_name := nullif(trim(p->>'school_name'), ''); end if;
  if p ? 'board'               then e.board := nullif(p->>'board', ''); end if;
  if p ? 'course_id'           then e.course_id := nullif(p->>'course_id', '')::uuid; end if;
  if p ? 'admission_type'      then e.admission_type := nullif(p->>'admission_type', ''); end if;
  if p ? 'academic_performance' then e.academic_performance := nullif(trim(p->>'academic_performance'), ''); end if;
  if p ? 'student_goal'        then e.student_goal := nullif(trim(p->>'student_goal'), ''); end if;
  if p ? 'parent_name'         then e.parent_name := nullif(trim(p->>'parent_name'), ''); end if;
  if p ? 'parent_relation'     then e.parent_relation := nullif(p->>'parent_relation', ''); end if;
  if p ? 'parent_occupation'   then e.parent_occupation := nullif(trim(p->>'parent_occupation'), ''); end if;
  if p ? 'mobile1'             then e.mobile1 := trim(p->>'mobile1'); end if;
  if p ? 'mobile2'             then e.mobile2 := nullif(trim(p->>'mobile2'), ''); end if;
  if p ? 'email'               then e.email := nullif(trim(p->>'email'), ''); end if;
  if p ? 'address'             then e.address := nullif(trim(p->>'address'), ''); end if;
  if p ? 'locality'            then e.locality := nullif(trim(p->>'locality'), ''); end if;
  if p ? 'sibling_details'     then e.sibling_details := nullif(trim(p->>'sibling_details'), ''); end if;
  if p ? 'preferred_contact_time' then e.preferred_contact_time := nullif(trim(p->>'preferred_contact_time'), ''); end if;
  if p ? 'preferred_language'  then e.preferred_language := nullif(p->>'preferred_language', ''); end if;
  if p ? 'primary_concern'     then e.primary_concern := nullif(trim(p->>'primary_concern'), ''); end if;
  if p ? 'other_institutes'    then e.other_institutes := nullif(trim(p->>'other_institutes'), ''); end if;
  if p ? 'fee_expectation'     then e.fee_expectation := nullif(trim(p->>'fee_expectation'), ''); end if;
  if p ? 'expected_decision_date' then e.expected_decision_date := nullif(p->>'expected_decision_date', '')::date; end if;
  if p ? 'expected_visit_date' then e.expected_visit_date := nullif(p->>'expected_visit_date', '')::date; end if;
  if p ? 'channel'             then e.channel := coalesce(nullif(p->>'channel', ''), e.channel); end if;
  if p ? 'source'              then e.source := nullif(p->>'source', ''); end if;
  if p ? 'source_detail'       then e.source_detail := nullif(trim(p->>'source_detail'), ''); end if;
  if p ? 'initial_remarks'     then e.initial_remarks := nullif(trim(p->>'initial_remarks'), ''); end if;
  return e;
end $$;

create or replace function private.validate_enquiry(e public.enquiries) returns void
language plpgsql as $$
begin
  perform private.require(length(coalesce(e.student_name, '')) > 1, 'Student name is required');
  perform private.require(length(coalesce(private.normalize_phone(e.mobile1), '')) = 10,
    'Mobile number 1 must have 10 digits');
  perform private.require(e.mobile2 is null or length(coalesce(private.normalize_phone(e.mobile2), '')) = 10,
    'Mobile number 2 must have 10 digits');
  perform private.require(e.dob is null or e.dob < private.today(), 'Date of birth must be in the past');
end $$;

-- Matches on either parent mobile number, across all campuses the caller can see
create or replace function public.find_duplicate_enquiries(p_mobile1 text, p_mobile2 text default null,
                                                           p_exclude uuid default null)
returns table (id uuid, enquiry_no text, student_name text, parent_name text, stage public.enquiry_stage,
               campus_code text, created_at timestamptz, matched_on text)
language sql stable security definer set search_path = '' as $$
  with phones as (
    select private.normalize_phone(p) as ph from unnest(array[p_mobile1, p_mobile2]) p
    where private.normalize_phone(p) is not null)
  select e.id, e.enquiry_no, e.student_name, e.parent_name, e.stage, c.code, e.created_at,
         case when e.mobile1_norm in (select ph from phones) then e.mobile1 else e.mobile2 end
  from public.enquiries e join public.campuses c on c.id = e.campus_id
  where (e.mobile1_norm in (select ph from phones) or e.mobile2_norm in (select ph from phones))
    and (p_exclude is null or e.id <> p_exclude)
    and private.can_view_campus(e.campus_id)
  order by e.created_at desc
  limit 20
$$;

create or replace function private.insert_enquiry(p jsonb, p_campus uuid, p_creator uuid) returns public.enquiries
language plpgsql security definer set search_path = '' as $$
declare
  e public.enquiries;
  v_year public.academic_years;
  v_campus public.campuses;
  v_counselor uuid;
  v_telecaller uuid;
  v_task_note text;
begin
  select * into v_campus from public.campuses where id = p_campus;
  perform private.require(found, 'Unknown campus');
  select * into v_year from public.academic_years
   where id = coalesce(nullif(p->>'academic_year_id', '')::uuid, (select id from public.academic_years where is_current limit 1));
  perform private.require(found, 'No current academic year is configured');

  e.id := gen_random_uuid();
  e.campus_id := p_campus;
  e.academic_year_id := v_year.id;
  e.channel := 'walk_in';
  e.stage := 'new';
  e.consecutive_no_response := 0;
  e.do_not_contact := false;
  e.meta := coalesce(p->'meta', '{}'::jsonb);
  e := private.apply_enquiry_fields(e, p);
  perform private.validate_enquiry(e);

  e.enquiry_no := v_campus.code || '-' || v_year.code || '-' ||
                  lpad(private.next_number('enquiry', p_campus, v_year.code)::text, 6, '0');
  e.enquiry_date := private.today();
  e.created_by := p_creator;
  e.created_at := now();
  e.updated_at := now();

  -- Ownership: explicit choice, or automatic when the campus has exactly one person in the role
  v_counselor := nullif(p->>'counselor_id', '')::uuid;
  v_telecaller := nullif(p->>'telecaller_id', '')::uuid;
  if v_counselor is not null then
    perform private.require(private.has_role('counselor', p_campus, v_counselor), 'Selected counselor is not a counselor at this campus');
  end if;
  if v_telecaller is not null then
    perform private.require(private.has_role('telecaller', p_campus, v_telecaller), 'Selected telecaller is not a telecaller at this campus');
  end if;
  if e.channel = 'website' then
    -- Website enquiries are first qualified by a telecaller, then handed to a counselor
    v_telecaller := coalesce(v_telecaller, private.only_staff_with_role('telecaller', p_campus));
    if v_telecaller is null and not exists (select private.active_staff_with_role('telecaller', p_campus)) then
      v_counselor := coalesce(v_counselor, private.only_staff_with_role('counselor', p_campus));
    end if;
  else
    v_counselor := coalesce(v_counselor, private.only_staff_with_role('counselor', p_campus));
  end if;
  e.counselor_id := v_counselor;
  e.telecaller_id := v_telecaller;

  insert into public.enquiries (id, campus_id, academic_year_id, enquiry_no, enquiry_date, channel, source, source_detail,
    student_name, dob, gender, present_class, admission_class, school_name, board, course_id, admission_type,
    academic_performance, student_goal, parent_name, parent_relation, parent_occupation, mobile1, mobile2, email,
    address, locality, sibling_details, preferred_contact_time, preferred_language, primary_concern,
    other_institutes, fee_expectation, expected_decision_date, initial_remarks, stage, expected_visit_date,
    counselor_id, telecaller_id, meta, created_by)
  values (e.id, e.campus_id, e.academic_year_id, e.enquiry_no, e.enquiry_date, e.channel, e.source, e.source_detail, e.student_name, e.dob, e.gender, e.present_class, e.admission_class, e.school_name, e.board, e.course_id, e.admission_type, e.academic_performance, e.student_goal, e.parent_name, e.parent_relation, e.parent_occupation, e.mobile1, e.mobile2, e.email, e.address, e.locality, e.sibling_details, e.preferred_contact_time, e.preferred_language, e.primary_concern, e.other_institutes, e.fee_expectation, e.expected_decision_date, e.initial_remarks, e.stage, e.expected_visit_date, e.counselor_id, e.telecaller_id, e.meta, e.created_by);

  if v_counselor is not null then
    insert into public.assignment_history (enquiry_id, campus_id, kind, to_staff, assigned_by, is_automatic, reason)
    values (e.id, p_campus, 'counselor', v_counselor, p_creator, (p->>'counselor_id') is null, 'New enquiry');
    perform private.notify(v_counselor, p_campus, 'enquiry_assigned', 'New enquiry: ' || e.student_name,
      e.enquiry_no || ' has been assigned to you', e.id);
  end if;
  if v_telecaller is not null then
    insert into public.assignment_history (enquiry_id, campus_id, kind, to_staff, assigned_by, is_automatic, reason)
    values (e.id, p_campus, 'telecaller', v_telecaller, p_creator, (p->>'telecaller_id') is null, 'New enquiry');
  end if;

  -- Every open enquiry has a next step from day one
  if coalesce(v_telecaller, v_counselor) is not null then
    v_task_note := case when e.channel = 'website' then 'New website enquiry. Make first contact and qualify the family.'
                        else 'Make first contact with the family.' end;
    perform private.schedule_followup(e,
      coalesce(nullif(p->>'next_followup_date', '')::date, private.next_working_day(private.today(), p_campus)),
      nullif(p->>'next_followup_time', '')::time, 'first_contact', v_task_note, 'system', null,
      coalesce(v_telecaller, v_counselor));
  else
    perform private.notify_role('front_office', p_campus, 'enquiry_unassigned',
      'Unassigned enquiry: ' || e.student_name, e.enquiry_no || ' needs a counselor', e.id);
    perform private.notify_role('center_head', p_campus, 'enquiry_unassigned',
      'Unassigned enquiry: ' || e.student_name, e.enquiry_no || ' needs a counselor', e.id);
  end if;

  if e.expected_visit_date is not null then
    insert into public.tasks (campus_id, enquiry_id, task_type, title, assigned_to, assigned_by, due_date, is_automatic, source_type, original_due_date)
    select p_campus, e.id, 'visit', 'Expected campus visit · ' || e.student_name, x, p_creator,
           e.expected_visit_date, true, 'system', e.expected_visit_date
    from (select coalesce(p_creator, v_counselor) as x) s where x is not null;
  end if;

  insert into public.activity_log (campus_id, enquiry_id, actor_id, action, summary, details)
  values (p_campus, e.id, p_creator, 'enquiry.created',
          'Enquiry ' || e.enquiry_no || ' created (' || replace(e.channel, '_', ' ') || ')',
          jsonb_build_object('channel', e.channel));
  return e;
end $$;

create or replace function public.create_enquiry(p jsonb) returns public.enquiries
language plpgsql security definer set search_path = '' as $$
declare v_campus uuid := nullif(p->>'campus_id', '')::uuid;
begin
  if v_campus is null then
    select sr.campus_id into v_campus from public.staff_roles sr
     where sr.staff_id = auth.uid() and sr.campus_id is not null limit 1;
  end if;
  perform private.require(v_campus is not null, 'Choose a campus');
  perform private.require(private.has_perm('enquiry.create', v_campus), 'You are not allowed to create enquiries');
  return private.insert_enquiry(p, v_campus, auth.uid());
end $$;

-- Used by the public website form (called with the service key only)
create or replace function public.create_web_enquiry(p jsonb) returns table (enquiry_no text, campus_name text)
language plpgsql security definer set search_path = '' as $$
declare
  v_campus public.campuses;
  e public.enquiries;
  v_clean jsonb;
begin
  select * into v_campus from public.campuses
   where code = upper(p->>'campus_code') and accepts_web_enquiries;
  perform private.require(found, 'Please choose a valid centre');
  v_clean := jsonb_strip_nulls(jsonb_build_object(
    'student_name', p->>'student_name', 'parent_name', p->>'parent_name', 'mobile1', p->>'mobile1',
    'mobile2', p->>'mobile2', 'email', p->>'email', 'present_class', p->>'present_class',
    'admission_class', p->>'admission_class', 'course_id', p->>'course_id', 'board', p->>'board',
    'school_name', p->>'school_name', 'admission_type', p->>'admission_type', 'locality', p->>'locality',
    'expected_visit_date', p->>'expected_visit_date', 'initial_remarks', p->>'message',
    'source', coalesce(p->>'source', 'website'), 'channel', 'website',
    'meta', jsonb_build_object('submitted_from', 'website')));
  e := private.insert_enquiry(v_clean, v_campus.id, null);
  return query select e.enquiry_no, v_campus.name;
end $$;

create or replace function public.update_enquiry(p_id uuid, p jsonb) returns public.enquiries
language plpgsql security definer set search_path = '' as $$
declare
  e public.enquiries := private.get_enquiry(p_id);
  n public.enquiries;
  v_changes jsonb := '{}'::jsonb;
  k text;
begin
  perform private.require(
    private.has_perm('enquiry.edit_any', e.campus_id)
    or (private.has_perm('enquiry.edit_own', e.campus_id) and e.counselor_id = auth.uid()),
    'Only the assigned counselor, Front Office or management can edit this enquiry');
  n := private.apply_enquiry_fields(e, p);
  perform private.validate_enquiry(n);

  for k in select key from jsonb_each(to_jsonb(n)) loop
    if to_jsonb(n)->k is distinct from to_jsonb(e)->k and k not in ('updated_at') then
      v_changes := v_changes || jsonb_build_object(k, jsonb_build_object('from', to_jsonb(e)->k, 'to', to_jsonb(n)->k));
    end if;
  end loop;
  if v_changes = '{}'::jsonb then return e; end if;

  update public.enquiries set
    student_name = n.student_name, dob = n.dob, gender = n.gender, present_class = n.present_class,
    admission_class = n.admission_class, school_name = n.school_name, board = n.board, course_id = n.course_id,
    admission_type = n.admission_type, academic_performance = n.academic_performance, student_goal = n.student_goal,
    parent_name = n.parent_name, parent_relation = n.parent_relation, parent_occupation = n.parent_occupation,
    mobile1 = n.mobile1, mobile2 = n.mobile2, email = n.email, address = n.address, locality = n.locality,
    sibling_details = n.sibling_details, preferred_contact_time = n.preferred_contact_time,
    preferred_language = n.preferred_language, primary_concern = n.primary_concern,
    other_institutes = n.other_institutes, fee_expectation = n.fee_expectation,
    expected_decision_date = n.expected_decision_date, expected_visit_date = n.expected_visit_date,
    channel = n.channel, source = n.source, source_detail = n.source_detail, initial_remarks = n.initial_remarks
  where id = p_id returning * into n;

  perform private.log(e.campus_id, e.id, 'enquiry.updated',
    'Updated ' || (select string_agg(replace(x, '_', ' '), ', ') from jsonb_object_keys(v_changes) x), v_changes);
  return n;
end $$;

-- ---------------------------------------------------------------------
-- Ownership
-- ---------------------------------------------------------------------
create or replace function public.assign_counselor(p_enquiry uuid, p_counselor uuid, p_reason text default null)
returns public.enquiries
language plpgsql security definer set search_path = '' as $$
declare e public.enquiries := private.get_enquiry(p_enquiry);
begin
  perform private.require(private.is_open(e), 'This enquiry is closed. Reopen it first');
  perform private.require(private.has_role('counselor', e.campus_id, p_counselor),
    'The selected person is not an active Admission Counselor at this campus');
  if e.counselor_id is null then
    perform private.require(private.has_perm('enquiry.assign_counselor', e.campus_id) or e.telecaller_id = auth.uid(),
      'You are not allowed to assign counselors');
  else
    perform private.require(e.counselor_id <> p_counselor, 'Already assigned to this counselor');
    perform private.require(private.has_perm('enquiry.reassign', e.campus_id),
      'Only the Center Head or management can reassign an enquiry');
    perform private.require(length(trim(coalesce(p_reason, ''))) >= 3, 'Please give a reason for reassigning');
  end if;

  update public.enquiries set counselor_id = p_counselor where id = e.id;
  insert into public.assignment_history (enquiry_id, campus_id, kind, from_staff, to_staff, reason, assigned_by)
  values (e.id, e.campus_id, 'counselor', e.counselor_id, p_counselor, p_reason, auth.uid());

  -- Counselor-owned work moves with the enquiry
  update public.tasks set assigned_to = p_counselor
   where enquiry_id = e.id and status = 'pending'
     and (assigned_to = e.counselor_id or (task_type = 'follow_up' and e.telecaller_id is null and e.counselor_id is null));

  if e.telecaller_id is null and not exists (select 1 from public.tasks t where t.enquiry_id = e.id and t.status = 'pending' and t.task_type = 'follow_up') then
    e.counselor_id := p_counselor;
    perform private.schedule_followup(e, private.next_working_day(private.today(), e.campus_id), null,
      'first_contact', 'Newly assigned. Make contact with the family.', 'system', null, p_counselor);
  end if;

  perform private.notify(p_counselor, e.campus_id, 'enquiry_assigned', 'Enquiry assigned: ' || e.student_name,
    e.enquiry_no || coalesce(' · ' || p_reason, ''), e.id);
  perform private.notify(e.counselor_id, e.campus_id, 'enquiry_reassigned', 'Enquiry moved: ' || e.student_name,
    'Reassigned to another counselor' || coalesce(': ' || p_reason, ''), e.id);
  perform private.log(e.campus_id, e.id, 'enquiry.counselor_assigned',
    'Counselor ' || case when e.counselor_id is null then 'assigned: ' else 'changed to ' end ||
    (select full_name from public.staff where id = p_counselor), jsonb_build_object('reason', p_reason));
  select * into e from public.enquiries where id = p_enquiry;
  return e;
end $$;

-- Choose who handles follow-ups: a telecaller, or the counselor personally (p_telecaller = null)
create or replace function public.set_followup_owner(p_enquiry uuid, p_telecaller uuid, p_reason text default null)
returns public.enquiries
language plpgsql security definer set search_path = '' as $$
declare
  e public.enquiries := private.get_enquiry(p_enquiry);
  v_new_owner uuid;
begin
  perform private.require(private.is_open(e), 'This enquiry is closed. Reopen it first');
  perform private.require(
    e.counselor_id = auth.uid() or private.has_perm('enquiry.reassign', e.campus_id)
    or (e.counselor_id is null and private.has_perm('enquiry.assign_telecaller', e.campus_id)),
    'Only the assigned counselor or the Center Head can change who follows up');
  if p_telecaller is not null then
    perform private.require(private.has_role('telecaller', e.campus_id, p_telecaller),
      'The selected person is not an active Telecaller at this campus');
  else
    perform private.require(e.counselor_id is not null, 'Assign a counselor before taking telecalling off');
  end if;
  if p_telecaller is not distinct from e.telecaller_id then return e; end if;

  update public.enquiries set telecaller_id = p_telecaller where id = e.id;
  insert into public.assignment_history (enquiry_id, campus_id, kind, from_staff, to_staff, reason, assigned_by)
  values (e.id, e.campus_id, 'telecaller', e.telecaller_id, p_telecaller, p_reason, auth.uid());

  v_new_owner := coalesce(p_telecaller, e.counselor_id);
  update public.tasks set assigned_to = v_new_owner
   where enquiry_id = e.id and status = 'pending' and task_type = 'follow_up';

  perform private.notify(p_telecaller, e.campus_id, 'enquiry_assigned', 'You now follow up with ' || e.student_name,
    'All future follow-ups for ' || e.enquiry_no || ' will come to you', e.id);
  perform private.notify(e.telecaller_id, e.campus_id, 'enquiry_reassigned', 'Follow-ups moved: ' || e.student_name,
    'Someone else now handles follow-ups for ' || e.enquiry_no, e.id);
  perform private.log(e.campus_id, e.id, 'enquiry.telecaller_changed',
    case when p_telecaller is null then 'Counselor will handle follow-ups personally'
         else 'Follow-ups assigned to ' || (select full_name from public.staff where id = p_telecaller) end,
    jsonb_build_object('reason', p_reason));
  select * into e from public.enquiries where id = p_enquiry;
  return e;
end $$;

-- ---------------------------------------------------------------------
-- Follow-ups (the heart of the CRM)
-- ---------------------------------------------------------------------
create or replace function public.log_follow_up(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  e public.enquiries := private.get_enquiry((p->>'enquiry_id')::uuid);
  v_outcome public.contact_outcome := (p->>'outcome')::public.contact_outcome;
  v_interest public.interest_level := nullif(p->>'interest_level', '')::public.interest_level;
  v_next date := nullif(p->>'next_followup_date', '')::date;
  v_dnc boolean := coalesce((p->>'do_not_contact')::boolean, false);
  v_task uuid := nullif(p->>'task_id', '')::uuid;
  v_id uuid := gen_random_uuid();
  v_attempts int;
  v_limit int := private.setting_int('no_response_attempts', 3);
  v_me text := (select full_name from public.staff where id = auth.uid());
begin
  perform private.require(private.has_perm('followup.log', e.campus_id), 'You are not allowed to log follow-ups');
  perform private.require(private.is_open(e), 'This enquiry is closed. Reopen it before logging a follow-up');
  perform private.require(not e.do_not_contact, 'This family asked not to be contacted. The counselor must lift Do Not Contact first');
  perform private.require(
    private.is_manager(e.campus_id) or e.counselor_id = auth.uid() or e.telecaller_id = auth.uid()
    or exists (select 1 from public.tasks t where t.enquiry_id = e.id and t.assigned_to = auth.uid() and t.status = 'pending')
    or (e.counselor_id is null and private.has_role('front_office', e.campus_id)),
    'Only the staff handling this enquiry can log a follow-up');
  perform private.require(length(trim(coalesce(p->>'remarks', ''))) >= 3, 'Remarks are required');

  if v_outcome = 'reached' then
    perform private.require(v_interest is not null, 'Choose the parent''s interest level');
  else
    perform private.require(nullif(p->>'no_response_reason', '') is not null, 'Choose why the call did not connect');
    v_interest := null;   -- an unanswered call never changes interest
  end if;
  if not v_dnc then
    perform private.require(v_next is not null, 'Every open enquiry needs a next follow-up date');
    perform private.check_followup_date(v_next, e.campus_id);
  end if;

  insert into public.follow_ups (id, enquiry_id, campus_id, staff_id, task_id, method, outcome, no_response_reason,
                                 interest_level, previous_interest, purpose, remarks, next_action,
                                 next_followup_date, next_followup_time, next_purpose, duration_minutes)
  values (v_id, e.id, e.campus_id, auth.uid(), v_task, coalesce(nullif(p->>'method', ''), 'call')::public.contact_method,
          v_outcome, case when v_outcome = 'no_response' then p->>'no_response_reason' end,
          v_interest, e.interest_level, nullif(p->>'purpose', ''), trim(p->>'remarks'), nullif(trim(p->>'next_action'), ''),
          case when v_dnc then null else v_next end, nullif(p->>'next_followup_time', '')::time,
          nullif(p->>'next_purpose', ''), nullif(p->>'duration_minutes', '')::int);

  if v_outcome = 'reached' then
    update public.enquiries set
      interest_level = v_interest, last_contact_at = now(), last_contact_by = auth.uid(), last_reached_at = now(),
      consecutive_no_response = 0, no_response_since = null,
      last_decision_activity_at = case when v_interest is distinct from e.interest_level then now() else last_decision_activity_at end
    where id = e.id;
    update public.escalations set status = 'resolved', resolved_at = now(), resolved_by = auth.uid(),
           resolution_note = 'Parent reached'
     where enquiry_id = e.id and kind = 'no_response' and status = 'open';
    v_attempts := 0;
  else
    update public.enquiries set
      last_contact_at = now(), last_contact_by = auth.uid(),
      consecutive_no_response = consecutive_no_response + 1,
      no_response_since = coalesce(no_response_since, now())
    where id = e.id returning consecutive_no_response into v_attempts;
  end if;

  -- Close the task this call was for, then line up the next one
  update public.tasks set status = 'done', completed_at = now(), completed_by = auth.uid(),
         completion_note = left(trim(p->>'remarks'), 200), source_type = coalesce(source_type, 'follow_up')
   where enquiry_id = e.id and status = 'pending'
     and (id = v_task or task_type in ('follow_up', 'callback'));

  if v_dnc then
    perform public.set_do_not_contact(e.id, true, trim(p->>'remarks'));
  else
    select * into e from public.enquiries where id = e.id;
    perform private.schedule_followup(e, v_next, nullif(p->>'next_followup_time', '')::time,
      coalesce(nullif(p->>'next_purpose', ''), nullif(p->>'purpose', ''), 'decision_followup'),
      nullif(trim(p->>'next_action'), ''), 'follow_up', v_id, null);
  end if;

  if v_outcome = 'no_response' and v_attempts >= v_limit then
    perform private.raise_escalation(e, 'no_response', v_attempts || ' calls in a row without a response');
  end if;

  -- Keep the counselor in the loop on important telecaller updates
  if e.counselor_id is not null and e.counselor_id <> auth.uid() then
    if v_interest = 'not_interested' then
      perform private.notify(e.counselor_id, e.campus_id, 'interest_drop', e.student_name || ': Not interested',
        v_me || ': ' || left(trim(p->>'remarks'), 140), e.id);
    elsif v_interest is distinct from e.interest_level and v_interest is not null then
      perform private.notify(e.counselor_id, e.campus_id, 'interest_change',
        e.student_name || ' is now ' || replace(v_interest::text, '_', ' '),
        v_me || ': ' || left(trim(p->>'remarks'), 140), e.id);
    end if;
  end if;

  perform private.log(e.campus_id, e.id, 'follow_up.logged',
    case when v_outcome = 'reached' then 'Reached parent · ' || replace(v_interest::text, '_', ' ')
         else 'No response (' || replace(p->>'no_response_reason', '_', ' ') || ')' end,
    jsonb_build_object('follow_up_id', v_id));
  return v_id;
end $$;

create or replace function public.set_do_not_contact(p_enquiry uuid, p_on boolean, p_reason text,
                                                     p_next_date date default null) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.enquiries := private.get_enquiry(p_enquiry);
begin
  perform private.require(private.has_perm('dnc.set', e.campus_id) or e.telecaller_id = auth.uid(),
    'You are not allowed to change Do Not Contact');
  perform private.require(length(trim(coalesce(p_reason, ''))) >= 3, 'Please give a reason');
  if p_on then
    update public.enquiries set do_not_contact = true, dnc_reason = p_reason, dnc_at = now(), dnc_by = auth.uid()
     where id = e.id;
    update public.tasks set status = 'cancelled', completed_at = now(), completed_by = auth.uid(),
           completion_note = 'Do Not Contact'
     where enquiry_id = e.id and status = 'pending' and task_type in ('follow_up', 'callback');
    insert into public.tasks (campus_id, enquiry_id, task_type, title, description, assigned_to, assigned_by,
                              due_date, priority, is_automatic, source_type, original_due_date)
    select e.campus_id, e.id, 'review', 'Review Do Not Contact · ' || e.student_name, p_reason,
           e.counselor_id, auth.uid(), private.next_working_day(private.today(), e.campus_id), 'high', true, 'system',
           private.next_working_day(private.today(), e.campus_id)
    where e.counselor_id is not null and e.counselor_id <> auth.uid();
    perform private.notify(e.counselor_id, e.campus_id, 'dnc', 'Do Not Contact: ' || e.student_name, p_reason, e.id);
    perform private.log(e.campus_id, e.id, 'enquiry.dnc_on', 'Marked Do Not Contact', jsonb_build_object('reason', p_reason));
  else
    perform private.require(e.counselor_id = auth.uid() or private.is_manager(e.campus_id),
      'Only the counselor or management can lift Do Not Contact');
    perform private.require(p_next_date is not null, 'Pick the next follow-up date');
    perform private.check_followup_date(p_next_date, e.campus_id);
    update public.enquiries set do_not_contact = false where id = e.id returning * into e;
    perform private.schedule_followup(e, p_next_date, null, 'decision_followup', p_reason, 'system', null, null);
    perform private.log(e.campus_id, e.id, 'enquiry.dnc_off', 'Do Not Contact lifted', jsonb_build_object('reason', p_reason));
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Visits & counseling
-- ---------------------------------------------------------------------
create or replace function public.record_visit(p_enquiry uuid, p_visited_on date default null, p_notes text default null,
                                               p_visitors text default null, p_form_photo text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  e public.enquiries := private.get_enquiry(p_enquiry);
  v_id uuid;
begin
  perform private.require(private.has_perm('visit.record', e.campus_id), 'You are not allowed to record visits');
  perform private.require(coalesce(p_visited_on, private.today()) <= private.today(), 'Visit date cannot be in the future');
  insert into public.visits (enquiry_id, campus_id, visited_on, visitors, notes, form_photo_path, recorded_by)
  values (e.id, e.campus_id, coalesce(p_visited_on, private.today()), p_visitors, p_notes, p_form_photo, auth.uid())
  returning id into v_id;
  update public.enquiries set
    first_visit_at = coalesce(first_visit_at, now()),
    stage = case when stage = 'new' then 'visited'::public.enquiry_stage else stage end
  where id = e.id;
  update public.tasks set status = 'done', completed_at = now(), completed_by = auth.uid(), completion_note = 'Visited'
   where enquiry_id = e.id and status = 'pending' and task_type = 'visit';
  perform private.notify(e.counselor_id, e.campus_id, 'visit', e.student_name || ' is on campus',
    coalesce(p_notes, 'The family has arrived for a visit'), e.id);
  perform private.log(e.campus_id, e.id, 'visit.recorded', 'Campus visit recorded', jsonb_build_object('visit_id', v_id));
  return v_id;
end $$;

create or replace function public.log_counseling(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  e public.enquiries := private.get_enquiry((p->>'enquiry_id')::uuid);
  v_interest public.interest_level := (p->>'interest_level')::public.interest_level;
  v_next date := nullif(p->>'next_followup_date', '')::date;
  v_id uuid := gen_random_uuid();
  c jsonb;
  v_cid text;
begin
  perform private.require(private.has_perm('counseling.log', e.campus_id), 'Only counselors can record counseling sessions');
  perform private.require(e.counselor_id = auth.uid() or private.is_manager(e.campus_id),
    'Only the assigned counselor can record counseling for this enquiry');
  perform private.require(private.is_open(e), 'This enquiry is closed. Reopen it first');
  perform private.require(length(trim(coalesce(p->>'discussion', ''))) >= 3, 'Describe what was discussed');
  perform private.require(v_interest is not null, 'Choose the family''s interest level');
  perform private.require(v_next is not null, 'Every open enquiry needs a next follow-up date');
  perform private.check_followup_date(v_next, e.campus_id);

  insert into public.counseling_sessions (id, enquiry_id, campus_id, counselor_id, session_no, mode, is_post_mset,
                                          attendees, discussion, explained, interest_level, previous_interest,
                                          next_action, next_followup_date)
  values (v_id, e.id, e.campus_id, auth.uid(),
          (select count(*) + 1 from public.counseling_sessions where enquiry_id = e.id),
          coalesce(nullif(p->>'mode', ''), 'in_person'), coalesce((p->>'is_post_mset')::boolean, false),
          nullif(trim(p->>'attendees'), ''), trim(p->>'discussion'), nullif(trim(p->>'explained'), ''),
          v_interest, e.interest_level, nullif(trim(p->>'next_action'), ''), v_next);

  for c in select * from jsonb_array_elements(coalesce(p->'new_concerns', '[]'::jsonb)) loop
    if length(trim(coalesce(c->>'description', ''))) > 0 then
      insert into public.parent_concerns (enquiry_id, campus_id, category, description, raised_by, session_id)
      values (e.id, e.campus_id, coalesce(nullif(c->>'category', ''), 'other'), trim(c->>'description'), auth.uid(), v_id);
    end if;
  end loop;
  for v_cid in select jsonb_array_elements_text(coalesce(p->'addressed_concern_ids', '[]'::jsonb)) loop
    update public.parent_concerns set status = 'addressed', addressed_by = auth.uid(), addressed_at = now(),
           addressed_note = 'Addressed in counseling session'
     where id = v_cid::uuid and enquiry_id = e.id and status = 'pending';
  end loop;

  update public.enquiries set
    interest_level = v_interest,
    stage = case when stage in ('new', 'visited') then 'counseling'::public.enquiry_stage else stage end,
    last_contact_at = now(), last_contact_by = auth.uid(), last_reached_at = now(),
    consecutive_no_response = 0, no_response_since = null, last_decision_activity_at = now()
  where id = e.id returning * into e;

  update public.tasks set status = 'done', completed_at = now(), completed_by = auth.uid(), completion_note = 'Counseling held'
   where enquiry_id = e.id and status = 'pending' and task_type = 'counseling';
  update public.escalations set status = 'resolved', resolved_at = now(), resolved_by = auth.uid(),
         resolution_note = 'Counseling session held'
   where enquiry_id = e.id and status = 'open' and kind in ('no_response', 'no_decision');

  perform private.schedule_followup(e, v_next, nullif(p->>'next_followup_time', '')::time,
    coalesce(nullif(p->>'next_purpose', ''), 'counseling_feedback'), nullif(trim(p->>'next_action'), ''),
    'counseling', v_id, null);

  perform private.log(e.campus_id, e.id, 'counseling.logged',
    'Counseling session ' || (select session_no from public.counseling_sessions where id = v_id) || ' · ' ||
    replace(v_interest::text, '_', ' '), jsonb_build_object('session_id', v_id));
  return v_id;
end $$;

create or replace function public.add_concern(p_enquiry uuid, p_category text, p_description text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare e public.enquiries := private.get_enquiry(p_enquiry); v_id uuid;
begin
  perform private.require(private.has_perm('followup.log', e.campus_id), 'You are not allowed to add concerns');
  perform private.require(length(trim(coalesce(p_description, ''))) >= 3, 'Describe the concern');
  insert into public.parent_concerns (enquiry_id, campus_id, category, description, raised_by)
  values (e.id, e.campus_id, coalesce(nullif(p_category, ''), 'other'), trim(p_description), auth.uid())
  returning id into v_id;
  perform private.log(e.campus_id, e.id, 'concern.added', 'Parent concern noted: ' || left(trim(p_description), 80));
  return v_id;
end $$;

create or replace function public.address_concern(p_concern uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.parent_concerns; e public.enquiries;
begin
  select * into c from public.parent_concerns where id = p_concern;
  perform private.require(found, 'Concern not found');
  e := private.get_enquiry(c.enquiry_id);
  perform private.require(e.counselor_id = auth.uid() or private.is_manager(e.campus_id),
    'Only the counselor can mark a concern as addressed');
  perform private.require(length(trim(coalesce(p_note, ''))) >= 3, 'Say how it was addressed');
  update public.parent_concerns set status = 'addressed', addressed_by = auth.uid(), addressed_at = now(),
         addressed_note = trim(p_note) where id = p_concern;
  perform private.log(e.campus_id, e.id, 'concern.addressed', 'Concern addressed: ' || left(c.description, 80));
end $$;

create or replace function public.add_note(p_enquiry uuid, p_body text, p_kind text default 'note',
                                           p_corrects_type text default null, p_corrects_id uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare e public.enquiries := private.get_enquiry(p_enquiry); v_id uuid;
begin
  perform private.require(p_kind <> 'management' or private.is_manager(e.campus_id),
    'Only management can add management remarks');
  insert into public.enquiry_notes (enquiry_id, campus_id, author_id, kind, body, corrects_type, corrects_id)
  values (e.id, e.campus_id, auth.uid(), p_kind, trim(p_body), p_corrects_type, p_corrects_id)
  returning id into v_id;
  perform private.log(e.campus_id, e.id, 'note.' || p_kind,
    case p_kind when 'correction' then 'Correction added' when 'management' then 'Management remark added' else 'Note added' end);
  return v_id;
end $$;

-- Manual stage change (stages can be skipped or revisited)
create or replace function public.set_stage(p_enquiry uuid, p_stage public.enquiry_stage, p_remarks text) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.enquiries := private.get_enquiry(p_enquiry);
begin
  perform private.require(p_stage not in ('admitted', 'not_admitted'), 'Use Close or Admit for final outcomes');
  perform private.require(private.is_open(e), 'This enquiry is closed. Reopen it first');
  perform private.require(e.counselor_id = auth.uid() or private.is_manager(e.campus_id),
    'Only the assigned counselor or management can change the stage');
  perform private.require(length(trim(coalesce(p_remarks, ''))) >= 3, 'Add a short remark');
  update public.enquiries set stage = p_stage where id = e.id;
  perform private.log(e.campus_id, e.id, 'enquiry.stage', 'Stage: ' || e.stage || ' → ' || p_stage,
    jsonb_build_object('remarks', p_remarks));
end $$;

-- ---------------------------------------------------------------------
-- Closing & reopening
-- ---------------------------------------------------------------------
create or replace function public.close_enquiry(p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.enquiries := private.get_enquiry((p->>'enquiry_id')::uuid);
begin
  perform private.require(private.is_open(e), 'This enquiry is already closed');
  perform private.require(private.has_perm('enquiry.close', e.campus_id), 'You are not allowed to close enquiries');
  perform private.require(e.counselor_id = auth.uid() or private.is_manager(e.campus_id),
    'Only the assigned counselor or management can close this enquiry');
  perform private.require(nullif(p->>'primary_reason', '') is not null, 'Choose the main reason');
  perform private.require(length(trim(coalesce(p->>'remarks', ''))) >= 3, 'Remarks are required');

  insert into public.outcomes (enquiry_id, campus_id, outcome, primary_reason, secondary_reasons, competitor,
                               retention_efforts, remarks, recorded_by)
  values (e.id, e.campus_id, 'not_admitted', p->>'primary_reason',
          coalesce(array(select jsonb_array_elements_text(p->'secondary_reasons')), '{}'),
          nullif(trim(p->>'competitor'), ''), nullif(trim(p->>'retention_efforts'), ''), trim(p->>'remarks'), auth.uid());
  update public.enquiries set stage_before_close = stage, stage = 'not_admitted', closed_at = now() where id = e.id;
  update public.tasks set status = 'cancelled', completed_at = now(), completed_by = auth.uid(),
         completion_note = 'Enquiry closed'
   where enquiry_id = e.id and status = 'pending';
  update public.escalations set status = 'resolved', resolved_at = now(), resolved_by = auth.uid(),
         resolution_note = 'Enquiry closed'
   where enquiry_id = e.id and status = 'open';
  perform private.notify(e.telecaller_id, e.campus_id, 'enquiry_closed', 'Closed: ' || e.student_name,
    'No further follow-ups needed', e.id);
  perform private.log(e.campus_id, e.id, 'enquiry.closed', 'Closed as not admitted',
    jsonb_build_object('reason', p->>'primary_reason'));
end $$;

create or replace function public.reopen_enquiry(p_enquiry uuid, p_remarks text, p_next_date date) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.enquiries := private.get_enquiry(p_enquiry);
begin
  perform private.require(e.stage = 'not_admitted', 'Only closed enquiries can be reopened');
  perform private.require(private.has_perm('enquiry.reopen', e.campus_id)
    and (e.counselor_id = auth.uid() or private.is_manager(e.campus_id)),
    'Only the assigned counselor or management can reopen this enquiry');
  perform private.require(length(trim(coalesce(p_remarks, ''))) >= 3, 'Say why the enquiry is being reopened');
  perform private.require(p_next_date is not null, 'Pick the next follow-up date');
  perform private.check_followup_date(p_next_date, e.campus_id);
  insert into public.outcomes (enquiry_id, campus_id, outcome, remarks, recorded_by)
  values (e.id, e.campus_id, 'reopened', trim(p_remarks), auth.uid());
  update public.enquiries set stage = coalesce(stage_before_close, 'counseling'), closed_at = null,
         consecutive_no_response = 0, no_response_since = null, last_decision_activity_at = now()
   where id = e.id returning * into e;
  perform private.schedule_followup(e, p_next_date, null, 'decision_followup', p_remarks, 'system', null, null);
  perform private.log(e.campus_id, e.id, 'enquiry.reopened', 'Enquiry reopened', jsonb_build_object('remarks', p_remarks));
end $$;

-- ---------------------------------------------------------------------
-- Tasks
-- ---------------------------------------------------------------------
create or replace function public.create_task(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_enquiry uuid := nullif(p->>'enquiry_id', '')::uuid;
  v_campus uuid := nullif(p->>'campus_id', '')::uuid;
  v_assignee uuid := coalesce(nullif(p->>'assigned_to', '')::uuid, auth.uid());
  v_type text := coalesce(nullif(p->>'task_type', ''), 'general');
  v_due date := (p->>'due_date')::date;
  v_id uuid;
  e public.enquiries;
begin
  if v_enquiry is not null then
    e := private.get_enquiry(v_enquiry);
    v_campus := e.campus_id;
    perform private.require(private.is_open(e), 'This enquiry is closed');
  end if;
  if v_campus is null then
    select campus_id into v_campus from public.staff_roles where staff_id = v_assignee and campus_id is not null limit 1;
  end if;
  perform private.require(v_campus is not null and private.can_view_campus(v_campus), 'Choose a campus');
  perform private.require(private.can_view_campus(v_campus, v_assignee) and private.is_active_staff(v_assignee),
    'That person does not work at this campus');
  perform private.require(v_assignee = auth.uid() or private.has_perm('task.assign', v_campus),
    'You can only create tasks for yourself');
  perform private.require(length(trim(coalesce(p->>'title', ''))) >= 3, 'Give the task a title');
  perform private.require(v_due is not null, 'Pick a due date');
  perform private.require(v_due >= private.today(), 'Due date cannot be in the past');
  if v_type = 'follow_up' then
    perform private.require(v_enquiry is not null, 'Follow-ups must be linked to an enquiry');
    perform private.check_followup_date(v_due, v_campus);
    return private.schedule_followup(e, v_due, nullif(p->>'due_time', '')::time, nullif(p->>'purpose', ''),
      nullif(trim(p->>'description'), ''), 'manual', null, v_assignee);
  end if;

  insert into public.tasks (campus_id, enquiry_id, task_type, purpose, title, description, assigned_to, assigned_by,
                            due_date, due_time, priority, source_type, original_due_date)
  values (v_campus, v_enquiry, v_type, nullif(p->>'purpose', ''), trim(p->>'title'), nullif(trim(p->>'description'), ''),
          v_assignee, auth.uid(), v_due, nullif(p->>'due_time', '')::time,
          coalesce(nullif(p->>'priority', ''), 'normal')::public.task_priority, 'manual', v_due)
  returning id into v_id;
  insert into public.task_events (task_id, event, actor_id, details)
  values (v_id, 'created', auth.uid(), jsonb_build_object('assigned_to', v_assignee, 'due_date', v_due));
  perform private.notify(v_assignee, v_campus, 'task_assigned', 'New task: ' || trim(p->>'title'),
    'Due ' || to_char(v_due, 'DD Mon') || coalesce(' at ' || to_char(nullif(p->>'due_time', '')::time, 'HH12:MI AM'), ''),
    v_enquiry, v_id);
  if v_enquiry is not null then
    perform private.log(v_campus, v_enquiry, 'task.created', 'Task: ' || trim(p->>'title'), jsonb_build_object('task_id', v_id));
  end if;
  return v_id;
end $$;

create or replace function private.get_task(p_task uuid) returns public.tasks
language plpgsql security definer set search_path = '' as $$
declare t public.tasks;
begin
  select * into t from public.tasks where id = p_task for update;
  perform private.require(found, 'Task not found');
  perform private.require(t.assigned_to = auth.uid() or t.assigned_by = auth.uid() or private.is_manager(t.campus_id)
    or exists (select 1 from public.enquiries e where e.id = t.enquiry_id and e.counselor_id = auth.uid()),
    'You cannot change this task');
  perform private.require(t.status = 'pending', 'This task is already ' || t.status);
  return t;
end $$;

create or replace function public.complete_task(p_task uuid, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.tasks := private.get_task(p_task);
begin
  perform private.require(t.task_type not in ('follow_up', 'callback') or t.enquiry_id is null,
    'Log the follow-up to complete this task, so the conversation is recorded');
  update public.tasks set status = 'done', completed_at = now(), completed_by = auth.uid(), completion_note = p_note
   where id = t.id;
  insert into public.task_events (task_id, event, actor_id, details) values (t.id, 'completed', auth.uid(), jsonb_build_object('note', p_note));
  if t.assigned_by is not null and t.assigned_by <> auth.uid() then
    perform private.notify(t.assigned_by, t.campus_id, 'task_done', 'Done: ' || t.title, p_note, t.enquiry_id, t.id);
  end if;
end $$;

create or replace function public.reschedule_task(p_task uuid, p_date date, p_time time, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.tasks := private.get_task(p_task);
begin
  perform private.require(length(trim(coalesce(p_reason, ''))) >= 3, 'Give a reason for rescheduling');
  perform private.check_followup_date(p_date, t.campus_id);
  update public.tasks set due_date = p_date, due_time = p_time, reschedule_count = reschedule_count + 1
   where id = t.id;
  insert into public.task_events (task_id, event, actor_id, details)
  values (t.id, 'rescheduled', auth.uid(), jsonb_build_object('from', t.due_date, 'to', p_date, 'reason', p_reason));
  if t.enquiry_id is not null then
    perform private.log(t.campus_id, t.enquiry_id, 'task.rescheduled',
      t.title || ' moved to ' || to_char(p_date, 'DD Mon'), jsonb_build_object('reason', p_reason));
  end if;
end $$;

create or replace function public.reassign_task(p_task uuid, p_to uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.tasks := private.get_task(p_task);
begin
  perform private.require(private.has_perm('task.assign', t.campus_id), 'You cannot reassign tasks');
  perform private.require(private.can_view_campus(t.campus_id, p_to) and private.is_active_staff(p_to),
    'That person does not work at this campus');
  update public.tasks set assigned_to = p_to where id = t.id;
  insert into public.task_events (task_id, event, actor_id, details)
  values (t.id, 'reassigned', auth.uid(), jsonb_build_object('from', t.assigned_to, 'to', p_to, 'reason', p_reason));
  perform private.notify(p_to, t.campus_id, 'task_assigned', 'Task assigned: ' || t.title, p_reason, t.enquiry_id, t.id);
end $$;

create or replace function public.cancel_task(p_task uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.tasks := private.get_task(p_task);
begin
  perform private.require(t.task_type <> 'follow_up' or t.enquiry_id is null,
    'An open enquiry must always have a next follow-up. Reschedule it, or close the enquiry');
  perform private.require(length(trim(coalesce(p_reason, ''))) >= 3, 'Give a reason');
  update public.tasks set status = 'cancelled', completed_at = now(), completed_by = auth.uid(), completion_note = p_reason
   where id = t.id;
  insert into public.task_events (task_id, event, actor_id, details) values (t.id, 'cancelled', auth.uid(), jsonb_build_object('reason', p_reason));
end $$;

-- Telecaller books time with the counselor ("parent wants to speak to the counselor")
create or replace function public.request_counselor_callback(p_enquiry uuid, p_date date, p_time time, p_note text,
                                                             p_task_type text default 'counseling') returns uuid
language plpgsql security definer set search_path = '' as $$
declare e public.enquiries := private.get_enquiry(p_enquiry);
begin
  perform private.require(e.counselor_id is not null, 'Assign a counselor first');
  perform private.require(length(trim(coalesce(p_note, ''))) >= 3, 'Add the parent''s request');
  perform private.check_followup_date(p_date, e.campus_id);
  return public.create_task(jsonb_build_object(
    'enquiry_id', e.id, 'assigned_to', e.counselor_id, 'task_type', coalesce(p_task_type, 'counseling'),
    'title', case p_task_type when 'callback' then 'Call back ' else 'Counseling appointment · ' end || e.student_name,
    'description', p_note, 'due_date', p_date, 'due_time', p_time, 'priority', 'high'));
end $$;

-- ---------------------------------------------------------------------
-- Escalations
-- ---------------------------------------------------------------------
create or replace function public.flag_enquiry(p_enquiry uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.enquiries := private.get_enquiry(p_enquiry);
begin
  perform private.require(private.has_perm('escalation.manage', e.campus_id), 'You cannot flag enquiries');
  perform private.require(length(trim(coalesce(p_reason, ''))) >= 3, 'Give a reason');
  perform private.raise_escalation(e, 'manual', trim(p_reason));
end $$;

create or replace function public.resolve_escalation(p_id uuid, p_note text, p_new_decision_date date default null) returns void
language plpgsql security definer set search_path = '' as $$
declare x public.escalations;
begin
  select * into x from public.escalations where id = p_id for update;
  perform private.require(found, 'Flag not found');
  perform private.require(x.status = 'open', 'This flag is already resolved');
  perform private.require(private.has_perm('escalation.manage', x.campus_id), 'Only the Center Head or management can resolve flags');
  perform private.require(length(trim(coalesce(p_note, ''))) >= 3, 'Say what action was taken');
  update public.escalations set status = 'resolved', resolved_by = auth.uid(), resolved_at = now(),
         resolution_note = trim(p_note), new_decision_date = p_new_decision_date where id = p_id;
  if p_new_decision_date is not null then
    -- pauses the 7-day "no decision" check until this date
    update public.enquiries set decision_due_date = p_new_decision_date where id = x.enquiry_id;
  end if;
  insert into public.activity_log (campus_id, enquiry_id, actor_id, action, summary, details)
  values (x.campus_id, x.enquiry_id, auth.uid(), 'escalation.resolved', 'Flag resolved: ' || left(trim(p_note), 100),
          jsonb_build_object('escalation_id', p_id, 'new_decision_date', p_new_decision_date));
end $$;

-- Runs every day at 8 PM IST (pg_cron). Safe to run more than once a day.
create or replace function public.run_daily_checks() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  e public.enquiries;
  v_today date := private.today();
  v_nr_days int := private.setting_int('no_response_days', 2);
  v_nd_days int := private.setting_int('no_decision_days', 7);
  v_dir_days int := private.setting_int('director_escalation_days', 3);
  n_nr int := 0; n_nd int := 0; n_dir int := 0;
begin
  if not private.is_working_day(v_today) then
    return jsonb_build_object('skipped', 'not a working day');
  end if;

  -- 1. No response for N working days since the first unanswered call
  for e in
    select q.* from public.enquiries q
    where q.stage not in ('admitted', 'not_admitted') and not q.do_not_contact
      and q.no_response_since is not null
      and private.working_days_between((q.no_response_since at time zone 'Asia/Kolkata')::date, v_today, q.campus_id) >= v_nr_days
      and not exists (select 1 from public.escalations x where x.enquiry_id = q.id and x.kind = 'no_response' and x.status = 'open')
  loop
    perform private.raise_escalation(e, 'no_response',
      'No response from the family for ' || v_nr_days || ' working days');
    n_nr := n_nr + 1;
  end loop;

  -- 2. No decision N working days after the last counseling session / interest change
  for e in
    select q.* from public.enquiries q
    where q.stage in ('counseling', 'mset', 'decision') and not q.do_not_contact
      and q.last_decision_activity_at is not null
      and private.working_days_between((q.last_decision_activity_at at time zone 'Asia/Kolkata')::date, v_today, q.campus_id) >= v_nd_days
      and (q.decision_due_date is null or q.decision_due_date < v_today)
      and not exists (select 1 from public.mset_registrations m join public.mset_sessions s on s.id = m.session_id
                      where m.enquiry_id = q.id and m.status = 'registered' and s.exam_date >= v_today)
      and not exists (select 1 from public.escalations x where x.enquiry_id = q.id and x.kind = 'no_decision' and x.status = 'open')
  loop
    perform private.raise_escalation(e, 'no_decision',
      'No admission decision ' || v_nd_days || ' working days after the last counseling');
    n_nd := n_nd + 1;
  end loop;

  -- 3. Flags the Center Head hasn't resolved in N more working days go to the Director
  for r in
    select x.*, q.student_name from public.escalations x join public.enquiries q on q.id = x.enquiry_id
    where x.status = 'open' and x.level = 'center_head'
      and private.working_days_between((x.raised_at at time zone 'Asia/Kolkata')::date, v_today, x.campus_id) >= v_dir_days
  loop
    update public.escalations set level = 'director', escalated_at = now() where id = r.id;
    perform private.notify_role('director', r.campus_id, 'escalation',
      'Escalated to you: ' || r.student_name, r.reason || ' (unresolved for ' || v_dir_days || ' working days)', r.enquiry_id);
    insert into public.activity_log (campus_id, enquiry_id, action, summary)
    values (r.campus_id, r.enquiry_id, 'escalation.director', 'Flag escalated to the Director');
    n_dir := n_dir + 1;
  end loop;

  return jsonb_build_object('no_response', n_nr, 'no_decision', n_nd, 'to_director', n_dir, 'ran_at', now());
end $$;

-- ---------------------------------------------------------------------
-- Notifications & presence
-- ---------------------------------------------------------------------
create or replace function public.mark_notifications_read(p_ids uuid[] default null) returns void
language sql security definer set search_path = '' as $$
  update public.notifications set read_at = now()
  where recipient_id = auth.uid() and read_at is null and (p_ids is null or id = any (p_ids))
$$;

create or replace function public.touch_last_seen() returns void
language sql security definer set search_path = '' as $$
  update public.staff set last_seen_at = now() where id = auth.uid()
$$;

-- ---------------------------------------------------------------------
-- Staff administration (Super Admin only; the auth user is created server-side)
-- ---------------------------------------------------------------------
create or replace function public.set_staff_roles(p_staff uuid, p_roles jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  perform private.require(private.has_perm('staff.manage'), 'Only the Super Admin can manage staff');
  delete from public.staff_roles where staff_id = p_staff;
  for r in select * from jsonb_array_elements(p_roles) loop
    insert into public.staff_roles (staff_id, role_code, campus_id, granted_by)
    values (p_staff, r->>'role_code',
            case when (select is_global from public.roles where code = r->>'role_code') then null
                 else nullif(r->>'campus_id', '')::uuid end,
            auth.uid())
    on conflict do nothing;
  end loop;
  insert into public.activity_log (actor_id, action, summary, details)
  values (auth.uid(), 'staff.roles', 'Roles updated', jsonb_build_object('staff_id', p_staff, 'roles', p_roles));
end $$;

create or replace function public.set_staff_active(p_staff uuid, p_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require(private.has_perm('staff.manage'), 'Only the Super Admin can manage staff');
  perform private.require(p_staff <> auth.uid(), 'You cannot deactivate yourself');
  update public.staff set is_active = p_active where id = p_staff;
  insert into public.activity_log (actor_id, action, summary, details)
  values (auth.uid(), 'staff.active', case when p_active then 'Staff activated' else 'Staff deactivated' end,
          jsonb_build_object('staff_id', p_staff));
end $$;
