import { CASE_STATUS, SEVERITY } from '../utils/disease'

export function CaseStatusBadge({ status }) {
  const s = CASE_STATUS[status] ?? { label: status, tone: 'ok' }
  return <span className={`status status-${s.tone}`}>{s.label}</span>
}

export function SeverityBadge({ severity }) {
  const s = SEVERITY[severity] ?? { label: severity, tone: 'ok' }
  return <span className={`status status-${s.tone}`}>{s.label}</span>
}
