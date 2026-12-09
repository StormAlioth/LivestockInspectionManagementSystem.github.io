import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { AuthProvider } from '../auth/AuthContext'
import api from '../api/client'
import { currentMonth, shiftMonth } from '../utils/calendar'
import { todayISO } from '../utils/livestock'

vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }, getCsrfCookie: vi.fn().mockResolvedValue({}) }
})

const FARMER = { user_id: 2, full_name: 'Ahmad Farhan', username: 'ahmad', email: 'a@x.test', role: 'FARMER', farm_id: 1, awaiting_farm: false }
const ADMIN = { user_id: 1, full_name: 'Nur Aisyah', username: 'admin', email: 'admin@x.test', role: 'ADMIN', farm_id: null, awaiting_farm: false }

const iso = (offsetDays) => { const d = new Date(); d.setDate(d.getDate() + offsetDays); return todayISO(d) }
const THIS_MONTH = currentMonth()
const day = (n) => `${THIS_MONTH}-${String(n).padStart(2, '0')}`

const appt = (over) => ({
  appointment_id: 1, livestock_id: 1, tag_code: 'COW-001', animal_name: 'Bella', species: 'COW', farm_id: 1, farm_name: 'Ladang Berkat',
  vaccine_type_id: 1, vaccine_name: 'Foot-and-Mouth Disease (FMD)', appointment_date: iso(10), appointment_time: '09:00', location_id: null, location_name: null,
  contact_number: '012-3456789', notes: null, status: 'PENDING', calendar_state: 'PENDING', requested_by: 2, requested_by_name: 'Ahmad Farhan',
  reviewed_by_name: null, reviewed_at: null, vet_clinic_name: null, review_remarks: null, ...over,
})
const PENDING  = appt({ appointment_id: 1 })
const APPROVED = appt({ appointment_id: 2, tag_code: 'COW-002', animal_name: 'Comel', livestock_id: 2, status: 'APPROVED', calendar_state: 'APPROVED', appointment_date: iso(5), appointment_time: '10:30', vet_clinic_name: 'Klinik Veterinar Jitra', review_remarks: 'Clinic confirmed' })
const OVERDUE_APPROVED = appt({ appointment_id: 4, tag_code: 'CHK-F1-01', animal_name: 'Broiler Batch 1', livestock_id: 7, species: 'CHICKEN', vaccine_type_id: 4, vaccine_name: 'Newcastle Disease (ND)', status: 'APPROVED', calendar_state: 'OVERDUE', appointment_date: iso(-8), vet_clinic_name: 'Klinik Veterinar Jitra' })
const OVERDUE_PENDING  = appt({ appointment_id: 8, tag_code: 'GOAT-001', animal_name: 'Putih', livestock_id: 6, species: 'GOAT', vaccine_type_id: 3, vaccine_name: 'Brucellosis', status: 'PENDING', calendar_state: 'OVERDUE', appointment_date: iso(-2) })
const REJECTED  = appt({ appointment_id: 3, tag_code: 'GOAT-101', status: 'REJECTED', calendar_state: 'REJECTED', review_remarks: 'Vet advises waiting', appointment_date: iso(7) })
const HISTORY = [PENDING, APPROVED, OVERDUE_APPROVED, OVERDUE_PENDING, REJECTED]

const SUMMARY = { total_vaccinations: 8, due_soon: 2, overdue: 1, awaiting_decision: 2 }
const BOOSTERS = [
  { livestock_id: 2, tag_code: 'COW-002', animal_name: 'Comel', species: 'COW', farm_name: 'Ladang Berkat', vaccine_name: 'Foot-and-Mouth Disease (FMD)', administered_on: '2025-09-12', booster_due_date: '2026-09-13', status: 'OVERDUE' },
  { livestock_id: 1, tag_code: 'COW-001', animal_name: 'Bella', species: 'COW', farm_name: 'Ladang Berkat', vaccine_name: 'Foot-and-Mouth Disease (FMD)', administered_on: '2026-05-10', booster_due_date: '2026-11-07', status: 'DUE_SOON' },
  { livestock_id: 6, tag_code: 'GOAT-001', animal_name: 'Putih', species: 'GOAT', farm_name: 'Ladang Berkat', vaccine_name: 'Brucellosis', administered_on: '2026-07-01', booster_due_date: null, status: 'UP_TO_DATE' },
]
const VACCINES = [
  { vaccine_type_id: 1, name: 'Foot-and-Mouth Disease (FMD)', species: 'COW', booster_interval_days: 180 },
  { vaccine_type_id: 2, name: 'Hemorrhagic Septicemia (HS)', species: 'COW', booster_interval_days: null },
]
const ANIMALS = [
  { livestock_id: 1, farm_id: 1, farm_name: 'Ladang Berkat', tag_code: 'COW-001', name: 'Bella', species: 'COW' },
  { livestock_id: 2, farm_id: 1, farm_name: 'Ladang Berkat', tag_code: 'COW-002', name: 'Comel', species: 'COW' },
]
const page = (data) => ({ data, total: data.length, current_page: 1, last_page: 1 })

