-- =====================================================================
-- Modulus CRM · 0004 · Row level security, grants, views, schedule
-- Reads are open to staff of the same campus. Writes only happen
-- through the functions in 0003 (plus admin-editable configuration).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Lock everything down first
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant select on table public.%I to authenticated', t);
  end loop;
end $$;

revoke execute on all functions in schema public from public, anon;
revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema public to authenticated;
grant execute on all functions in schema private to authenticated;
-- The website form uses the service key only
revoke execute on function public.create_web_enquiry(jsonb) from authenticated;
revoke execute on function public.run_daily_checks() from authenticated;
grant execute on function public.create_web_enquiry(jsonb) to service_role;
grant execute on function public.run_daily_checks() to service_role;

alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon;

-- ---------------------------------------------------------------------
-- Read policies
-- ---------------------------------------------------------------------
-- Reference data: every signed-in staff member
create policy "staff read" on public.campuses for select to authenticated using (true);
create policy "staff read" on public.departments for select to authenticated using (true);
create policy "staff read" on public.roles for select to authenticated using (true);
create policy "staff read" on public.permissions for select to authenticated using (true);
create policy "staff read" on public.role_permissions for select to authenticated using (true);
create policy "staff read" on public.academic_years for select to authenticated using (true);
create policy "staff read" on public.courses for select to authenticated using (true);
create policy "staff read" on public.course_campuses for select to authenticated using (true);
create policy "staff read" on public.pick_list_items for select to authenticated using (true);
create policy "staff read" on public.settings for select to authenticated using (true);
create policy "staff read" on public.holidays for select to authenticated using (true);
create policy "staff read" on public.mset_subjects for select to authenticated using (true);
create policy "staff read" on public.scholarship_slabs for select to authenticated using (true);

-- Colleagues: people who share a campus with you
create policy "colleagues" on public.staff for select to authenticated using (private.staff_visible(id));
create policy "colleagues" on public.staff_roles for select to authenticated using (private.staff_visible(staff_id));

-- Campus-scoped records
create policy "campus staff" on public.enquiries for select to authenticated using (private.can_view_campus(campus_id));
create policy "campus staff" on public.visits for select to authenticated using (private.can_view_campus(campus_id));
create policy "campus staff" on public.follow_ups for select to authenticated using (private.can_view_campus(campus_id));
create policy "campus staff" on public.counseling_sessions for select to authenticated using (private.can_view_campus(campus_id));
create policy "campus staff" on public.parent_concerns for select to authenticated using (private.can_view_campus(campus_id));
create policy "campus staff" on public.assignment_history for select to authenticated using (private.can_view_campus(campus_id));
create policy "campus staff" on public.outcomes for select to authenticated using (private.can_view_campus(campus_id));
create policy "campus staff" on public.tasks for select to authenticated using (private.can_view_campus(campus_id));
create policy "campus staff" on public.escalations for select to authenticated using (private.can_view_campus(campus_id));
create policy "campus staff" on public.activity_log for select to authenticated
  using (campus_id is not null and private.can_view_campus(campus_id) or (campus_id is null and private.has_perm('staff.manage')));
create policy "campus staff" on public.documents for select to authenticated using (private.can_view_campus(campus_id));
create policy "campus staff" on public.mset_sessions for select to authenticated using (private.can_view_campus(campus_id));
create policy "campus staff" on public.mset_registrations for select to authenticated using (private.can_view_campus(campus_id));
create policy "campus staff" on public.fee_structures for select to authenticated using (private.can_view_campus(campus_id));
create policy "campus staff" on public.number_sequences for select to authenticated using (private.has_perm('settings.manage'));
create policy "campus staff" on public.task_events for select to authenticated
  using (exists (select 1 from public.tasks t where t.id = task_id));
create policy "campus staff" on public.mset_scores for select to authenticated
  using (exists (select 1 from public.mset_registrations r where r.id = registration_id));
create policy "campus staff" on public.mset_results for select to authenticated
  using (exists (select 1 from public.mset_registrations r where r.id = registration_id));

-- Money matters: not shown to telecallers or EDP
create policy "finance roles" on public.concessions for select to authenticated
  using (private.can_view_campus(campus_id) and (private.is_manager(campus_id) or private.has_role('counselor', campus_id)
         or private.has_role('accounts', campus_id)));
create policy "finance roles" on public.payments for select to authenticated
  using (private.can_view_campus(campus_id) and (private.is_manager(campus_id) or private.has_role('counselor', campus_id)
         or private.has_role('front_office', campus_id) or private.has_role('accounts', campus_id)));

-- Management-only remarks
create policy "campus staff" on public.enquiry_notes for select to authenticated
  using (private.can_view_campus(campus_id) and (kind <> 'management' or private.is_manager(campus_id)));

-- Your own notifications only
create policy "own" on public.notifications for select to authenticated using (recipient_id = auth.uid());

