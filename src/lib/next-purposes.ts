import type { Stage } from "./types"

/** The follow-up purposes that make sense next, by stage. The first one is the default. */
export const NEXT_PURPOSES: Record<Stage, string[]> = {
  new: ["first_contact", "visit_invite"],
  visited: ["counseling_feedback", "visit_reminder", "missed_visit"],
  counseling: ["counseling_feedback", "mset_registration"],
  mset: ["mset_exam_reminder", "post_result_counseling", "reschedule_exam"],
  decision: ["decision_followup", "concession_review", "confirmation_payment"],
  admitted: ["required_installment", "installment_followup"],
  not_admitted: ["reason_review"],
}