function mockApi({ me = FARMER, history = HISTORY, upcoming = [PENDING, APPROVED], calendar = [], summary = SUMMARY } = {}) {
  api.get.mockImplementation((url) => {
    if (url === '/api/me') return Promise.resolve({ data: { user: me } })
    if (url === '/api/vaccinations/summary') return Promise.resolve({ data: { summary } })
    if (url === '/api/vaccinations/appointments/upcoming') return Promise.resolve({ data: { data: upcoming } })
    if (url === '/api/vaccinations/appointments/calendar') return Promise.resolve({ data: { data: calendar } })
    if (url === '/api/vaccinations/appointments') return Promise.resolve({ data: page(history) })
    if (url === '/api/vaccinations/status') return Promise.resolve({ data: page(BOOSTERS) })
    if (url === '/api/vaccine-types') return Promise.resolve({ data: { data: VACCINES } })
    if (url === '/api/livestock') return Promise.resolve({ data: page(ANIMALS) })
    if (url === '/api/farm-locations') return Promise.resolve({ data: { data: [{ location_id: 1, name: 'Barn A', location_type: 'BARN' }] } })
    if (url === '/api/admin/farms') return Promise.resolve({ data: page([{ farm_id: 1, farm_name: 'Ladang Berkat' }]) })
    return Promise.reject({ response: { status: 404, data: { message: 'Not found' } } })
  })
}

const renderPage = () => render(<MemoryRouter initialEntries={['/health/vaccinations']}><AuthProvider><App /></AuthProvider></MemoryRouter>)
const historyRow = async (tag) => (await screen.findAllByText(tag)).map((n) => n.closest('tr')).find(Boolean)
const histTable = async () => (await screen.findByRole('heading', { name: 'Appointment history' })).closest('section')

beforeEach(() => { vi.clearAllMocks() })

describe('summary and lists', () => {
  it('shows Total Vaccinations, Due Soon and Overdue cards', async () => {
    mockApi()
    renderPage()
    for (const [label, value] of [['Total Vaccinations', '8'], ['Due Soon', '2'], ['Overdue', '1']]) {
      expect(await within(await screen.findByRole('group', { name: label })).findByText(value)).toBeInTheDocument()
    }
  })

  it('lists upcoming appointments with date, time, animal, vaccine and status', async () => {
    mockApi()
    renderPage()
    const section = (await screen.findByRole('heading', { name: 'Upcoming vaccination appointments' })).closest('section')
    const items = await within(section).findAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(items[0]).toHaveTextContent('COW-001')
    expect(items[0]).toHaveTextContent('09:00')
    expect(items[0]).toHaveTextContent('Pending')
    expect(items[1]).toHaveTextContent('10:30')
    expect(items[1]).toHaveTextContent('Approved')
  })

  it('says so when there is nothing coming up', async () => {
    mockApi({ upcoming: [] })
    renderPage()
    expect(await screen.findByText('No upcoming appointments.')).toBeInTheDocument()
  })

  it('shows overdue appointments as "Overdue" even though their stored status is approved/pending', async () => {
    mockApi()
    renderPage()
    const table = await histTable()
    const row = (await within(table).findByText('CHK-F1-01')).closest('tr')
    expect(within(row).getByText('Overdue')).toBeInTheDocument()
    expect(within(row).queryByText('Approved')).not.toBeInTheDocument()
  })

  it('sends the status filter and search to the server', async () => {
    mockApi()
    renderPage()
    const user = userEvent.setup()
    await histTable()

    await user.selectOptions(screen.getByLabelText('Filter appointments by status'), 'OVERDUE')
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/vaccinations/appointments', { params: expect.objectContaining({ status: 'OVERDUE' }) }))
    await user.type(screen.getByRole('searchbox', { name: 'Search appointments' }), 'cow')
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/vaccinations/appointments', { params: expect.objectContaining({ search: 'cow' }) }))
  })

  it('shows the booster status table with a readable status and "No booster"', async () => {
    mockApi()
    renderPage()
    const section = (await screen.findByRole('heading', { name: 'Vaccination status by animal' })).closest('section')
    const overdue = (await within(section).findByText('COW-002')).closest('tr')
    expect(within(overdue).getByText('Overdue')).toBeInTheDocument()
    const goat = within(section).getByText('GOAT-001').closest('tr')
    expect(within(goat).getByText('No booster')).toBeInTheDocument()
    expect(within(goat).getByText('Up to date')).toBeInTheDocument()

    await userEvent.setup().selectOptions(screen.getByLabelText('Filter vaccinations by status'), 'DUE_SOON')
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/vaccinations/status', { params: expect.objectContaining({ status: 'DUE_SOON' }) }))
  })
})