-- ---------------------------------------------------------------------
-- Admin-editable configuration (Super Admin / Director)
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['campuses', 'academic_years', 'courses', 'course_campuses', 'pick_list_items',
                           'settings', 'holidays', 'mset_subjects', 'scholarship_slabs', 'fee_structures', 'departments'] loop
    execute format('grant insert, update on table public.%I to authenticated', t);
    execute format($p$create policy "settings managers" on public.%I for insert to authenticated
                     with check (private.has_perm('settings.manage'))$p$, t);
    execute format($p$create policy "settings managers update" on public.%I for update to authenticated
                     using (private.has_perm('settings.manage')) with check (private.has_perm('settings.manage'))$p$, t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Views used by the app (they respect the caller's RLS)
-- ---------------------------------------------------------------------
create or replace view public.enquiry_list with (security_invoker = true) as
select
  e.*,
  c.code  as campus_code,
  c.name  as campus_name,
  co.code as course_code,
  co.name as course_name,
  sc.full_name as counselor_name,
  st.full_name as telecaller_name,
  nt.id        as next_task_id,
  nt.due_date  as next_due_date,
  nt.due_time  as next_due_time,
  nt.purpose   as next_purpose,
  nt.assigned_to as next_assignee,
  (nt.due_date < (now() at time zone 'Asia/Kolkata')::date) as is_overdue,
  (select count(*) from public.escalations x where x.enquiry_id = e.id and x.status = 'open') as open_flags,
  (e.stage in ('admitted', 'not_admitted')) as is_closed
from public.enquiries e
join public.campuses c on c.id = e.campus_id
left join public.courses co on co.id = e.course_id
left join public.staff sc on sc.id = e.counselor_id
left join public.staff st on st.id = e.telecaller_id
left join lateral (
  select t.* from public.tasks t
  where t.enquiry_id = e.id and t.status = 'pending'
  order by t.due_date, t.due_time nulls last limit 1) nt on true;

create or replace view public.task_list with (security_invoker = true) as
select
  t.*,
  e.student_name, e.parent_name, e.enquiry_no, e.mobile1, e.mobile2, e.interest_level, e.stage,
  e.consecutive_no_response, e.do_not_contact, e.counselor_id, e.telecaller_id,
  co.code as course_code, e.admission_class,
  sa.full_name as assignee_name,
  sb.full_name as assigner_name,
  case
    when t.status <> 'pending' then t.status::text
    when t.due_date < (now() at time zone 'Asia/Kolkata')::date then 'overdue'
    when t.due_date = (now() at time zone 'Asia/Kolkata')::date then 'today'
    else 'upcoming' end as bucket
from public.tasks t
left join public.enquiries e on e.id = t.enquiry_id
left join public.courses co on co.id = e.course_id
left join public.staff sa on sa.id = t.assigned_to
left join public.staff sb on sb.id = t.assigned_by;

-- Everything that ever happened to an enquiry, newest first
create or replace view public.enquiry_timeline with (security_invoker = true) as
select f.enquiry_id, f.created_at, 'follow_up'::text as kind, f.id as ref_id, f.staff_id as actor_id,
       s.full_name as actor_name, f.outcome::text as outcome, f.interest_level::text as interest_level,
       f.previous_interest::text as previous_interest, f.remarks as body, f.method::text as method,
       f.no_response_reason as detail, f.next_followup_date, f.purpose
from public.follow_ups f join public.staff s on s.id = f.staff_id
union all
select c.enquiry_id, c.created_at, 'counseling', c.id, c.counselor_id, s.full_name, c.mode,
       c.interest_level::text, c.previous_interest::text,
       c.discussion || coalesce(E'\n\nExplained: ' || c.explained, ''), c.mode,
       'Session ' || c.session_no || case when c.is_post_mset then ' · post-MSET' else '' end,
       c.next_followup_date, null
from public.counseling_sessions c join public.staff s on s.id = c.counselor_id
union all
select v.enquiry_id, v.created_at, 'visit', v.id, v.recorded_by, s.full_name, null, null, null,
       coalesce(v.notes, 'Campus visit'), null, v.visitors, null, null
from public.visits v join public.staff s on s.id = v.recorded_by
union all
select n.enquiry_id, n.created_at, n.kind, n.id, n.author_id, s.full_name, null, null, null, n.body, null,
       n.corrects_type, null, null
from public.enquiry_notes n join public.staff s on s.id = n.author_id
union all
select o.enquiry_id, o.created_at, 'outcome', o.id, o.recorded_by, s.full_name, o.outcome, null, null, o.remarks,
       null, o.primary_reason, null, null
from public.outcomes o join public.staff s on s.id = o.recorded_by
union all
select a.enquiry_id, a.created_at, 'assignment', a.id, a.assigned_by, s.full_name, a.kind, null, null,
       coalesce(t.full_name, 'Counselor handles personally'), null, a.reason, null, null
from public.assignment_history a left join public.staff s on s.id = a.assigned_by
left join public.staff t on t.id = a.to_staff;

grant select on public.enquiry_list, public.task_list, public.enquiry_timeline to authenticated;

-- ---------------------------------------------------------------------
-- Storage: private bucket for enquiry forms, payment proofs ...
-- Path convention: <campus_id>/<enquiry_id>/<file>
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('enquiry-docs', 'enquiry-docs', false, 10485760)
on conflict (id) do nothing;

create policy "campus staff read docs" on storage.objects for select to authenticated
  using (bucket_id = 'enquiry-docs' and private.can_view_campus(((storage.foldername(name))[1])::uuid));
create policy "campus staff upload docs" on storage.objects for insert to authenticated
  with check (bucket_id = 'enquiry-docs' and private.can_view_campus(((storage.foldername(name))[1])::uuid));

-- ---------------------------------------------------------------------
-- 8 PM IST daily check (14:30 UTC)
-- ---------------------------------------------------------------------
create extension if not exists pg_cron with schema pg_catalog;
do $$
begin
  perform cron.unschedule('modulus-daily-checks') where exists (select 1 from cron.job where jobname = 'modulus-daily-checks');
  perform cron.schedule('modulus-daily-checks', '30 14 * * *', 'select public.run_daily_checks()');
end $$;
