import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { AuthProvider } from '../auth/AuthContext'
import api from '../api/client'
import WeightChart from '../components/WeightChart'
import { todayISO } from '../utils/livestock'

vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }, getCsrfCookie: vi.fn().mockResolvedValue({}) }
})

const iso = (d) => todayISO(d)
const yearsAgo = (n) => { const d = new Date(); const y = d.getFullYear() - n; const lastDay = new Date(y, d.getMonth() + 1, 0).getDate(); return iso(new Date(y, d.getMonth(), Math.min(d.getDate(), lastDay))) }   // never rolls over on 29 Feb
const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d) }

const FARMER = { user_id: 2, full_name: 'Ahmad Farhan', username: 'ahmad', email: 'a@x.test', role: 'FARMER', farm_id: 1, awaiting_farm: false }
const WAITING = { ...FARMER, user_id: 6, full_name: 'Nurul Huda', farm_id: null, awaiting_farm: true }
const ADMIN = { user_id: 1, full_name: 'Nur Aisyah', username: 'admin', email: 'admin@x.test', role: 'ADMIN', farm_id: null, awaiting_farm: false }

const ANIMALS = [
  { livestock_id: 1, farm_id: 1, farm_name: 'Ladang Berkat', tag_code: 'COW-001', name: 'Bella', species: 'COW', breed: 'Brahman', gender: 'FEMALE', quantity: 1, birth_date: yearsAgo(3), acquisition_date: yearsAgo(1), health_status: 'HEALTHY', location_id: 1, location_name: 'Barn A', latest_weight_kg: 448, latest_weight_date: daysAgo(7) },
  { livestock_id: 4, farm_id: 1, farm_name: 'Ladang Berkat', tag_code: 'COW-004', name: 'Mawar', species: 'COW', breed: 'Friesian', gender: 'FEMALE', quantity: 1, birth_date: yearsAgo(4), acquisition_date: yearsAgo(2), health_status: 'SICK', location_id: 1, location_name: 'Barn A', latest_weight_kg: 498, latest_weight_date: daysAgo(6) },
  { livestock_id: 7, farm_id: 1, farm_name: 'Ladang Berkat', tag_code: 'CHK-F1-01', name: 'Broiler Batch 1', species: 'CHICKEN', breed: 'Cobb 500', gender: null, quantity: 50, birth_date: daysAgo(70), acquisition_date: daysAgo(68), health_status: 'HEALTHY', location_id: null, location_name: null, latest_weight_kg: 2.05, latest_weight_date: daysAgo(2) },
]
const WEIGHTS = [
  { weight_id: 1, weight_kg: 410, measured_on: daysAgo(120), recorded_by: 'Ahmad Farhan', notes: 'Initial weight at registration' },
  { weight_id: 2, weight_kg: 433, measured_on: daysAgo(60), recorded_by: 'Hafiz Bin Rahman', notes: null },
  { weight_id: 3, weight_kg: 448, measured_on: daysAgo(7), recorded_by: 'Ahmad Farhan', notes: 'Good condition' },
]
const LOCATIONS = [{ location_id: 1, name: 'Barn A', location_type: 'BARN' }, { location_id: 2, name: 'Pasture 1', location_type: 'PASTURE' }]
const FARMS = [{ farm_id: 1, farm_name: 'Ladang Berkat', owner_name: 'Haji Ismail' }, { farm_id: 2, farm_name: 'Ladang Sejahtera', owner_name: 'Siti' }]
const page = (data) => ({ data, total: data.length, current_page: 1, last_page: 1 })
const notFound = () => Promise.reject({ response: { status: 404, data: { message: 'Not found' } } })

function mockApi({ me = FARMER, animals = ANIMALS, weights = WEIGHTS } = {}) {
  api.get.mockImplementation((url) => {
    if (url === '/api/me') return Promise.resolve({ data: { user: me } })
    if (url === '/api/livestock') return Promise.resolve({ data: page(animals) })
    if (url === '/api/farm-locations') return Promise.resolve({ data: { data: LOCATIONS } })
    if (url === '/api/admin/farms') return Promise.resolve({ data: page(FARMS) })
    if (/^\/api\/livestock\/\d+\/inspections$/.test(url)) return Promise.resolve({ data: { data: [] } })
    let m = url.match(/^\/api\/livestock\/(\d+)\/weights$/)
    if (m) return animals.some((a) => a.livestock_id === Number(m[1])) ? Promise.resolve({ data: { data: weights } }) : notFound()
    m = url.match(/^\/api\/livestock\/(\d+)$/)
    if (m) {
      const a = animals.find((x) => x.livestock_id === Number(m[1]))
      return a ? Promise.resolve({ data: { livestock: { ...a, birth_date_is_estimated: true, created_by_name: 'Ahmad Farhan' } } }) : notFound()
    }
    return notFound()
  })
}

