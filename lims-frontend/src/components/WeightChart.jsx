import { formatDate } from '../utils/livestock'

const W = 560, H = 230
const PAD = { left: 52, right: 16, top: 16, bottom: 34 }

/** Weight progression (LIMS_02_05_07): a line over time. Drawn with plain SVG, no chart library needed. */
export default function WeightChart({ records }) {
  if (!records.length) return <p className="muted">No weight records yet.</p>

  const points = records.map((r) => ({ t: new Date(r.measured_on).getTime(), kg: r.weight_kg, date: r.measured_on }))
  const minT = points[0].t
  const maxT = points[points.length - 1].t
  const kgs = points.map((p) => p.kg)
  let minKg = Math.min(...kgs)
  let maxKg = Math.max(...kgs)
  if (minKg === maxKg) { minKg -= 1; maxKg += 1 }
  const padKg = (maxKg - minKg) * 0.1
  minKg -= padKg
  maxKg += padKg

  const x = (t) => PAD.left + (maxT === minT ? (W - PAD.left - PAD.right) / 2 : ((t - minT) / (maxT - minT)) * (W - PAD.left - PAD.right))
  const y = (kg) => PAD.top + (1 - (kg - minKg) / (maxKg - minKg)) * (H - PAD.top - PAD.bottom)
  const line = points.map((p) => `${x(p.t).toFixed(1)},${y(p.kg).toFixed(1)}`).join(' ')
  const ticks = [minKg, (minKg + maxKg) / 2, maxKg]

  const first = points[0], last = points[points.length - 1]
  const summary = `Weight progression: ${first.kg} kg on ${formatDate(first.date)} to ${last.kg} kg on ${formatDate(last.date)}, ${points.length} records.`

  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary}>
        {ticks.map((kg) => (
          <g key={kg}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(kg)} y2={y(kg)} className="grid" />
            <text x={PAD.left - 8} y={y(kg) + 4} textAnchor="end" className="axis">{kg.toFixed(0)}</text>
          </g>
        ))}
        <text x={PAD.left} y={H - 10} className="axis">{formatDate(first.date)}</text>
        {points.length > 1 && <text x={W - PAD.right} y={H - 10} textAnchor="end" className="axis">{formatDate(last.date)}</text>}
        {points.length > 1 && <polyline points={line} className="line" />}
        {points.map((p, i) => (
          <circle key={i} cx={x(p.t)} cy={y(p.kg)} r="4" className="dot" data-testid="weight-point">
            <title>{`${p.kg} kg on ${formatDate(p.date)}`}</title>
          </circle>
        ))}
      </svg>
      <figcaption className="muted">Weight (kg) over time</figcaption>
    </figure>
  )
}
