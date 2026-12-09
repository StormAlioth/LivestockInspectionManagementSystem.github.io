import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import AppointmentStatus, { APPOINTMENT_STATES } from '../../components/AppointmentStatus'
import ConfirmDialog from '../../components/ConfirmDialog'
import Pagination from '../../components/Pagination'
import SummaryCard from '../../components/SummaryCard'
import { describeError } from '../../api/client'
import { listFarms } from '../../api/admin'
import { cancelAppointment, getCalendar, getVaccinationSummary, listAppointments, listBoosterStatus, listUpcoming } from '../../api/vaccination'
import { useAuth } from '../../auth/AuthContext'
import { useApi } from '../../hooks/useApi'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { currentMonth } from '../../utils/calendar'
import { SPECIES, formatDate } from '../../utils/livestock'
import AppointmentFormModal from './AppointmentFormModal'
import DecisionModal from './DecisionModal'
import RecordVaccinationModal from './RecordVaccinationModal'
import RescheduleModal from './RescheduleModal'
import VaccinationCalendar from './VaccinationCalendar'

const BOOSTER = {
  OVERDUE:    { label: 'Overdue',    tone: 'bad' },
  DUE_SOON:   { label: 'Due soon',   tone: 'warn' },
  UP_TO_DATE: { label: 'Up to date', tone: 'ok' },
}

/** Which buttons a row gets. Mirrors the server's rules (the server enforces them again). */
function actionsFor(a, isAdmin) {
  const list = []
  if (a.status === 'PENDING') {
    list.push('reschedule', 'cancel')
    if (isAdmin) { if (a.calendar_state !== 'OVERDUE') list.push('approve'); list.push('reject') }
  } else if (a.status === 'APPROVED' && isAdmin) {
    list.push('complete', 'cancel')
  }
  return list
}

const ROW_BUTTONS = {
  reschedule: { text: 'Reschedule', cls: 'secondary small', label: (t) => `Reschedule ${t}` },
  cancel:     { text: 'Cancel',     cls: 'secondary small', label: (t) => `Cancel appointment for ${t}` },
  approve:    { text: 'Approve',    cls: 'primary inline small', label: (t) => `Approve request for ${t}` },
  reject:     { text: 'Reject',     cls: 'danger small', label: (t) => `Reject request for ${t}` },
  complete:   { text: 'Complete',   cls: 'primary inline small', label: (t) => `Complete appointment for ${t}` },
}

function RowAction({ action, tag, onClick }) {
  const b = ROW_BUTTONS[action]
  return <button type="button" className={b.cls} aria-label={b.label(tag)} onClick={onClick}>{b.text}</button>
}