function renderAt(path) {
  return render(<MemoryRouter initialEntries={[path]}><AuthProvider><App /></AuthProvider></MemoryRouter>)
}
const setDate = (el, value) => fireEvent.change(el, { target: { value } })

beforeEach(() => { vi.clearAllMocks() })

describe('livestock list', () => {
  it('shows ID, species, breed, age, gender, weight and status for each record', async () => {
    mockApi()
    renderAt('/livestock')
    const table = await screen.findByRole('table')
    await within(table).findByText('COW-001')

    const bella = within(table).getByText('COW-001').closest('tr')
    expect(within(bella).getByText('Cow')).toBeInTheDocument()
    expect(within(bella).getByText('Brahman')).toBeInTheDocument()
    expect(within(bella).getByText('3 years')).toBeInTheDocument()
    expect(within(bella).getByText('Female')).toBeInTheDocument()
    expect(within(bella).getByText('448 kg')).toBeInTheDocument()
    expect(within(bella).getByText('Healthy')).toBeInTheDocument()
    expect(within(table).getByText('Sick')).toBeInTheDocument()
  })

  it('shows chicken batches with their bird count and age in weeks', async () => {
    mockApi()
    renderAt('/livestock')
    const row = (await screen.findByText('CHK-F1-01')).closest('tr')
    expect(within(row).getByText('50 birds')).toBeInTheDocument()
    expect(within(row).getByText('10 weeks')).toBeInTheDocument()
    expect(within(row).getByText('2.05 kg')).toBeInTheDocument()
  })

  it('opens the profile from the ID link', async () => {
    mockApi()
    renderAt('/livestock')
    expect(await screen.findByRole('link', { name: 'COW-001' })).toHaveAttribute('href', '/livestock/1')
  })

  it('sends search, species and status filters to the server', async () => {
    mockApi()
    renderAt('/livestock')
    const user = userEvent.setup()
    await screen.findByText('COW-001')

    await user.type(screen.getByRole('searchbox', { name: 'Search livestock' }), 'bella')
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/livestock', { params: expect.objectContaining({ search: 'bella' }) }))
    await user.selectOptions(screen.getByLabelText('Filter by species'), 'COW')
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/livestock', { params: expect.objectContaining({ species: 'COW' }) }))
    await user.selectOptions(screen.getByLabelText('Filter by health status'), 'SICK')
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/livestock', { params: expect.objectContaining({ status: 'SICK' }) }))
  })

  it('shows "No livestock records found" for an empty result', async () => {
    mockApi({ animals: [] })
    renderAt('/livestock')
    expect(await screen.findByText('No livestock records found.')).toBeInTheDocument()
  })

  it('farmers do not see the farm column or farm filter; admins do', async () => {
    mockApi()
    const farmerView = renderAt('/livestock')
    await screen.findByText('COW-001')
    expect(screen.queryByRole('columnheader', { name: 'Farm' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Filter by farm')).not.toBeInTheDocument()
    farmerView.unmount()

    mockApi({ me: ADMIN })
    renderAt('/livestock')
    expect(await screen.findByRole('columnheader', { name: 'Farm' })).toBeInTheDocument()
    expect(screen.getByLabelText('Filter by farm')).toBeInTheDocument()
  })

  it('explains to a farmer without a farm why there is nothing to add', async () => {
    mockApi({ me: WAITING, animals: [] })
    renderAt('/livestock')
    expect(await screen.findByText(/has not assigned a farm/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '+ Add livestock' })).not.toBeInTheDocument()
  })
})

describe('adding livestock', () => {
  async function openForm(user) {
    await user.click(await screen.findByRole('button', { name: '+ Add livestock' }))
    return screen.findByRole('dialog', { name: 'Add new livestock' })
  }

  it('registers a cow with its initial weight', async () => {
    mockApi()
    api.post.mockResolvedValue({ data: { livestock: { livestock_id: 9, tag_code: 'COW-011' } } })
    renderAt('/livestock')
    const user = userEvent.setup()
    const dialog = await openForm(user)

    await user.type(within(dialog).getByLabelText('Animal ID'), 'COW-011')
    await user.type(within(dialog).getByLabelText('Breed'), 'Brahman')
    await user.type(within(dialog).getByLabelText('Age'), '2')
    await user.selectOptions(within(dialog).getByLabelText('Gender'), 'FEMALE')
    await user.type(within(dialog).getByLabelText('Initial weight (kg)'), '350.5')
    setDate(within(dialog).getByLabelText('Acquisition date'), '2026-01-05')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/livestock', {
      species: 'COW', tag_code: 'COW-011', name: null, breed: 'Brahman', gender: 'FEMALE',
      age_value: 2, age_unit: 'YEARS', acquisition_date: '2026-01-05', initial_weight_kg: 350.5,
    }))
    expect(await screen.findByRole('status')).toHaveTextContent('Livestock record added. (COW-011)')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('switches to batch fields when Chicken is chosen', async () => {
    mockApi()
    renderAt('/livestock')
    const user = userEvent.setup()
    const dialog = await openForm(user)

    expect(within(dialog).queryByLabelText('Number of birds')).not.toBeInTheDocument()
    await user.selectOptions(within(dialog).getByLabelText('Species'), 'CHICKEN')

    expect(within(dialog).getByLabelText('Flock / batch code')).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Number of birds')).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Initial weight (kg, average per bird)')).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Gender (optional)')).toBeInTheDocument()
  })

  it('sends the bird count for a chicken batch', async () => {
    mockApi()
    api.post.mockResolvedValue({ data: { livestock: { livestock_id: 10, tag_code: 'CHK-9' } } })
    renderAt('/livestock')
    const user = userEvent.setup()
    const dialog = await openForm(user)

    await user.selectOptions(within(dialog).getByLabelText('Species'), 'CHICKEN')
    await user.type(within(dialog).getByLabelText('Flock / batch code'), 'CHK-9')
    await user.type(within(dialog).getByLabelText('Breed'), 'Cobb')
    await user.type(within(dialog).getByLabelText('Age'), '3')
    await user.selectOptions(within(dialog).getByLabelText('Age unit'), 'WEEKS')
    await user.type(within(dialog).getByLabelText('Number of birds'), '120')
    await user.type(within(dialog).getByLabelText('Initial weight (kg, average per bird)'), '0.8')
    setDate(within(dialog).getByLabelText('Acquisition date'), '2026-10-01')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/livestock', expect.objectContaining({
      species: 'CHICKEN', quantity: 120, age_unit: 'WEEKS', age_value: 3, gender: null, initial_weight_kg: 0.8,
    })))
  })

  it('can create a brand-new location while adding', async () => {
    mockApi()
    api.post.mockResolvedValue({ data: { livestock: { livestock_id: 9, tag_code: 'COW-012' } } })
    renderAt('/livestock')
    const user = userEvent.setup()
    const dialog = await openForm(user)

    await user.type(within(dialog).getByLabelText('Animal ID'), 'COW-012')
    await user.type(within(dialog).getByLabelText('Breed'), 'Brahman')
    await user.type(within(dialog).getByLabelText('Age'), '1')
    await user.selectOptions(within(dialog).getByLabelText('Gender'), 'MALE')
    await user.type(within(dialog).getByLabelText('Initial weight (kg)'), '200')
    setDate(within(dialog).getByLabelText('Acquisition date'), '2026-09-01')
    await user.selectOptions(await within(dialog).findByLabelText('Barn / pasture / location'), '__new__')
    await user.type(within(dialog).getByLabelText('New location name'), 'Quarantine Pen')
    await user.selectOptions(within(dialog).getByLabelText('Location type'), 'OTHER')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(api.post).toHaveBeenCalled())
    const sent = api.post.mock.calls[0][1]
    expect(sent.new_location).toEqual({ name: 'Quarantine Pen', location_type: 'OTHER' })
    expect(sent).not.toHaveProperty('location_id')
  })

  it('shows a duplicate-ID error beside the field and keeps the form open', async () => {
    mockApi()
    api.post.mockRejectedValue({ response: { status: 422, data: { message: 'x', errors: { tag_code: ['This animal ID / batch code is already in use.'] } } } })
    renderAt('/livestock')
    const user = userEvent.setup()
    const dialog = await openForm(user)

    await user.type(within(dialog).getByLabelText('Animal ID'), 'COW-001')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))

    expect(await within(dialog).findByText('This animal ID / batch code is already in use.')).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Animal ID')).toHaveValue('COW-001')
  })

  it('makes admins choose a farm first', async () => {
    mockApi({ me: ADMIN })
    api.post.mockResolvedValue({ data: { livestock: { livestock_id: 9, tag_code: 'GT-1' } } })
    renderAt('/livestock')
    const user = userEvent.setup()
    const dialog = await openForm(user)

    expect(within(dialog).getByLabelText('Barn / pasture / location')).toBeDisabled()
    await user.selectOptions(await within(dialog).findByLabelText('Farm'), '2')
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/farm-locations', { params: { farm_id: '2' } }))
    expect(within(dialog).getByLabelText('Barn / pasture / location')).toBeEnabled()
  })
})

