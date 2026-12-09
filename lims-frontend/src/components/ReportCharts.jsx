const TONES = { ok: '#2f7d4f', warn: '#d9a400', bad: '#b3261e', treat: '#e07b21', quarantine: '#6a4bb8', neutral: '#5f7f9a' }
const FALLBACK = ['#2f7d4f', '#d9a400', '#5f7f9a', '#b3261e', '#6a4bb8', '#e07b21', '#3aa0a0', '#8a8a8a']
const colour = (item, i) => TONES[item.tone] ?? FALLBACK[i % FALLBACK.length]

function summary(title, items) {
  const total = items.reduce((n, x) => n + x.value, 0)
  return `${title}: ${items.map((x) => `${x.label} ${x.value}`).join(', ')}${total ? '' : ' (no data)'}`
}

function Legend({ items, total }) {
  return (
    <ul className="chart-legend">
      {items.map((x, i) => (
        <li key={x.label}>
          <i style={{ background: colour(x, i) }} aria-hidden="true" />
          <span>{x.label}</span>
          <strong>{x.value}</strong>
          {total > 0 && <span className="muted">{Math.round((x.value / total) * 100)}%</span>}
        </li>
      ))}
    </ul>
  )
}

/** A donut: each slice is a share of the whole (LIMS_04_02/04_04 charts). */
export function DonutChart({ title, items }) {
  const total = items.reduce((n, x) => n + x.value, 0)
  const R = 54, C = 2 * Math.PI * R
  let offset = 0

  return (
    <figure className="chart-box">
      <figcaption>{title}</figcaption>
      <div className="donut-row">
        <svg viewBox="0 0 140 140" width="150" height="150" role="img" aria-label={summary(title, items)}>
          <circle cx="70" cy="70" r={R} fill="none" stroke="#ececec" strokeWidth="22" />
          {total > 0 && items.map((x, i) => {
            const length = (x.value / total) * C
            const slice = <circle key={x.label} data-testid="donut-slice" cx="70" cy="70" r={R} fill="none" stroke={colour(x, i)} strokeWidth="22"
                                   strokeDasharray={`${length} ${C - length}`} strokeDashoffset={-offset} transform="rotate(-90 70 70)" />
            offset += length
            return x.value > 0 ? slice : null
          })}
          <text x="70" y="68" textAnchor="middle" className="donut-total">{total}</text>
          <text x="70" y="86" textAnchor="middle" className="donut-caption">total</text>
        </svg>
        <Legend items={items} total={total} />
      </div>
      {total === 0 && <p className="muted">No data for these filters.</p>}
    </figure>
  )
}

/** Horizontal bars, one per item, drawn to scale. */
export function BarChart({ title, items }) {
  const max = Math.max(1, ...items.map((x) => x.value))
  const total = items.reduce((n, x) => n + x.value, 0)

  return (
    <figure className="chart-box">
      <figcaption>{title}</figcaption>
      <div role="img" aria-label={summary(title, items)} className="bars">
        {items.map((x, i) => (
          <div className="bar-row" key={x.label}>
            <span className="bar-label">{x.label}</span>
            <span className="bar-track"><span className="bar-fill" data-testid="bar" style={{ width: `${(x.value / max) * 100}%`, background: colour(x, i) }} /></span>
            <strong className="bar-value">{x.value}</strong>
          </div>
        ))}
      </div>
      {total === 0 && <p className="muted">No data for these filters.</p>}
    </figure>
  )
}

export function Chart({ chart }) {
  return chart.kind === 'donut' ? <DonutChart title={chart.title} items={chart.items} /> : <BarChart title={chart.title} items={chart.items} />
}
