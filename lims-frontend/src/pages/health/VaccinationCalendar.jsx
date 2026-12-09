import AppointmentStatus, { APPOINTMENT_STATES } from '../../components/AppointmentStatus'
import { buildMonthGrid, monthLabel, shiftMonth } from '../../utils/calendar'
import { formatDate } from '../../utils/livestock'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const LEGEND = ['APPROVED', 'PENDING', 'OVERDUE']          // LIMS_03_02_07

/** Month calendar of pending / approved / overdue appointments (sketch 5.8, LIMS_03_02_06). */
export default function VaccinationCalendar({ month, appointments, selectedDay, onMonthChange, onSelectDay }) {
  const byDay = {}
  for (const a of appointments) (byDay[a.appointment_date] ??= []).push(a)
  const selected = selectedDay ? byDay[selectedDay] ?? [] : []

  return (
    <div className="calendar">
      <div className="calendar-head">
        <button type="button" className="secondary small" aria-label="Previous month" onClick={() => onMonthChange(shiftMonth(month, -1))}>&lsaquo;</button>
        <strong aria-live="polite">{monthLabel(month)}</strong>
        <button type="button" className="secondary small" aria-label="Next month" onClick={() => onMonthChange(shiftMonth(month, 1))}>&rsaquo;</button>
      </div>

      <table className="calendar-grid">
        <thead><tr>{WEEKDAYS.map((d) => <th key={d} scope="col">{d}</th>)}</tr></thead>
        <tbody>
          {buildMonthGrid(month).map((week) => (
            <tr key={week.find(Boolean) ?? week.join()}>
              {week.map((day, i) => {
                if (!day) return <td key={i} className="calendar-empty" />
                const items = byDay[day] ?? []
                const label = `${formatDate(day)}${items.length ? `, ${items.length} ${items.length === 1 ? 'appointment' : 'appointments'}` : ''}`
                return (
                  <td key={day}>
                    <button type="button" className={`calendar-day${day === selectedDay ? ' selected' : ''}`}
                            aria-label={label} aria-pressed={day === selectedDay} onClick={() => onSelectDay(day === selectedDay ? null : day)}>
                      <span>{Number(day.slice(8))}</span>
                      <span className="dots" aria-hidden="true">
                        {[...new Set(items.map((a) => a.calendar_state))].map((state) => <i key={state} className={`dot dot-${state.toLowerCase()}`} />)}
                      </span>
                    </button>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>

      <ul className="legend" aria-label="Legend">
        {LEGEND.map((state) => <li key={state}><i className={`dot dot-${state.toLowerCase()}`} aria-hidden="true" /> {APPOINTMENT_STATES[state]}</li>)}
      </ul>

      {selectedDay && (
        <div className="day-list">
          <h4>{formatDate(selectedDay)}</h4>
          {selected.length === 0
            ? <p className="muted">No appointments on this day.</p>
            : <ul>{selected.map((a) => (
                <li key={a.appointment_id}>
                  <span>{a.appointment_time}</span>
                  <span><strong>{a.tag_code}</strong> &middot; {a.vaccine_name}</span>
                  <AppointmentStatus state={a.calendar_state} />
                </li>
              ))}</ul>}
        </div>
      )}
    </div>
  )
}
