import { STATUSES } from '../utils/livestock'

export default function StatusBadge({ status }) {
  const info = STATUSES[status] ?? { label: status, tone: 'ok' }
  return <span className={`status status-${info.tone}`}>{info.label}</span>
}