describe('calendar', () => {
  it('marks days that have appointments and lists them when a day is chosen', async () => {
    mockApi({ calendar: [appt({ appointment_id: 1, appointment_date: day(15) }), appt({ appointment_id: 2, tag_code: 'COW-002', status: 'APPROVED', calendar_state: 'APPROVED', appointment_date: day(15), appointment_time: '14:00' }), appt({ appointment_id: 9, calendar_state: 'OVERDUE', appointment_date: day(3) })] })
    renderPage()
    const user = userEvent.setup()

    const busyDay = await screen.findByRole('button', { name: /15 .*2 appointments/ })
    expect(screen.getByRole('button', { name: /3 .*1 appointment$/ })).toBeInTheDocument()
    const emptyDays = screen.getAllByRole('button', { name: /^\d+ \w+ \d{4}$/ })                       // days with nothing say no count
    expect(emptyDays.length).toBeGreaterThan(20)
    expect(emptyDays.every((b) => !/appointment/.test(b.getAttribute('aria-label')))).toBe(true)

    await user.click(busyDay)
    const list = screen.getByRole('heading', { level: 4 }).closest('div')
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
    expect(list).toHaveTextContent('14:00')
  })

  it('has a legend for Approved, Pending and Overdue', async () => {
    mockApi()
    renderPage()
    const legend = await screen.findByRole('list', { name: 'Legend' })
    for (const word of ['Approved', 'Pending', 'Overdue']) expect(legend).toHaveTextContent(word)
  })

  it('loads the next month when the arrow is pressed', async () => {
    mockApi()
    renderPage()
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Next month' }))
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/vaccinations/appointments/calendar', { params: expect.objectContaining({ month: shiftMonth(THIS_MONTH, 1) }) }))
  })
})

