export default function SummaryCard({ label, value, tone = 'neutral' }) {
  return (
    <div className={`summary-card tone-${tone}`} role="group" aria-label={label}>
      <span className="summary-value">{value ?? '-'}</span>
      <span className="summary-label">{label}</span>
    </div>
  )
}