describe('editing and deleting', () => {
  it('pre-fills the form, locks the species, and sends only what changed (no age)', async () => {
    mockApi()
    api.patch.mockResolvedValue({ data: { livestock: { livestock_id: 1, tag_code: 'COW-001' } } })
    renderAt('/livestock')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Edit COW-001' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit livestock' })
    expect(within(dialog).getByLabelText('Animal ID')).toHaveValue('COW-001')
    expect(within(dialog).getByLabelText('Name (optional)')).toHaveValue('Bella')
    expect(within(dialog).getByLabelText('Age')).toHaveValue(3)
    expect(within(dialog).getByLabelText('Age unit')).toHaveValue('YEARS')
    expect(within(dialog).getByLabelText('Species')).toBeDisabled()
    expect(within(dialog).queryByLabelText('Initial weight (kg)')).not.toBeInTheDocument()

    const breed = within(dialog).getByLabelText('Breed')
    await user.clear(breed)
    await user.type(breed, 'Brahman Cross')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(api.patch).toHaveBeenCalled())
    const [url, sent] = api.patch.mock.calls[0]
    expect(url).toBe('/api/livestock/1')
    expect(sent.breed).toBe('Brahman Cross')
    expect(sent).not.toHaveProperty('age_value')       // untouched age is never re-estimated
    expect(sent).not.toHaveProperty('location_id')     // untouched location stays
    expect(await screen.findByRole('status')).toHaveTextContent('Livestock record updated.')
  })

  it('sends the age when the user changes it', async () => {
    mockApi()
    api.patch.mockResolvedValue({ data: { livestock: {} } })
    renderAt('/livestock')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Edit COW-001' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit livestock' })
    const age = within(dialog).getByLabelText('Age')
    await user.clear(age)
    await user.type(age, '4')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/api/livestock/1', expect.objectContaining({ age_value: 4, age_unit: 'YEARS' })))
  })

  it('asks before deleting, then deletes', async () => {
    mockApi()
    api.delete.mockResolvedValue({ data: { message: 'Livestock record deleted.' } })
    renderAt('/livestock')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Delete COW-004' }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete livestock record?' })
    expect(dialog).toHaveTextContent('COW-004 (Mawar) will be removed')
    expect(api.delete).not.toHaveBeenCalled()

    await user.click(within(dialog).getByRole('button', { name: 'Yes, delete' }))
    await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/api/livestock/4'))
    expect(await screen.findByRole('status')).toHaveTextContent('COW-004 has been deleted.')
  })

  it('keeps the record when the admin cancels the confirmation', async () => {
    mockApi()
    renderAt('/livestock')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Delete COW-004' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }))
    expect(api.delete).not.toHaveBeenCalled()
  })
})

