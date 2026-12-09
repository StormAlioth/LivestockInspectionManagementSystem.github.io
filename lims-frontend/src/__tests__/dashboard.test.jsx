import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { AuthProvider } from '../auth/AuthContext'
import api from '../api/client'

vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }, getCsrfCookie: vi.fn().mockResolvedValue({}) }
})

const FARMER = { user_id: 2, full_name: 'Ahmad Farhan', username: 'ahmad', email: 'a@x.test', role: 'FARMER', farm_id: 1, awaiting_farm: false }
const WAITING = { ...FARMER, farm_id: null, awaiting_farm: true }
const ADMIN = { user_id: 1, full_name: 'Nur Aisyah', username: 'admin', email: 'admin@x.test', role: 'ADMIN', farm_id: null, awaiting_farm: false }

const pad = (n) => String(n).padStart(2, '0')
const stamp = (minutes) => { const d = new Date(Date.now() - minutes * 60000); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` }
const dayStamp = (daysAgo) => `${stamp(daysAgo * 1440).slice(0, 10)} 00:00:00`

const DASH = {
  livestock: { GOAT: { animals: 4, records: 4 }, CHICKEN: { animals: 50, records: 1 }, COW: { animals: 8, records: 8 }, total_animals: 62 },
  health: { attention: 2, by_status: { SICK: 1, UNDER_TREATMENT: 1, QUARANTINED: 0 } },
  vaccination: { due_soon: 3, overdue: 1, needs_action: 4 },
  appointments: { upcoming: 1, awaiting_decision: 1 },
  alerts: [
    { type: 'HEALTH', label: 'Sick', livestock_id: 4, tag_code: 'COW-017', animal_name: 'Mawar', at: stamp(120) },
    { type: 'VET', label: 'Appointment overdue: Brucellosis', livestock_id: 6, tag_code: 'GOAT-003', animal_name: null, at: dayStamp(3) },
    { type: 'VACCINATION', label: 'Booster overdue: Newcastle Disease (ND)', livestock_id: 7, tag_code: 'CHICKEN-001', animal_name: null, at: dayStamp(10) },
  ],
  admin: null,
}
const ADMIN_DASH = { ...DASH, admin: { farmers_waiting: 2 } }
const ANIMAL = { livestock_id: 1, farm_id: 1, farm_name: 'F', tag_code: 'GOAT-001', name: 'Putih', species: 'GOAT', breed: 'Boer', gender: 'MALE', quantity: 1, birth_date: '2025-01-01', acquisition_date: '2025-06-01', health_status: 'HEALTHY', location_id: null, location_name: null, latest_weight_kg: 55, latest_weight_date: '2026-10-01', last_inspected_at: null }
const page = (data) => ({ data, total: data.length, current_page: 1, last_page: 1 })

function mockApi({ me = FARMER, dash = DASH, fail = false } = {}) {
  api.get.mockImplementation((url) => {
    if (url === '/api/me') return Promise.resolve({ data: { user: me } })
    if (url === '/api/dashboard') return fail ? Promise.reject({ response: { status: 500, data: { message: 'Server error' } } }) : Promise.resolve({ data: dash })
    if (url === '/api/admin/farms') return Promise.resolve({ data: page([{ farm_id: 1, farm_name: 'Ladang Berkat' }, { farm_id: 2, farm_name: 'Ladang Sejahtera' }]) })
    if (url === '/api/notifications/unread-count') return Promise.resolve({ data: { total: 0, by_category: {} } })
    if (url === '/api/livestock') return Promise.resolve({ data: page([ANIMAL]) })
    if (url === '/api/vaccine-types' || url === '/api/farm-locations') return Promise.resolve({ data: { data: [] } })
    return Promise.resolve({ data: { ...page([]), summary: {} } })           // other pages: empty but well-formed
  })
}

const renderAt = (path = '/') => render(<MemoryRouter initialEntries={[path]}><AuthProvider><App /></AuthProvider></MemoryRouter>)

beforeEach(() => { vi.clearAllMocks() })

describe('livestock cards', () => {
  it('shows goats, chickens (as birds, with their batches) and cows, each linking to that species', async () => {
    mockApi()
    renderAt()
    const goat = await screen.findByRole('link', { name: 'Goat: 4 animals' })
    expect(goat).toHaveAttribute('href', '/livestock?species=GOAT')
    expect(within(goat).getByText('4')).toBeInTheDocument()
    const chicken = screen.getByRole('link', { name: 'Chicken: 50 animals in 1 batch' })
    expect(chicken).toHaveTextContent('1 batch')
    expect(chicken).toHaveAttribute('href', '/livestock?species=CHICKEN')
    expect(screen.getByRole('link', { name: 'Cow: 8 animals' })).toHaveAttribute('href', '/livestock?species=COW')
  })

  it('uses the singular for exactly one animal and shows 0 for none', async () => {
    mockApi({ dash: { ...DASH, livestock: { GOAT: { animals: 1, records: 1 }, CHICKEN: { animals: 0, records: 0 }, COW: { animals: 0, records: 0 }, total_animals: 1 } } })
    renderAt()
    expect(await screen.findByRole('link', { name: 'Goat: 1 animal' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Cow: 0 animals' })).toBeInTheDocument()
  })
})

describe('Sick, Vaccination and Vet Visit cards', () => {
  it('show their numbers with a plain explanation, and link to the page behind them', async () => {
    mockApi()
    renderAt()
    const sick = await screen.findByRole('link', { name: 'Sick: 2 animals need attention' })
    expect(sick).toHaveTextContent('1 sick, 1 under treatment')
    expect(sick).toHaveAttribute('href', '/health/inspections')
    const vacc = screen.getByRole('link', { name: 'Vaccination: 4 need action' })
    expect(vacc).toHaveTextContent('3 due soon, 1 overdue')
    expect(vacc).toHaveAttribute('href', '/health/vaccinations')
    const vet = screen.getByRole('link', { name: 'Vet visit: 1 coming up' })
    expect(vet).toHaveTextContent('1 waiting for approval')
    expect(vet).toHaveAttribute('href', '/health/vaccinations')
  })

  it('says "none right now" when nothing is sick', async () => {
    mockApi({ dash: { ...DASH, health: { attention: 0, by_status: { SICK: 0, UNDER_TREATMENT: 0, QUARANTINED: 0 } } } })
    renderAt()
    const sick = await screen.findByRole('link', { name: 'Sick: 0 animals need attention' })
    expect(sick).toHaveTextContent('none right now')
  })
})

describe('quick actions', () => {
  it('offers New, Health, Vet and Report', async () => {
    mockApi()
    renderAt()
    const panel = (await screen.findByRole('heading', { name: 'Quick Action' })).closest('section')
    expect(within(panel).getByRole('link', { name: '+ New livestock' })).toHaveAttribute('href', '/livestock?add=1')
    expect(within(panel).getByRole('link', { name: 'Health' })).toHaveAttribute('href', '/health/inspections')
    expect(within(panel).getByRole('link', { name: 'Vet appointment' })).toHaveAttribute('href', '/health/vaccinations?new=1')
    expect(within(panel).getByRole('link', { name: 'Report' })).toHaveAttribute('href', '/reports')
  })

  it('disables "New livestock" for a farmer who has no farm yet', async () => {
    mockApi({ me: WAITING })
    renderAt()
    const panel = (await screen.findByRole('heading', { name: 'Quick Action' })).closest('section')
    expect(within(panel).queryByRole('link', { name: '+ New livestock' })).not.toBeInTheDocument()
    expect(within(panel).getByText('+ New livestock')).toHaveAttribute('aria-disabled', 'true')
  })
})

describe('recent alerts', () => {
  it('lists each alert with its animal, what is wrong, and how long ago', async () => {
    mockApi()
    renderAt()
    const panel = (await screen.findByRole('heading', { name: 'Recent Alert' })).closest('section')
    const items = await within(panel).findAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(items[0]).toHaveTextContent('COW-017')
    expect(within(items[0]).getByText('Sick')).toHaveClass('status-bad')
    expect(items[0]).toHaveTextContent('2 hours ago')
    expect(items[1]).toHaveTextContent('Appointment overdue: Brucellosis')
    expect(items[1]).toHaveTextContent('3 days ago')
    expect(items[2]).toHaveTextContent('Booster overdue: Newcastle Disease (ND)')
    expect(within(items[0]).getByRole('link')).toHaveAttribute('href', '/livestock/4')
    expect(within(panel).getByRole('link', { name: /View notifications/ })).toHaveAttribute('href', '/notifications')
  })

  it('says everything looks fine when there are no alerts', async () => {
    mockApi({ dash: { ...DASH, alerts: [] } })
    renderAt()
    expect(await screen.findByText('No alerts. Everything looks fine.')).toBeInTheDocument()
  })
})

describe('roles', () => {
  it('gives an admin a farm filter and the admin task list; a farmer gets neither', async () => {
    mockApi({ me: FARMER })
    const farmerView = renderAt()
    await screen.findByRole('link', { name: 'Goat: 4 animals' })
    expect(screen.queryByLabelText('Filter by farm')).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Admin tasks' })).not.toBeInTheDocument()
    farmerView.unmount()

    mockApi({ me: ADMIN, dash: ADMIN_DASH })
    renderAt()
    const tasks = (await screen.findByRole('heading', { name: 'Admin tasks' })).closest('section')
    expect(within(tasks).getByRole('link', { name: '1 vaccination request waiting for your decision' })).toHaveAttribute('href', '/health/vaccinations')
    expect(within(tasks).getByRole('link', { name: '2 farmers waiting for a farm' })).toHaveAttribute('href', '/admin/users')
  })

  it('shows "all clear" when nothing waits for the admin', async () => {
    mockApi({ me: ADMIN, dash: { ...ADMIN_DASH, appointments: { upcoming: 0, awaiting_decision: 0 }, admin: { farmers_waiting: 0 } } })
    renderAt()
    const tasks = (await screen.findByRole('heading', { name: 'Admin tasks' })).closest('section')
    expect(tasks).toHaveTextContent('0 vaccination requests waiting for your decision (all clear)')
    expect(tasks).toHaveTextContent('0 farmers waiting for a farm (all clear)')
  })

  it('asks the server for one farm when the admin picks it', async () => {
    mockApi({ me: ADMIN, dash: ADMIN_DASH })
    renderAt()
    const user = userEvent.setup()
    await screen.findByRole('heading', { name: 'Admin tasks' })
    await user.selectOptions(await screen.findByRole('option', { name: 'Ladang Sejahtera' }).then((o) => o.closest('select')), '2')
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/dashboard', { params: { farm_id: '2' } }))
  })

  it('tells a farmer without a farm what is going on', async () => {
    mockApi({ me: WAITING, dash: { ...DASH, livestock: { GOAT: { animals: 0, records: 0 }, CHICKEN: { animals: 0, records: 0 }, COW: { animals: 0, records: 0 }, total_animals: 0 } } })
    renderAt()
    expect(await screen.findByText(/has not assigned a farm to you yet/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Goat: 0 animals' })).toBeInTheDocument()
  })
})

describe('when the numbers cannot be loaded', () => {
  it('shows a clear message and keeps the page usable', async () => {
    mockApi({ fail: true })
    renderAt()
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be loaded')
    expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Health' })).toBeInTheDocument()
  })
})

describe('the dashboard really opens what it points to', () => {
  it('opens the livestock list already filtered to that species', async () => {
    mockApi()
    renderAt()
    await userEvent.setup().click(await screen.findByRole('link', { name: 'Goat: 4 animals' }))
    expect(await screen.findByRole('heading', { name: 'Manage Livestock Records' })).toBeInTheDocument()
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/livestock', { params: expect.objectContaining({ species: 'GOAT' }) }))
    expect(screen.getByLabelText('Filter by species')).toHaveValue('GOAT')
  })

  it('"+ New livestock" opens the add form straight away', async () => {
    mockApi()
    renderAt()
    await userEvent.setup().click(await screen.findByRole('link', { name: '+ New livestock' }))
    expect(await screen.findByRole('dialog', { name: 'Add new livestock' })).toBeInTheDocument()
  })

  it('"Vet appointment" opens the request form straight away', async () => {
    mockApi()
    renderAt()
    await userEvent.setup().click(await screen.findByRole('link', { name: 'Vet appointment' }))
    expect(await screen.findByRole('dialog', { name: 'Request vaccination appointment' })).toBeInTheDocument()
  })

  it('does not open the add form for a farmer without a farm, even by typing the address', async () => {
    mockApi({ me: WAITING })
    renderAt('/livestock?add=1')
    expect(await screen.findByRole('heading', { name: 'Manage Livestock Records' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('ignores a made-up species in the address', async () => {
    mockApi()
    renderAt('/livestock?species=DRAGON')
    expect(await screen.findByRole('heading', { name: 'Manage Livestock Records' })).toBeInTheDocument()
    expect(screen.getByLabelText('Filter by species')).toHaveValue('')
  })
})
