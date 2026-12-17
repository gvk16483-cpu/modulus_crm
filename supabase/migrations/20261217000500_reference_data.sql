-- =====================================================================
-- Modulus CRM · 0005 · Reference data (editable later by the Super Admin)
-- =====================================================================

insert into public.departments (code, name) values
  ('administration', 'Administration'), ('academics', 'Academics'), ('finance', 'Finance'), ('transport', 'Transport')
on conflict (code) do nothing;

insert into public.campuses (code, name, city, is_active, sort_order) values
  ('MKP', 'Modulus Kukatpally', 'Hyderabad', true, 1),
  ('MKB', 'Modulus KPHB', 'Hyderabad', false, 2),
  ('MMD', 'Modulus Madhapur', 'Hyderabad', false, 3),
  ('MMY', 'Modulus Miyapur', 'Hyderabad', false, 4),
  ('MGB', 'Modulus Gachibowli', 'Hyderabad', false, 5)
on conflict (code) do nothing;

insert into public.academic_years (label, code, starts_on, ends_on, is_current) values
  ('2027-28', '27', '2027-06-01', '2028-05-31', true)
on conflict (label) do nothing;

insert into public.courses (code, name, description, duration_years, min_class, max_class, sort_order) values
  ('JEE', 'IIT-JEE', 'Two-year integrated JEE programme (Class 11-12)', 2, 11, 12, 1),
  ('NEET', 'NEET', 'Two-year integrated NEET programme (Class 11-12)', 2, 11, 12, 2),
  ('FOUNDATION', 'Foundation', 'Year-wise foundation programme (Class 6-10)', 1, 6, 10, 3),
  ('OLYMPIAD', 'Olympiads', 'Olympiad preparation', 1, 6, 12, 4),
  ('SCHOOL', 'School', 'School programme', 1, 6, 12, 5)
on conflict (code) do nothing;
insert into public.course_campuses (course_id, campus_id)
select co.id, c.id from public.courses co cross join public.campuses c on conflict do nothing;

-- ---------------------------------------------------------------------
-- Roles & permissions
-- ---------------------------------------------------------------------
insert into public.roles (code, name, short_name, description, is_global, sort_order) values
  ('super_admin',  'Super Admin',         'SA',  'Staff accounts, roles, configuration and audit', true, 1),
  ('director',     'Director',            'DIR', 'Oversight of all campuses, escalations and analytics', true, 2),
  ('center_head',  'Center Head',         'CH',  'Runs a campus: assignments, flags, concessions', false, 3),
  ('counselor',    'Admission Counselor', 'AC',  'Owns enquiries, counsels families, closes admissions', false, 4),
  ('front_office', 'Front Office',        'FO',  'Receives enquiries and visits, assigns counselors', false, 5),
  ('telecaller',   'Telecaller',          'TC',  'Follows up with parents on assigned enquiries', false, 6),
  ('edp',          'EDP',                 'EDP', 'MSET attendance and results', false, 7),
  ('accounts',     'Accounts',            'ACC', 'Verifies payments', false, 8)
on conflict (code) do nothing;

insert into public.permissions (code, module, description) values
  ('enquiry.create',            'admissions', 'Create enquiries'),
  ('enquiry.edit_any',          'admissions', 'Edit details of any enquiry at the campus'),
  ('enquiry.edit_own',          'admissions', 'Edit details of enquiries you own'),
  ('enquiry.assign_counselor',  'admissions', 'Assign a counselor to an unassigned enquiry'),
  ('enquiry.assign_telecaller', 'admissions', 'Assign a telecaller to an enquiry without a counselor'),
  ('enquiry.reassign',          'admissions', 'Move an enquiry to another counselor'),
  ('enquiry.close',             'admissions', 'Close an enquiry as not admitted'),
  ('enquiry.reopen',            'admissions', 'Reopen a closed enquiry'),
  ('visit.record',              'admissions', 'Record campus visits'),
  ('followup.log',              'admissions', 'Log calls and follow-ups'),
  ('counseling.log',            'admissions', 'Record counseling sessions'),
  ('dnc.set',                   'admissions', 'Mark a family as Do Not Contact'),
  ('task.assign',               'admissions', 'Assign tasks to other staff'),
  ('escalation.manage',         'admissions', 'Flag enquiries and resolve flags'),
  ('reports.view',              'admissions', 'View campus reports'),
  ('mset.manage',               'admissions', 'Manage MSET sessions and registrations'),
  ('mset.results',              'admissions', 'Enter and publish MSET results'),
  ('concession.request',        'admissions', 'Request a fee concession'),
  ('concession.decide',         'admissions', 'Approve or reject concessions'),
  ('payment.record',            'admissions', 'Record payments'),
  ('payment.verify',            'admissions', 'Verify payments'),
  ('data.export',               'admissions', 'Export enquiry lists to a spreadsheet (Center Head and Director only)'),
  ('staff.manage',              'system',     'Create staff and assign roles'),
  ('settings.manage',           'system',     'Edit courses, pick lists, holidays and settings')