describe('what each role can do with an appointment', () => {
  const buttonsIn = (row) => within(row).queryAllByRole('button').map((b) => b.textContent)

  it('farmer: reschedule or cancel a pending one; nothing on an approved one', async () => {
    mockApi()
    renderPage()
    const table = await histTable()
    expect(buttonsIn((await within(table).findByText('COW-001')).closest('tr'))).toEqual(['Reschedule', 'Cancel'])
    expect(buttonsIn(within(table).getByText('COW-002').closest('tr'))).toEqual([])
    expect(buttonsIn(within(table).getByText('GOAT-101').closest('tr'))).toEqual([])
  })

  it('admin: approve or reject pending; complete or cancel approved; no approving a date that has passed', async () => {
    mockApi({ me: ADMIN })
    renderPage()
    const table = await histTable()
    expect(buttonsIn((await within(table).findByText('COW-001')).closest('tr'))).toEqual(['Reschedule', 'Cancel', 'Approve', 'Reject'])
    expect(buttonsIn(within(table).getByText('COW-002').closest('tr'))).toEqual(['Complete', 'Cancel'])
    expect(buttonsIn(within(table).getByText('GOAT-001').closest('tr'))).toEqual(['Reschedule', 'Cancel', 'Reject'])    // overdue + pending: cannot approve
  })

  it('tells the admin how many requests wait, and the button shows only those', async () => {
    mockApi({ me: ADMIN })
    renderPage()
    expect(await screen.findByText(/2 appointment requests are waiting for your decision/)).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Show them' }))
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/vaccinations/appointments', { params: expect.objectContaining({ status: 'PENDING' }) }))
    expect(screen.getByLabelText('Filter appointments by status')).toHaveValue('PENDING')
  })

  it('tells a farmer his requests are waiting for approval', async () => {
    mockApi()
    renderPage()
    expect(await screen.findByText(/waiting for the administrator's approval/)).toBeInTheDocument()
  })
})

describe('requesting an appointment', () => {
  async function open(user) {
    await user.click(await screen.findByRole('button', { name: '+ Make appointment' }))
    return screen.findByRole('dialog', { name: 'Request vaccination appointment' })
  }

  it('picks the animal first, then offers only the vaccines that suit it', async () => {
    mockApi()
    renderPage()
    const user = userEvent.setup()
    const dialog = await open(user)

    expect(within(dialog).getByLabelText('Vaccine type')).toBeDisabled()
    await user.selectOptions(await within(dialog).findByLabelText('Animal ID'), '1')
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/vaccine-types', { params: { species: 'COW' } }))
    await waitFor(() => expect(within(dialog).getByLabelText('Vaccine type')).toBeEnabled())
    expect(within(dialog).getByRole('option', { name: 'Foot-and-Mouth Disease (FMD)' })).toBeInTheDocument()
  })

  it('submits animal, vaccine, date, time, location, contact and notes', async () => {
    mockApi()
    api.post.mockResolvedValue({ data: { appointment: PENDING } })
    renderPage()
    const user = userEvent.setup()
    const dialog = await open(user)

    await user.selectOptions(await within(dialog).findByLabelText('Animal ID'), '1')
    await waitFor(() => expect(within(dialog).getByLabelText('Vaccine type')).toBeEnabled())
    await user.selectOptions(within(dialog).getByLabelText('Vaccine type'), '1')
    await user.type(within(dialog).getByLabelText('Date'), iso(12))
    await user.type(within(dialog).getByLabelText('Time'), '09:30')
    await user.selectOptions(await within(dialog).findByRole('combobox', { name: 'Farm location' }), '1')
    await user.type(within(dialog).getByLabelText('Contact number'), '012-3456789')
    await user.type(within(dialog).getByLabelText('Notes (optional)'), 'Please bring the booster')
    await user.click(within(dialog).getByRole('button', { name: 'Submit request' }))

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/vaccinations/appointments', {
      livestock_id: 1, vaccine_type_id: 1, appointment_date: iso(12), appointment_time: '09:30', location_id: 1,
      contact_number: '012-3456789', notes: 'Please bring the booster',
    }))
    expect(await screen.findByText(/Appointment requested/)).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('keeps the form open and shows the server message next to the right field', async () => {
    mockApi()
    api.post.mockRejectedValue({ response: { status: 422, data: { message: 'x', errors: { appointment_date: ['This animal already has a pending or approved appointment for this vaccine on that date.'] } } } })
    renderPage()
    const user = userEvent.setup()
    const dialog = await open(user)

    await user.click(within(dialog).getByRole('button', { name: 'Submit request' }))

    expect(await within(dialog).findByText(/already has a pending or approved appointment/)).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('does nothing when the request is cancelled', async () => {
    mockApi()
    renderPage()
    const user = userEvent.setup()
    const dialog = await open(user)
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()
  })
})

describe('changing and deciding on appointments', () => {
  it('reschedules a pending appointment', async () => {
    mockApi()
    api.patch.mockResolvedValue({ data: { appointment: PENDING } })
    renderPage()
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Reschedule COW-001' }))
    const dialog = await screen.findByRole('dialog', { name: 'Reschedule: COW-001' })
    expect(within(dialog).getByLabelText('New date')).toHaveValue(PENDING.appointment_date)
    const date = within(dialog).getByLabelText('New date')
    await user.clear(date)
    await user.type(date, iso(20))
    await user.click(within(dialog).getByRole('button', { name: 'Save new time' }))

    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/api/vaccinations/appointments/1', { appointment_date: iso(20), appointment_time: '09:00' }))
    expect(await screen.findByText('Appointment for COW-001 moved.')).toBeInTheDocument()
  })

  it('asks before cancelling, then cancels', async () => {
    mockApi()
    api.post.mockResolvedValue({ data: { appointment: PENDING } })
    renderPage()
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Cancel appointment for COW-001' }))
    const dialog = await screen.findByRole('dialog', { name: 'Cancel this appointment?' })
    expect(api.post).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: 'Yes, cancel appointment' }))

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/vaccinations/appointments/1/cancel'))
    expect(await screen.findByText('Appointment for COW-001 cancelled.')).toBeInTheDocument()
  })

  it('shows the server reason when a cancel is refused', async () => {
    mockApi()
    api.post.mockRejectedValue({ response: { status: 422, data: { message: 'x', errors: { status: ['Only pending appointments can be cancelled.'] } } } })
    renderPage()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Cancel appointment for COW-001' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Yes, cancel appointment' }))
    expect(await screen.findByText('Only pending appointments can be cancelled.')).toBeInTheDocument()
  })

  it('admin approves, recording the clinic that confirmed', async () => {
    mockApi({ me: ADMIN })
    api.post.mockResolvedValue({ data: { appointment: PENDING } })
    renderPage()
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Approve request for COW-001' }))
    const dialog = await screen.findByRole('dialog', { name: 'Approve request: COW-001' })
    expect(dialog).toHaveTextContent('Contact the veterinary clinic first')
    await user.type(within(dialog).getByLabelText('Veterinary clinic'), 'Klinik Veterinar Jitra')
    await user.type(within(dialog).getByLabelText('Remarks (optional)'), 'Confirmed by phone')
    await user.click(within(dialog).getByRole('button', { name: 'Approve request' }))

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/vaccinations/appointments/1/approve', { vet_clinic_name: 'Klinik Veterinar Jitra', review_remarks: 'Confirmed by phone' }))
    expect(await screen.findByText('Appointment for COW-001 approved.')).toBeInTheDocument()
  })

  it('admin rejects with a reason', async () => {
    mockApi({ me: ADMIN })
    api.post.mockResolvedValue({ data: { appointment: PENDING } })
    renderPage()
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Reject request for COW-001' }))
    const dialog = await screen.findByRole('dialog', { name: 'Reject request: COW-001' })
    await user.type(within(dialog).getByLabelText('Reason'), 'Clinic is fully booked')
    await user.click(within(dialog).getByRole('button', { name: 'Reject request' }))

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/vaccinations/appointments/1/reject', { vet_clinic_name: null, review_remarks: 'Clinic is fully booked' }))
  })

  it('shows "already decided" when another admin got there first', async () => {
    mockApi({ me: ADMIN })
    api.post.mockRejectedValue({ response: { status: 422, data: { message: 'x', errors: { status: ['This request has already been decided or cancelled. Please reload the page.'] } } } })
    renderPage()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Approve request for COW-001' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('Veterinary clinic'), 'X')
    await user.click(within(dialog).getByRole('button', { name: 'Approve request' }))
    expect(await within(dialog).findByText(/already been decided or cancelled/)).toBeInTheDocument()
  })
})

