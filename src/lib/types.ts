export type RoleCode =
  | "super_admin"
  | "director"
  | "center_head"
  | "counselor"
  | "front_office"
  | "telecaller"
  | "edp"
  | "accounts"

export type Stage = "new" | "visited" | "counseling" | "mset" | "decision" | "admitted" | "not_admitted"
export type Interest = "interested" | "undecided" | "not_interested"

export interface StaffRole {
  role_code: RoleCode
  campus_id: string | null
}

export interface CurrentStaff {
  id: string
  full_name: string
  email: string
  designation: string | null
  roles: StaffRole[]
  roleCodes: RoleCode[]
  permissions: string[]
  campusIds: string[]
  primaryCampusId: string | null
  isGlobal: boolean
}

export interface PickItem {
  list: string
  code: string
  label: string
  needs_detail: boolean
}

export interface Course {
  id: string
  code: string
  name: string
  min_class: number
  max_class: number
  duration_years: number
}

export interface EnquiryRow {
  id: string
  campus_id: string
  enquiry_no: string
  student_code: string | null
  enquiry_date: string
  channel: string
  source: string | null
  source_detail: string | null
  student_name: string
  dob: string | null
  gender: string | null
  present_class: number | null
  admission_class: number | null
  school_name: string | null
  board: string | null
  course_id: string | null
  admission_type: "day" | "hostel" | null
  academic_performance: string | null
  student_goal: string | null
  parent_name: string | null
  parent_relation: string | null
  parent_occupation: string | null
  mobile1: string
  mobile2: string | null
  email: string | null
  address: string | null
  locality: string | null
  sibling_details: string | null
  preferred_contact_time: string | null
  preferred_language: string | null
  primary_concern: string | null
  other_institutes: string | null
  fee_expectation: string | null
  expected_decision_date: string | null
  initial_remarks: string | null
  stage: Stage
  interest_level: Interest | null
  expected_visit_date: string | null
  first_visit_at: string | null
  counselor_id: string | null
  telecaller_id: string | null
  last_contact_at: string | null
  last_contact_by: string | null
  consecutive_no_response: number
  do_not_contact: boolean
  dnc_reason: string | null
  form_complete: boolean
  created_at: string
  // from the enquiry_list view
  campus_code: string
  campus_name: string
  course_code: string | null
  course_name: string | null
  counselor_name: string | null
  telecaller_name: string | null
  next_task_id: string | null
  next_due_date: string | null
  next_due_time: string | null
  next_purpose: string | null
  next_assignee: string | null
  is_overdue: boolean | null
  open_flags: number
  is_closed: boolean
}

export interface TaskRow {
  id: string
  campus_id: string
  enquiry_id: string | null
  task_type: string
  purpose: string | null
  title: string
  description: string | null
  assigned_to: string
  assigned_by: string | null
  due_date: string
  due_time: string | null
  priority: "normal" | "high" | "urgent"
  status: "pending" | "done" | "cancelled"
  completed_at: string | null
  student_name: string | null
  parent_name: string | null
  enquiry_no: string | null
  mobile1: string | null
  mobile2: string | null
  interest_level: Interest | null
  stage: Stage | null
  consecutive_no_response: number | null
  do_not_contact: boolean | null
  course_code: string | null
  admission_class: number | null
  assignee_name: string | null
  assigner_name: string | null
  bucket: "overdue" | "today" | "upcoming" | "done" | "cancelled"
}

export interface TimelineItem {
  enquiry_id: string
  created_at: string
  kind: string
  ref_id: string
  actor_id: string | null
  actor_name: string | null
  outcome: string | null
  interest_level: Interest | null
  previous_interest: Interest | null
  body: string
  method: string | null
  detail: string | null
  next_followup_date: string | null
  purpose: string | null
}