on conflict (code) do nothing;

insert into public.role_permissions (role_code, permission_code)
select r, p from (values
  ('director', 'enquiry.edit_any'), ('director', 'enquiry.reassign'), ('director', 'enquiry.close'),
  ('director', 'enquiry.reopen'), ('director', 'followup.log'), ('director', 'task.assign'),
  ('director', 'escalation.manage'), ('director', 'reports.view'), ('director', 'settings.manage'),
  ('director', 'concession.decide'), ('director', 'dnc.set'), ('director', 'data.export'),

  ('center_head', 'enquiry.create'), ('center_head', 'enquiry.edit_any'), ('center_head', 'enquiry.assign_counselor'),
  ('center_head', 'enquiry.assign_telecaller'), ('center_head', 'enquiry.reassign'), ('center_head', 'enquiry.close'),
  ('center_head', 'enquiry.reopen'), ('center_head', 'visit.record'), ('center_head', 'followup.log'),
  ('center_head', 'counseling.log'), ('center_head', 'dnc.set'), ('center_head', 'task.assign'),
  ('center_head', 'escalation.manage'), ('center_head', 'reports.view'), ('center_head', 'mset.manage'),
  ('center_head', 'concession.decide'), ('center_head', 'payment.record'), ('center_head', 'data.export'),

  ('counselor', 'enquiry.create'), ('counselor', 'enquiry.edit_own'), ('counselor', 'enquiry.close'),
  ('counselor', 'enquiry.reopen'), ('counselor', 'visit.record'), ('counselor', 'followup.log'),
  ('counselor', 'counseling.log'), ('counselor', 'dnc.set'), ('counselor', 'task.assign'),
  ('counselor', 'mset.manage'), ('counselor', 'concession.request'), ('counselor', 'payment.record'),

  ('front_office', 'enquiry.create'), ('front_office', 'enquiry.edit_any'), ('front_office', 'enquiry.assign_counselor'),
  ('front_office', 'enquiry.assign_telecaller'), ('front_office', 'visit.record'), ('front_office', 'followup.log'),
  ('front_office', 'mset.manage'), ('front_office', 'payment.record'),

  ('telecaller', 'followup.log'),

  ('edp', 'mset.manage'), ('edp', 'mset.results'),

  ('accounts', 'payment.record'), ('accounts', 'payment.verify')
) as v(r, p)
on conflict do nothing;

