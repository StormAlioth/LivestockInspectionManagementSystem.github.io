import { useMemo, useState } from 'react'
import ReportView from '../components/ReportView'
import { describeError } from '../api/client'
import { listFarms } from '../api/admin'
import { generateReport, getReport, listReportHistory } from '../api/reports'
import { useAuth } from '../auth/AuthContext'
import { useApi } from '../hooks/useApi'
import { downloadBlob } from '../utils/download'
import { formatDateTime } from '../utils/format'
import { SPECIES, todayISO } from '../utils/livestock'
import { PERIOD_NOTES, REPORT_TITLES, buildReportModel, reportFileName } from '../utils/reportModel'

const TABS = [{ key: 'livestock', label: 'Livestock' }, { key: 'health', label: 'Health' }, { key: 'vaccination', label: 'Vaccination' }]

/** Saves a report model as PDF or CSV. The PDF code is loaded only now, so the rest of the app stays light. */
async function exportModel(model, format, generatedBy) {
  const name = reportFileName(model)
  if (format === 'pdf') {
    const { buildReportPdf } = await import('../utils/reportPdf')
    downloadBlob(buildReportPdf(model, { generatedBy }), `${name}.pdf`)
  } else {
    const { csvBlob } = await import('../utils/reportCsv')
    downloadBlob(csvBlob(model), `${name}.csv`)
  }
}

const clean = (filters) => Object.fromEntries(Object.entries(filters).filter(([, v]) => v))