describe('recording vaccinations', () => {
  it('completes an approved appointment: vaccine fixed, booster suggested from its interval', async () => {
    mockApi({ me: ADMIN, history: [{ ...APPROVED, appointment_date: iso(-1) }] })
    api.post.mockResolvedValue({ data: { vaccination_id: 5 } })
    api.get.mockImplementation(((orig) => (url, cfg) => (url === '/api/vaccine-types' ? Promise.resolve({ data: { data: VACCINES } }) : orig(url, cfg)))(api.get.getMockImplementation()))
    renderPage()
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Complete appointment for COW-002' }))
    const dialog = await screen.findByRole('dialog', { name: 'Complete appointment: COW-002' })
    await waitFor(() => expect(within(dialog).getByLabelText('Vaccine type')).toHaveValue('1'))
    expect(within(dialog).getByLabelText('Vaccine type')).toBeDisabled()
    expect(within(dialog).getByLabelText('Given by (vet or staff)')).toHaveValue('Klinik Veterinar Jitra')
    await waitFor(() => expect(within(dialog).getByLabelText('Booster due date')).not.toHaveValue(''))   // 180-day interval

    await user.type(within(dialog).getByLabelText('Dosage'), '2 ml')
    await user.click(within(dialog).getByRole('button', { name: 'Save vaccination' }))

    await waitFor(() => expect(api.post).toHaveBeenCalled())
    const [url, sent] = api.post.mock.calls[0]
    expect(url).toBe('/api/livestock/2/vaccinations')
    expect(sent).toMatchObject({ vaccine_type_id: 1, appointment_id: 2, dosage: '2 ml', administered_by: 'Klinik Veterinar Jitra' })
    const given = new Date(sent.administered_on); given.setDate(given.getDate() + 180)
    expect(sent.booster_due_date).toBe(todayISO(new Date(given.getFullYear(), given.getMonth(), given.getDate())))
    expect(await screen.findByText(/appointment for COW-002 completed/)).toBeInTheDocument()
  })

  it('logs a past vaccination with "No booster needed"', async () => {
    mockApi()
    api.post.mockResolvedValue({ data: { vaccination_id: 6 } })
    renderPage()
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Record vaccination' }))
    const dialog = await screen.findByRole('dialog', { name: 'Record vaccination' })
    await user.selectOptions(await within(dialog).findByLabelText('Animal ID'), '1')
    await waitFor(() => expect(within(dialog).getByLabelText('Vaccine type')).toBeEnabled())
    await user.selectOptions(within(dialog).getByLabelText('Vaccine type'), '2')
    await user.click(within(dialog).getByLabelText('No booster needed'))
    expect(within(dialog).getByLabelText('Booster due date')).toBeDisabled()
    await user.click(within(dialog).getByRole('button', { name: 'Save vaccination' }))

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/livestock/1/vaccinations', expect.objectContaining({ vaccine_type_id: 2, booster_due_date: null })))
    expect(api.post.mock.calls[0][1]).not.toHaveProperty('appointment_id')
  })

  it('shows the server message when the dose is refused', async () => {
    mockApi()
    api.post.mockRejectedValue({ response: { status: 422, data: { message: 'x', errors: { vaccine_type_id: ['This vaccine is not meant for this species.'] } } } })
    renderPage()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Record vaccination' }))
    const dialog = await screen.findByRole('dialog')
    await user.selectOptions(await within(dialog).findByLabelText('Animal ID'), '1')
    await waitFor(() => expect(within(dialog).getByLabelText('Vaccine type')).toBeEnabled())
    await user.click(within(dialog).getByRole('button', { name: 'Save vaccination' }))
    expect(await within(dialog).findByText('This vaccine is not meant for this species.')).toBeInTheDocument()
  })
})