/** Health Management > Vaccination Records (sketch 5.8, LIMS_03_02). */
export default function VaccinationRecordsPage() {
  const { user } = useAuth()
  const isAdmin = user.role === 'ADMIN'
  const [farm, setFarm] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [flash, setFlash] = useState(null)

  const [month, setMonth] = useState(currentMonth())
  const [day, setDay] = useState(null)

  const [hist, setHist] = useState({ status: '', search: '', page: 1 })
  const [boost, setBoost] = useState({ status: '', search: '', page: 1 })
  const histSearch = useDebouncedValue(hist.search, 300)
  const boostSearch = useDebouncedValue(boost.search, 300)

  const [params, setParams] = useSearchParams()
  const [requesting, setRequesting] = useState(params.get('new') === '1')      // from the dashboard's Quick Action
  useEffect(() => {
    if (params.has('new')) setParams({}, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const [recording, setRecording] = useState(false)
  const [rescheduling, setRescheduling] = useState(null)
  const [deciding, setDeciding] = useState(null)       // { appointment, decision }
  const [completing, setCompleting] = useState(null)
  const [cancelling, setCancelling] = useState(null)
  const [busy, setBusy] = useState(false)

  const farmParams = isAdmin && farm ? { farm_id: farm } : {}
  const farms = useApi(() => (isAdmin ? listFarms({ per_page: 100 }) : Promise.resolve({ data: [] })), [isAdmin])
  const summary = useApi(() => getVaccinationSummary(farmParams), [farm, reloadKey])
  const upcoming = useApi(() => listUpcoming(farmParams), [farm, reloadKey])
  const calendar = useApi(() => getCalendar(month, farmParams), [month, farm, reloadKey])
  const history = useApi(() => listAppointments({ page: hist.page, status: hist.status || undefined, search: histSearch || undefined, ...farmParams }),
    [hist.page, hist.status, histSearch, farm, reloadKey])
  const boosters = useApi(() => listBoosterStatus({ page: boost.page, status: boost.status || undefined, search: boostSearch || undefined, ...farmParams }),
    [boost.page, boost.status, boostSearch, farm, reloadKey])

  const reload = () => setReloadKey((k) => k + 1)
  const done = (text) => {
    setRequesting(false); setRecording(false); setRescheduling(null); setDeciding(null); setCompleting(null)
    setFlash({ type: 'success', text })
    reload()
  }

  async function confirmCancel() {
    setBusy(true)
    try {
      await cancelAppointment(cancelling.appointment_id)
      done(`Appointment for ${cancelling.tag_code} cancelled.`)
    } catch (err) {
      const { fields, message } = describeError(err)
      setFlash({ type: 'error', text: fields.status || message })
    } finally {
      setBusy(false)
      setCancelling(null)
    }
  }

  const s = summary.data
  const rows = history.data?.data ?? []
  const boosterRows = boosters.data?.data ?? []
  const upcomingRows = upcoming.data ?? []

  return (
    <>
      <div className="page-head">
        <div>
          <h2 className="section-title">Vaccination Records</h2>
          <p className="muted">Vaccinations given, boosters due, and appointments with the veterinary clinic.</p>
        </div>
        <div className="head-actions">
          <button type="button" className="secondary" onClick={() => setRecording(true)}>Record vaccination</button>
          <button type="button" className="primary inline" onClick={() => setRequesting(true)}>+ Make appointment</button>
        </div>
      </div>

      {flash && <p className={`notice ${flash.type === 'success' ? 'success' : 'error'}`} role="status">{flash.text}</p>}

      {s && s.awaiting_decision > 0 && (
        <p className="notice warning" role="status">
          {isAdmin
            ? <>{s.awaiting_decision} appointment {s.awaiting_decision === 1 ? 'request is' : 'requests are'} waiting for your decision.{' '}
                <button type="button" className="link-inline" onClick={() => setHist({ status: 'PENDING', search: '', page: 1 })}>Show them</button></>
            : <>{s.awaiting_decision} of your appointment {s.awaiting_decision === 1 ? 'request is' : 'requests are'} waiting for the administrator&apos;s approval.</>}
        </p>
      )}

      {isAdmin && (
        <div className="toolbar">
          <select aria-label="Filter by farm" value={farm} onChange={(e) => { setFarm(e.target.value); setHist((h) => ({ ...h, page: 1 })); setBoost((b) => ({ ...b, page: 1 })) }}>
            <option value="">All farms</option>
            {(farms.data?.data ?? []).map((f) => <option key={f.farm_id} value={f.farm_id}>{f.farm_name}</option>)}
          </select>
        </div>
      )}

      <div className="summary-cards cards-3">
        <SummaryCard label="Total Vaccinations" value={s?.total_vaccinations} />
        <SummaryCard label="Due Soon" value={s?.due_soon} tone="warn" />
        <SummaryCard label="Overdue" value={s?.overdue} tone="bad" />
      </div>

      <div className="vacc-grid">
        <section className="card">
          <h3>Upcoming vaccination appointments</h3>
          {upcomingRows.length === 0
            ? <p className="muted">No upcoming appointments.</p>
            : (
              <ul className="upcoming">
                {upcomingRows.map((a) => (
                  <li key={a.appointment_id}>
                    <span className="date-box"><strong>{Number(a.appointment_date.slice(8))}</strong>{formatDate(a.appointment_date).split(' ')[1]}</span>
                    <span className="upcoming-body">
                      <strong>{a.tag_code}</strong> &middot; {a.vaccine_name}
                      <span className="sub">{a.appointment_time}{a.location_name ? ` at ${a.location_name}` : ''}</span>
                    </span>
                    <AppointmentStatus state={a.calendar_state} />
                  </li>
                ))}
              </ul>
            )}
        </section>

        <section className="card">
          <h3>Vaccination calendar</h3>
          <VaccinationCalendar month={month} appointments={calendar.data ?? []} selectedDay={day}
                               onMonthChange={(m) => { setMonth(m); setDay(null) }} onSelectDay={setDay} />
        </section>
      </div>

      <section className="card">
        <div className="section-head">
          <h3>Appointment history</h3>
          <div className="toolbar tight">
            <input type="search" aria-label="Search appointments" placeholder="Search animal or vaccine" value={hist.search}
                   onChange={(e) => setHist((h) => ({ ...h, search: e.target.value, page: 1 }))} />
            <select aria-label="Filter appointments by status" value={hist.status} onChange={(e) => setHist((h) => ({ ...h, status: e.target.value, page: 1 }))}>
              <option value="">All statuses</option>
              {Object.entries(APPOINTMENT_STATES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
        </div>
        {history.error && <p className="notice error" role="alert">{history.error}</p>}
        <div className="table-wrap flat">
          <table className="data-table">
            <thead>
              <tr><th>Date &amp; time</th><th>Animal</th><th>Vaccine</th><th>Status</th><th>Requested by</th>{isAdmin && <th>Farm</th>}<th>Clinic / remarks</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.appointment_id}>
                  <td>{formatDate(a.appointment_date)}<span className="sub">{a.appointment_time}</span></td>
                  <td>{a.tag_code}{a.animal_name && <span className="sub">{a.animal_name}</span>}</td>
                  <td>{a.vaccine_name}</td>
                  <td><AppointmentStatus state={a.calendar_state} /></td>
                  <td>{a.requested_by_name}<span className="sub">{a.contact_number}</span></td>
                  {isAdmin && <td>{a.farm_name}</td>}
                  <td className="wrap">{a.vet_clinic_name}{a.review_remarks && <span className="sub">{a.review_remarks}</span>}</td>
                  <td className="actions">
                    {actionsFor(a, isAdmin).map((action) => (
                      <RowAction key={action} action={action} tag={a.tag_code}
                                 onClick={() => {
                                   if (action === 'reschedule') setRescheduling(a)
                                   else if (action === 'cancel') setCancelling(a)
                                   else if (action === 'approve') setDeciding({ appointment: a, decision: 'approve' })
                                   else if (action === 'reject') setDeciding({ appointment: a, decision: 'reject' })
                                   else setCompleting(a)
                                 }} />
                    ))}
                  </td>
                </tr>
              ))}
              {!history.loading && rows.length === 0 && <tr><td colSpan={isAdmin ? 8 : 7} className="empty">No appointments found.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination page={history.data?.current_page ?? 1} lastPage={history.data?.last_page ?? 1} total={history.data?.total ?? 0}
                    onPage={(page) => setHist((h) => ({ ...h, page }))} />
      </section>

      <section className="card">
        <div className="section-head">
          <h3>Vaccination status by animal</h3>
          <div className="toolbar tight">
            <input type="search" aria-label="Search vaccinations" placeholder="Search animal or vaccine" value={boost.search}
                   onChange={(e) => setBoost((b) => ({ ...b, search: e.target.value, page: 1 }))} />
            <select aria-label="Filter vaccinations by status" value={boost.status} onChange={(e) => setBoost((b) => ({ ...b, status: e.target.value, page: 1 }))}>
              <option value="">All statuses</option>
              {Object.entries(BOOSTER).map(([value, b]) => <option key={value} value={value}>{b.label}</option>)}
            </select>
          </div>
        </div>
        {boosters.error && <p className="notice error" role="alert">{boosters.error}</p>}
        <div className="table-wrap flat">
          <table className="data-table">
            <thead><tr><th>Animal</th><th>Species</th><th>Vaccine</th><th>Last given</th><th>Booster due</th><th>Status</th></tr></thead>
            <tbody>
              {boosterRows.map((r) => (
                <tr key={`${r.livestock_id}-${r.vaccine_name}`}>
                  <td>{r.tag_code}{r.animal_name && <span className="sub">{r.animal_name}</span>}</td>
                  <td>{SPECIES[r.species]}</td>
                  <td>{r.vaccine_name}</td>
                  <td>{formatDate(r.administered_on)}</td>
                  <td>{r.booster_due_date ? formatDate(r.booster_due_date) : 'No booster'}</td>
                  <td><span className={`status status-${BOOSTER[r.status].tone}`}>{BOOSTER[r.status].label}</span></td>
                </tr>
              ))}
              {!boosters.loading && boosterRows.length === 0 && <tr><td colSpan={6} className="empty">No vaccination records found.</td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination page={boosters.data?.current_page ?? 1} lastPage={boosters.data?.last_page ?? 1} total={boosters.data?.total ?? 0}
                    onPage={(page) => setBoost((b) => ({ ...b, page }))} />
      </section>

      {requesting && <AppointmentFormModal onClose={() => setRequesting(false)} onSaved={done} />}
      {recording && <RecordVaccinationModal onClose={() => setRecording(false)} onSaved={done} />}
      {rescheduling && <RescheduleModal appointment={rescheduling} onClose={() => setRescheduling(null)} onSaved={done} />}
      {deciding && <DecisionModal appointment={deciding.appointment} decision={deciding.decision} onClose={() => setDeciding(null)} onSaved={done} />}
      {completing && (
        <RecordVaccinationModal
          appointment={completing}
          animal={{ livestock_id: completing.livestock_id, tag_code: completing.tag_code, name: completing.animal_name, species: completing.species }}
          onClose={() => setCompleting(null)}
          onSaved={done}
        />
      )}
      {cancelling && (
        <ConfirmDialog
          title="Cancel this appointment?"
          message={`The ${cancelling.vaccine_name} appointment for ${cancelling.tag_code} on ${formatDate(cancelling.appointment_date)} will be cancelled${isAdmin ? ' and the farmer will be told' : ''}.`}
          confirmLabel="Yes, cancel appointment"
          danger
          busy={busy}
          onCancel={() => setCancelling(null)}
          onConfirm={confirmCancel}
        />
      )}
    </>
  )
}