describe('livestock profile and weight tracking', () => {
  it('shows identification, species, breed, age, gender, weight and status', async () => {
    mockApi()
    renderAt('/livestock/1')
    expect(await screen.findByRole('heading', { name: 'COW-001 - Bella' })).toBeInTheDocument()
    const profile = screen.getByRole('heading', { name: 'Profile' }).closest('section')
    expect(profile).toHaveTextContent('Healthy')
    expect(profile).toHaveTextContent('3 years (estimated)')
    expect(profile).toHaveTextContent('Female')
    expect(profile).toHaveTextContent('448 kg')
    expect(profile).toHaveTextContent('Barn A')
    expect(profile).toHaveTextContent('Registered byAhmad Farhan')
  })

  it('draws one chart point per weight record and lists the history newest first', async () => {
    mockApi()
    renderAt('/livestock/1')
    await screen.findByRole('heading', { name: 'COW-001 - Bella' })

    expect(screen.getAllByTestId('weight-point')).toHaveLength(3)
    const history = screen.getByRole('heading', { name: 'Weight history' }).closest('section')
    const bodyRows = within(history).getAllByRole('row').slice(1)
    expect(bodyRows[0]).toHaveTextContent('448 kg')
    expect(bodyRows[2]).toHaveTextContent('410 kg')
    expect(bodyRows[2]).toHaveTextContent('Initial weight at registration')
    expect(bodyRows[1]).toHaveTextContent('Hafiz Bin Rahman')
  })

  it('adds a weight record and reloads the page data', async () => {
    mockApi()
    api.post.mockResolvedValue({ data: { weight_id: 4 } })
    renderAt('/livestock/1')
    const user = userEvent.setup()
    await screen.findByRole('heading', { name: 'COW-001 - Bella' })

    await user.type(screen.getByLabelText('Weight (kg)'), '452.5')
    await user.type(screen.getByLabelText('Notes (optional)'), 'After vaccination')
    await user.click(screen.getByRole('button', { name: 'Add weight' }))

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/livestock/1/weights', {
      weight_kg: 452.5, measured_on: todayISO(), notes: 'After vaccination',
    }))
    expect(await screen.findByRole('status')).toHaveTextContent('Weight record added.')
  })

  it('shows the server message when a weight is rejected', async () => {
    mockApi()
    api.post.mockRejectedValue({ response: { status: 422, data: { message: 'x', errors: { weight_kg: ['The weight kg field must be greater than 0.'] } } } })
    renderAt('/livestock/1')
    const user = userEvent.setup()
    await screen.findByRole('heading', { name: 'COW-001 - Bella' })

    await user.type(screen.getByLabelText('Weight (kg)'), '0')
    await user.click(screen.getByRole('button', { name: 'Add weight' }))

    expect(await screen.findByText('The weight kg field must be greater than 0.')).toBeInTheDocument()
  })

  it('labels chicken weights as an average per bird', async () => {
    mockApi()
    renderAt('/livestock/7')
    expect(await screen.findByRole('heading', { name: 'CHK-F1-01 - Broiler Batch 1' })).toBeInTheDocument()
    expect(screen.getByLabelText('Average weight per bird (kg)')).toBeInTheDocument()
    expect(screen.getByText('Chicken batch of 50 birds', { exact: false })).toBeInTheDocument()
  })

  it('says so when the record does not exist or belongs to another farm', async () => {
    mockApi()
    renderAt('/livestock/999')
    expect(await screen.findByRole('heading', { name: 'Livestock record not found' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to livestock records' })).toBeInTheDocument()
  })

  it('deletes from the profile and returns to the list', async () => {
    mockApi()
    api.delete.mockResolvedValue({ data: {} })
    renderAt('/livestock/1')
    const user = userEvent.setup()
    await screen.findByRole('heading', { name: 'COW-001 - Bella' })

    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Yes, delete' }))

    await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/api/livestock/1'))
    expect(await screen.findByRole('heading', { name: 'Manage Livestock Records' })).toBeInTheDocument()
  })
})

describe('weight chart', () => {
  it('handles no records, one record and several', () => {
    const { rerender, container } = render(<WeightChart records={[]} />)
    expect(screen.getByText('No weight records yet.')).toBeInTheDocument()

    rerender(<WeightChart records={[{ measured_on: '2026-10-01', weight_kg: 300 }]} />)
    expect(screen.getAllByTestId('weight-point')).toHaveLength(1)
    expect(container.querySelector('polyline')).toBeNull()       // a single point has no line

    rerender(<WeightChart records={[{ measured_on: '2026-09-01', weight_kg: 300 }, { measured_on: '2026-10-01', weight_kg: 320 }]} />)
    expect(screen.getAllByTestId('weight-point')).toHaveLength(2)
    expect(container.querySelector('polyline')).not.toBeNull()
    expect(screen.getByRole('img')).toHaveAccessibleName(/300 kg .* to 320 kg/)
  })

  it('does not break when every weight is identical', () => {
    const { container } = render(<WeightChart records={[{ measured_on: '2026-09-01', weight_kg: 5 }, { measured_on: '2026-10-01', weight_kg: 5 }]} />)
    expect(container.innerHTML).not.toContain('NaN')
  })
})