-- ---------------------------------------------------------------------
-- Pick lists
-- ---------------------------------------------------------------------
insert into public.pick_list_items (list, code, label, needs_detail, sort_order) values
  ('board', 'ssc', 'SSC (State)', false, 1), ('board', 'cbse', 'CBSE', false, 2), ('board', 'icse', 'ICSE', false, 3),
  ('board', 'igcse', 'IGCSE', false, 4), ('board', 'ib', 'IB', false, 5), ('board', 'other', 'Other', true, 9),

  ('source', 'old_parent', 'Old student / parent', true, 1), ('source', 'advertisement', 'Advertisement', true, 2),
  ('source', 'employee', 'Employee referral', true, 3), ('source', 'friends', 'Friends / relatives', true, 4),
  ('source', 'website', 'Website', false, 5), ('source', 'google', 'Google search', false, 6),
  ('source', 'social', 'Instagram / Facebook', false, 7), ('source', 'hoarding', 'Hoarding / banner', false, 8),
  ('source', 'school', 'School event / seminar', true, 9), ('source', 'other', 'Other', true, 10),

  ('channel', 'walk_in', 'Walk-in', false, 1), ('channel', 'phone', 'Phone call', false, 2),
  ('channel', 'website', 'Website form', false, 3), ('channel', 'whatsapp', 'WhatsApp', false, 4),
  ('channel', 'referral', 'Referral', false, 5),

  ('relation', 'father', 'Father', false, 1), ('relation', 'mother', 'Mother', false, 2),
  ('relation', 'guardian', 'Guardian', false, 3),

  ('no_response_reason', 'not_answered', 'Not answered', false, 1), ('no_response_reason', 'busy', 'Busy', false, 2),
  ('no_response_reason', 'switched_off', 'Switched off', false, 3), ('no_response_reason', 'not_reachable', 'Not reachable', false, 4),
  ('no_response_reason', 'disconnected', 'Call disconnected', false, 5), ('no_response_reason', 'call_back_later', 'Asked to call later', false, 6),
  ('no_response_reason', 'wrong_number', 'Wrong number', false, 7),

  ('followup_purpose', 'first_contact', 'First contact', false, 1),
  ('followup_purpose', 'visit_invite', 'Campus visit invitation', false, 2),
  ('followup_purpose', 'visit_reminder', 'Visit reminder', false, 3),
  ('followup_purpose', 'missed_visit', 'Missed visit', false, 4),
  ('followup_purpose', 'counseling_feedback', 'Counseling feedback', false, 5),
  ('followup_purpose', 'mset_registration', 'MSET registration reminder', false, 6),
  ('followup_purpose', 'mset_exam_reminder', 'MSET exam reminder', false, 7),
  ('followup_purpose', 'reschedule_exam', 'Reschedule examination', false, 8),
  ('followup_purpose', 'post_result_counseling', 'Post-result counseling', false, 9),
  ('followup_purpose', 'concession_review', 'Concession status review', false, 10),
  ('followup_purpose', 'confirmation_payment', 'Confirmation payment', false, 11),
  ('followup_purpose', 'required_installment', 'Required installment', false, 12),
  ('followup_purpose', 'installment_followup', 'Installment follow-up', false, 13),
  ('followup_purpose', 'decision_followup', 'Decision follow-up', false, 14),
  ('followup_purpose', 'reason_review', 'Reason review or closure', false, 15),
  ('followup_purpose', 'other', 'Other', true, 99),

  ('concern', 'fees', 'Fee structure', false, 1), ('concern', 'scholarship', 'Scholarship', false, 2),
  ('concern', 'faculty', 'Faculty', false, 3), ('concern', 'batch', 'Batch allocation', false, 4),
  ('concern', 'distance', 'Distance / transport', false, 5), ('concern', 'hostel', 'Hostel facilities', false, 6),
  ('concern', 'pressure', 'Academic pressure', false, 7), ('concern', 'results', 'Results / track record', false, 8),
  ('concern', 'competitor', 'Comparing institutes', false, 9), ('concern', 'other', 'Other', true, 99),

  ('close_reason', 'fees', 'Fees too high', false, 1), ('close_reason', 'distance', 'Distance / transport', false, 2),
  ('close_reason', 'competitor', 'Joined another institute', true, 3), ('close_reason', 'not_interested', 'Not interested', false, 4),
  ('close_reason', 'unreachable', 'Unable to contact', false, 5), ('close_reason', 'next_year', 'Next academic year', false, 6),
  ('close_reason', 'mset_score', 'MSET score / scholarship', false, 7), ('close_reason', 'hostel', 'Hostel not suitable', false, 8),
  ('close_reason', 'relocated', 'Family relocated', false, 9), ('close_reason', 'other', 'Other', true, 99),

  ('join_reason', 'faculty', 'Faculty', false, 1), ('join_reason', 'results', 'Results', false, 2),
  ('join_reason', 'scholarship', 'Scholarship', false, 3), ('join_reason', 'referral', 'Referral / sibling', false, 4),
  ('join_reason', 'proximity', 'Close to home', false, 5), ('join_reason', 'counseling', 'Counseling experience', false, 6),
  ('join_reason', 'other', 'Other', true, 99)
on conflict (list, code) do nothing;

insert into public.settings (key, value, description) values
  ('no_response_attempts', '3', 'Unanswered calls in a row before the enquiry is flagged to the Center Head'),
  ('no_response_days', '2', 'Working days without a response before a flag'),
  ('no_decision_days', '7', 'Working days without a decision after counseling before a flag'),
  ('director_escalation_days', '3', 'Working days a flag can stay unresolved before it goes to the Director'),
  ('mset_registration_fee', '500', 'MSET registration fee (non-refundable)'),
  ('booking_amount', '23000', 'Admission confirmation (booking) amount'),
  ('daily_check_time', '"20:00"', 'Daily escalation check time (IST)')
on conflict (key) do nothing;

insert into public.mset_subjects (code, name, max_marks, sort_order) values
  ('MAT', 'Mathematics', 40, 1), ('PHY', 'Physics', 30, 2), ('CHE', 'Chemistry', 30, 3), ('BIO', 'Biology', 30, 4)
on conflict do nothing;

-- Placeholder slabs until the real ones are decided (Director can edit)
insert into public.scholarship_slabs (min_percentage, max_percentage, scholarship_pct, label, is_active) values
  (90, 100, 50, 'Placeholder: 90%+', false),
  (80, 89.99, 30, 'Placeholder: 80-89%', false),
  (70, 79.99, 15, 'Placeholder: 70-79%', false);
