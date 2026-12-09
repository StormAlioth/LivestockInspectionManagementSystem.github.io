// Shows the state the user SEES: an approved/pending appointment whose date has passed is "Overdue".
const LABELS = { PENDING: 'Pending', APPROVED: 'Approved', OVERDUE: 'Overdue', REJECTED: 'Rejected', CANCELLED: 'Cancelled', COMPLETED: 'Completed' }

export const APPOINTMENT_STATES = LABELS

export default function AppointmentStatus({ state }) {
  return <span className={`appt appt-${state.toLowerCase()}`}>{LABELS[state] ?? state}</span>
}