/** Reports & Analytics (sketch 5.9, LIMS_04). */
export default function ReportsPage() {
  const { user } = useAuth()
  const isAdmin = user.role === 'ADMIN'
  const [tab, setTab] = useState('livestock')
  const [filters, setFilters] = useState({ species: '', date_from: '', date_to: '', farm_id: '' })
  const [report, setReport] = useState(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)             // { type, text }
  const [working, setWorking] = useState('')               // which export is running
  const [reloadKey, setReloadKey] = useState(0)

  const farms = useApi(() => (isAdmin ? listFarms({ per_page: 100 }) : Promise.resolve({ data: [] })), [isAdmin])
  const recent = useApi(listReportHistory, [reloadKey])
  const model = useMemo(() => (report ? buildReportModel(report) : null), [report])

  const dateProblem = filters.date_from && filters.date_to && filters.date_from > filters.date_to ? 'The "from" date is after the "to" date.' : ''
  const set = (name) => (e) => setFilters((f) => ({ ...f, [name]: e.target.value }))

  function changeTab(key) { setTab(key); setReport(null); setMessage(null) }

  function quickRange(kind) {
    const today = new Date()
    if (kind === 'clear') { setFilters((f) => ({ ...f, date_from: '', date_to: '' })); return }
    const from = kind === 'month' ? new Date(today.getFullYear(), today.getMonth(), 1) : new Date(today.getFullYear(), today.getMonth(), today.getDate() - 29)
    setFilters((f) => ({ ...f, date_from: todayISO(from), date_to: todayISO(today) }))
  }

  async function onGenerate() {
    setBusy(true); setMessage(null)
    try {
      const { report: r } = await generateReport(tab, clean(filters))
      setReport(r)
      setReloadKey((k) => k + 1)                           // the new report joins Recent Reports
    } catch (err) {
      setReport(null)
      const { fields, message: m } = describeError(err)
      setMessage({ type: 'error', text: Object.values(fields)[0] || m })
    } finally {
      setBusy(false)
    }
  }

  async function onExport(format) {
    setWorking(format)
    try { await exportModel(model, format, user.full_name) }
    catch { setMessage({ type: 'error', text: 'The file could not be created. Please try again.' }) }
    finally { setWorking('') }
  }

  async function onDownloadAgain(row, format) {
    setWorking(`${row.report_id}-${format}`); setMessage(null)
    try {
      const again = await getReport(row.type, clean(row.filters))
      await exportModel(buildReportModel(again), format, user.full_name)
    } catch (err) {
      setMessage({ type: 'error', text: describeError(err).message })
    } finally {
      setWorking('')
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Reports</h1>
          <p className="muted">Generate and view system reports.</p>
        </div>
      </div>

      <div className="notif-tabs" role="tablist" aria-label="Report types">
        {TABS.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={tab === t.key ? 'active' : ''} onClick={() => changeTab(t.key)}>{t.label}</button>
        ))}
      </div>

      <section className="card report-filters" aria-label="Report filters">
        <div className="filter-grid">
          <label>From<input type="date" value={filters.date_from} max={filters.date_to || undefined} onChange={set('date_from')} /></label>
          <label>To<input type="date" value={filters.date_to} min={filters.date_from || undefined} onChange={set('date_to')} /></label>
          <label>Species
            <select value={filters.species} onChange={set('species')}>
              <option value="">All species</option>
              {Object.entries(SPECIES).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
            </select>
          </label>
          {isAdmin && (
            <label>Farm
              <select value={filters.farm_id} onChange={set('farm_id')}>
                <option value="">All farms</option>
                {(farms.data?.data ?? []).map((f) => <option key={f.farm_id} value={f.farm_id}>{f.farm_name}</option>)}
              </select>
            </label>
          )}
        </div>
        <div className="quick-ranges">
          <button type="button" className="link-inline" onClick={() => quickRange('30')}>Last 30 days</button>
          <button type="button" className="link-inline" onClick={() => quickRange('month')}>This month</button>
          <button type="button" className="link-inline" onClick={() => quickRange('clear')}>All time</button>
        </div>
        <p className="hint">{PERIOD_NOTES[tab]}</p>
        {dateProblem && <p className="notice error" role="alert">{dateProblem}</p>}
        <button type="button" className="primary inline" onClick={onGenerate} disabled={busy || Boolean(dateProblem)}>
          {busy ? 'Generating...' : 'Generate Report'}
        </button>
      </section>

      {message && <p className={`notice ${message.type === 'success' ? 'success' : 'error'}`} role="alert">{message.text}</p>}

      {model && (
        <section aria-label={model.title} className="report-output">
          <div className="page-head">
            <h2 className="section-title">{model.title}</h2>
            <div className="head-actions">
              <button type="button" className="secondary" onClick={() => onExport('pdf')} disabled={working !== ''}>{working === 'pdf' ? 'Creating PDF...' : 'Download PDF'}</button>
              <button type="button" className="secondary" onClick={() => onExport('csv')} disabled={working !== ''}>{working === 'csv' ? 'Creating CSV...' : 'Export CSV'}</button>
            </div>
          </div>
          <ReportView model={model} />
        </section>
      )}

      <section className="card" aria-labelledby="recent-reports">
        <h2 id="recent-reports">Recent Reports</h2>
        {recent.error && <p className="notice error" role="alert">{recent.error}</p>}
        {(recent.data ?? []).length === 0 && !recent.loading
          ? <p className="muted">No reports yet. Generate one above.</p>
          : (
            <div className="table-wrap flat">
              <table className="data-table">
                <thead><tr><th>Name</th><th>Type</th><th>Generated on</th><th>Download</th></tr></thead>
                <tbody>
                  {(recent.data ?? []).map((r) => (
                    <tr key={r.report_id}>
                      <td className="wrap">{r.report_name}</td>
                      <td>{REPORT_TITLES[r.type]?.replace(' Report', '') ?? r.type}</td>
                      <td>{formatDateTime(r.generated_at)}</td>
                      <td className="actions">
                        <button type="button" className="secondary small" aria-label={`Download PDF of ${r.report_name}`} disabled={working !== ''} onClick={() => onDownloadAgain(r, 'pdf')}>PDF</button>
                        <button type="button" className="secondary small" aria-label={`Download CSV of ${r.report_name}`} disabled={working !== ''} onClick={() => onDownloadAgain(r, 'csv')}>CSV</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        <p className="hint">Downloading an earlier report runs it again with the same filters, so it shows today&apos;s figures.</p>
      </section>
    </>
  )
}
