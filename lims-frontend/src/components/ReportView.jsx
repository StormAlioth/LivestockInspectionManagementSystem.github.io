import SummaryCard from './SummaryCard'
import { Chart } from './ReportCharts'

/** Draws a report model on screen: cards, charts, tables. The PDF and CSV come from the same model. */
export default function ReportView({ model }) {
  return (
    <div className="report-view">
      <dl className="report-meta">
        {model.meta.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>

      <div className="summary-cards report-cards">
        {model.cards.map((c) => <SummaryCard key={c.label} label={c.label} value={c.value} tone={c.tone} />)}
      </div>

      <div className="chart-grid">
        {model.charts.map((c) => <Chart key={c.title} chart={c} />)}
      </div>

      {model.tables.map((t) => (
        <section className="card" key={t.title} aria-label={t.title}>
          <h3>{t.title}</h3>
          {t.rows.length === 0
            ? <p className="muted">{t.empty ?? 'No data.'}</p>
            : (
              <div className="table-wrap flat">
                <table className="data-table">
                  <thead><tr>{t.head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
                  <tbody>{t.rows.map((r, i) => <tr key={i}>{r.map((cell, j) => <td key={j}>{cell}</td>)}</tr>)}</tbody>
                </table>
              </div>
            )}
          {t.truncated && <p className="muted">The list was cut short at 5000 rows. Narrow the filters to see the rest.</p>}
        </section>
      ))}
    </div>
  )
}