describe('animal profile', () => {
  it('lists the vaccination history of the animal', async () => {
    mockApi()
    api.get.mockImplementation(((orig) => (url, cfg) => {
      if (url === '/api/livestock/1') return Promise.resolve({ data: { livestock: { ...ANIMALS[0], breed: 'Brahman', gender: 'FEMALE', quantity: 1, birth_date: '2023-01-01', acquisition_date: '2024-01-01', health_status: 'HEALTHY', location_name: null, latest_weight_kg: 448, latest_weight_date: '2026-10-01', birth_date_is_estimated: true, created_by_name: 'Ahmad' } } })
      if (url === '/api/livestock/1/weights') return Promise.resolve({ data: { data: [] } })
      if (url === '/api/livestock/1/vaccinations') return Promise.resolve({ data: { data: [{ vaccination_id: 3, vaccine_name: 'Foot-and-Mouth Disease (FMD)', administered_on: '2026-05-10', dosage: '2 ml', administered_by: 'Dr. Azman', booster_due_date: '2026-11-06', recorded_by: 'Nur Aisyah' }] } })
      return orig(url, cfg)
    })(api.get.getMockImplementation()))
    render(<MemoryRouter initialEntries={['/livestock/1']}><AuthProvider><App /></AuthProvider></MemoryRouter>)

    const section = (await screen.findByRole('heading', { name: 'Vaccination history' })).closest('section')
    const row = (await within(section).findByText('Foot-and-Mouth Disease (FMD)')).closest('tr')
    expect(row).toHaveTextContent('2 ml')
    expect(row).toHaveTextContent('Dr. Azman')
    expect(row).toHaveTextContent('Nur Aisyah')
    expect(screen.getByRole('button', { name: 'Record vaccination' })).toBeInTheDocument()
  })
})
