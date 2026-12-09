import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { AuthProvider } from '../auth/AuthContext'
import api from '../api/client'
import { PHOTO_RULES, checkPhotos, formatFileSize } from '../utils/disease'
import { todayISO } from '../utils/livestock'

vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }, getCsrfCookie: vi.fn().mockResolvedValue({}) }
})

const FARMER = { user_id: 2, full_name: 'Ahmad Farhan', username: 'ahmad', email: 'a@x.test', role: 'FARMER', farm_id: 1, awaiting_farm: false }
const WAITING = { ...FARMER, farm_id: null, awaiting_farm: true }
const ADMIN = { user_id: 1, full_name: 'Nur Aisyah', username: 'admin', email: 'admin@x.test', role: 'ADMIN', farm_id: null, awaiting_farm: false }

const yearsAgo = (n) => { const d = new Date(); const y = d.getFullYear() - n; const lastDay = new Date(y, d.getMonth() + 1, 0).getDate(); return todayISO(new Date(y, d.getMonth(), Math.min(d.getDate(), lastDay))) }   // never rolls over on 29 Feb

const row = (over) => ({
  case_id: 1, livestock_id: 4, tag_code: 'COW-004', animal_name: 'Mawar', species: 'COW', birth_date: yearsAgo(4), animal_health: 'SICK',
  farm_id: 1, farm_name: 'Ladang Berkat', disease_name: 'Mastitis', reported_on: '2026-10-10', severity: 'MODERATE',
  treatment_method: 'Intramammary antibiotics', status: 'WARNING', recovered_on: null, notes: 'Awaiting vet visit',
  reported_by_name: 'Ahmad Farhan', attachments_count: 2, created_at: '2026-10-10 09:00:00', updated_at: '2026-10-10 09:00:00', ...over,
})
const CASES = [
  row(),
  row({ case_id: 3, livestock_id: 14, tag_code: 'CHK-B-01', animal_name: 'Broiler Batch B1', species: 'CHICKEN', disease_name: 'Newcastle Disease', severity: 'SEVERE', status: 'UNDER_TREATMENT', attachments_count: 1, notes: null }),
  row({ case_id: 4, livestock_id: 3, tag_code: 'COW-003', animal_name: 'Jaguh', disease_name: 'Bovine ephemeral fever', severity: 'MILD', status: 'RECOVERED', recovered_on: '2026-10-15', attachments_count: 0, notes: null }),
]
const PHOTOS = [
  { attachment_id: 11, original_filename: 'udder_left.jpg', mime_type: 'image/jpeg', file_size_bytes: 482113, uploaded_at: '2026-10-10 09:00:00' },
  { attachment_id: 12, original_filename: 'udder_right.png', mime_type: 'image/png', file_size_bytes: 611942, uploaded_at: '2026-10-10 09:00:00' },
]
const ANIMALS = [{ livestock_id: 4, farm_id: 1, farm_name: 'Ladang Berkat', tag_code: 'COW-004', name: 'Mawar', species: 'COW', birth_date: yearsAgo(4) }]
const SUMMARY = { warning: 1, under_treatment: 1, recovered: 1 }
const page = (data) => ({ data, total: data.length, current_page: 1, last_page: 1 })
const notFound = () => Promise.reject({ response: { status: 404, data: { message: 'Not found' } } })

function mockApi({ me = FARMER, cases = CASES } = {}) {
  api.get.mockImplementation((url) => {
    if (url === '/api/me') return Promise.resolve({ data: { user: me } })
    if (url === '/api/diseases/summary') return Promise.resolve({ data: { summary: SUMMARY } })
    if (url === '/api/diseases/cases') return Promise.resolve({ data: page(cases) })
    let m = url.match(/^\/api\/diseases\/cases\/(\d+)$/)
    if (m) { const c = CASES.find((x) => x.case_id === Number(m[1])); return c ? Promise.resolve({ data: { case: { ...c, attachments: c.case_id === 1 ? PHOTOS : [] } } }) : notFound() }
    if (/^\/api\/diseases\/photos\/\d+\/file$/.test(url)) return Promise.resolve({ data: new Blob(['x'], { type: 'image/png' }) })
    if (url === '/api/livestock') return Promise.resolve({ data: page(ANIMALS) })
    if (url === '/api/admin/farms') return Promise.resolve({ data: page([{ farm_id: 1, farm_name: 'Ladang Berkat' }]) })
    if (url === '/api/livestock/4') return Promise.resolve({ data: { livestock: { ...ANIMALS[0], breed: 'Friesian', gender: 'FEMALE', quantity: 1, acquisition_date: '2024-10-01', health_status: 'SICK', location_name: null, latest_weight_kg: 498, latest_weight_date: '2026-10-11', birth_date_is_estimated: true, created_by_name: 'Ahmad' } } })
    if (url === '/api/livestock/4/weights') return Promise.resolve({ data: { data: [] } })
    if (url === '/api/livestock/4/diseases') return Promise.resolve({ data: { data: [CASES[0]] } })
    return notFound()
  })
}

const renderAt = (path = '/health/diseases') => render(<MemoryRouter initialEntries={[path]}><AuthProvider><App /></AuthProvider></MemoryRouter>)
const file = (name, type, bytes = 100) => new File([new Uint8Array(bytes)], name, { type })
const openReport = async (user) => { await user.click(await screen.findByRole('button', { name: '+ Report new case' })); return screen.findByRole('dialog', { name: 'Report new disease case' }) }

beforeEach(() => { vi.clearAllMocks() })

describe('Disease Records page', () => {
  it('shows the Warning, Under Treatment and Recovered cards', async () => {
    mockApi()
    renderAt()
    for (const label of ['Warning', 'Under Treatment', 'Recovered']) {
      expect(await within(await screen.findByRole('group', { name: label })).findByText('1')).toBeInTheDocument()
    }
  })

  it('lists cases with disease, severity, status and photo count', async () => {
    mockApi()
    renderAt()
    const table = await screen.findByRole('table')
    const mastitis = (await within(table).findByText('COW-004')).closest('tr')
    expect(within(mastitis).getByText('Mastitis')).toBeInTheDocument()
    expect(within(mastitis).getByText('Moderate')).toBeInTheDocument()
    expect(within(mastitis).getByText('Warning')).toBeInTheDocument()
    expect(within(mastitis).getByText('2')).toBeInTheDocument()
    const severe = within(table).getByText('CHK-B-01').closest('tr')
    expect(within(severe).getByText('Severe')).toBeInTheDocument()
    expect(within(severe).getByText('Under treatment')).toBeInTheDocument()
    expect(within(severe).getByText('Chicken')).toBeInTheDocument()
  })

  it('sends search, species, severity and status filters to the server', async () => {
    mockApi()
    renderAt()
    const user = userEvent.setup()
    await screen.findByText('COW-004')

    await user.selectOptions(screen.getByLabelText('Filter by species'), 'COW')
    await user.selectOptions(screen.getByLabelText('Filter by severity'), 'MILD')
    await user.selectOptions(screen.getByLabelText('Filter by case status'), 'RECOVERED')
    await user.type(screen.getByRole('searchbox', { name: 'Search disease cases' }), 'fever')

    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/diseases/cases', { params: expect.objectContaining({ species: 'COW', severity: 'MILD', status: 'RECOVERED', search: 'fever' }) }))
    expect(api.get).toHaveBeenCalledWith('/api/diseases/summary', { params: expect.objectContaining({ species: 'COW' }) })
  })

  it('says so when there are no cases', async () => {
    mockApi({ cases: [] })
    renderAt()
    expect(await screen.findByText('No disease cases found.')).toBeInTheDocument()
  })

  it('tells a farmer without a farm why he cannot report', async () => {
    mockApi({ me: WAITING, cases: [] })
    renderAt()
    expect(await screen.findByText(/has not assigned a farm/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '+ Report new case' })).not.toBeInTheDocument()
  })

  it('gives admins a farm column and filter', async () => {
    mockApi({ me: ADMIN })
    renderAt()
    expect(await screen.findByRole('columnheader', { name: 'Farm' })).toBeInTheDocument()
    expect(screen.getByLabelText('Filter by farm')).toBeInTheDocument()
  })
})

describe('reporting a new case', () => {
  it('fills Species and Age from the chosen animal, read-only', async () => {
    mockApi()
    renderAt()
    const user = userEvent.setup()
    const dialog = await openReport(user)

    expect(within(dialog).getByLabelText('Species')).toHaveValue('')
    await user.selectOptions(await within(dialog).findByLabelText('Animal ID'), '4')

    expect(within(dialog).getByLabelText('Species')).toHaveValue('Cow')
    expect(within(dialog).getByLabelText('Age')).toHaveValue('4 years')
    expect(within(dialog).getByLabelText('Species')).toHaveAttribute('readonly')
    expect(within(dialog).getByLabelText('Age')).toHaveAttribute('readonly')
  })

  it('sends every field and the chosen photos as a multipart form', async () => {
    mockApi()
    api.post.mockResolvedValue({ data: { case: CASES[0] } })
    renderAt()
    const user = userEvent.setup()
    const dialog = await openReport(user)

    await user.selectOptions(await within(dialog).findByLabelText('Animal ID'), '4')
    await user.type(within(dialog).getByLabelText('Disease / symptom'), 'Mastitis')
    await user.selectOptions(within(dialog).getByLabelText('Severity'), 'MODERATE')
    await user.type(within(dialog).getByLabelText('Treatment method'), 'Antibiotics')
    await user.upload(within(dialog).getByLabelText('Photos (PNG or JPG, optional)'), [file('left.png', 'image/png'), file('right.jpg', 'image/jpeg')])
    expect(await within(dialog).findByAltText('Preview of left.png')).toBeInTheDocument()
    expect(within(dialog).getByAltText('Preview of right.jpg')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Save report' }))

    await waitFor(() => expect(api.post).toHaveBeenCalled())
    const [url, body] = api.post.mock.calls[0]
    expect(url).toBe('/api/diseases/cases')
    expect(body).toBeInstanceOf(FormData)
    expect(body.get('livestock_id')).toBe('4')
    expect(body.get('disease_name')).toBe('Mastitis')
    expect(body.get('severity')).toBe('MODERATE')
    expect(body.get('treatment_method')).toBe('Antibiotics')
    expect(body.get('status')).toBe('WARNING')
    expect(body.getAll('attachments[]').map((f) => f.name)).toEqual(['left.png', 'right.jpg'])
    expect(await screen.findByText('Disease case reported.')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('works without photos (they are optional)', async () => {
    mockApi()
    api.post.mockResolvedValue({ data: { case: CASES[0] } })
    renderAt()
    const user = userEvent.setup()
    const dialog = await openReport(user)
    await user.selectOptions(await within(dialog).findByLabelText('Animal ID'), '4')
    await user.type(within(dialog).getByLabelText('Disease / symptom'), 'Cough')
    await user.selectOptions(within(dialog).getByLabelText('Severity'), 'MILD')
    await user.type(within(dialog).getByLabelText('Treatment method'), 'Rest')
    await user.click(within(dialog).getByRole('button', { name: 'Save report' }))

    await waitFor(() => expect(api.post).toHaveBeenCalled())
    expect(api.post.mock.calls[0][1].getAll('attachments[]')).toHaveLength(0)
  })

  it('refuses a GIF, a picture over 5 MB and a sixth picture straight away, but keeps the good ones', async () => {
    mockApi()
    renderAt()
    const user = userEvent.setup({ applyAccept: false })     // a browser lets people choose "All files" past the accept filter
    const dialog = await openReport(user)
    const input = within(dialog).getByLabelText('Photos (PNG or JPG, optional)')

    await user.upload(input, [file('good.png', 'image/png'), file('anim.gif', 'image/gif'), file('huge.png', 'image/png', PHOTO_RULES.maxBytes + 1)])
    const alerts = await within(dialog).findAllByRole('alert')
    expect(alerts.map((a) => a.textContent).join(' ')).toMatch(/anim\.gif: only PNG or JPG/)
    expect(alerts.map((a) => a.textContent).join(' ')).toMatch(/huge\.png: this picture is larger than 5 MB/)
    expect(within(dialog).getByAltText('Preview of good.png')).toBeInTheDocument()
    expect(within(dialog).queryByAltText('Preview of anim.gif')).not.toBeInTheDocument()

    await user.upload(input, ['b.png', 'c.png', 'd.png', 'e.png', 'f.png'].map((n) => file(n, 'image/png')))
    expect(await within(dialog).findByText(/f\.png: you can attach at most 5/)).toBeInTheDocument()
    expect(within(dialog).queryByAltText('Preview of f.png')).not.toBeInTheDocument()
    expect(within(dialog).getByAltText('Preview of e.png')).toBeInTheDocument()
  })

  it('lets a picture be removed before saving', async () => {
    mockApi()
    renderAt()
    const user = userEvent.setup()
    const dialog = await openReport(user)
    await user.upload(within(dialog).getByLabelText('Photos (PNG or JPG, optional)'), [file('a.png', 'image/png'), file('b.png', 'image/png')])
    await within(dialog).findByAltText('Preview of a.png')

    await user.click(within(dialog).getByRole('button', { name: 'Remove a.png' }))

    expect(within(dialog).queryByAltText('Preview of a.png')).not.toBeInTheDocument()
    expect(within(dialog).getByAltText('Preview of b.png')).toBeInTheDocument()
  })

  it('shows server errors next to their fields and keeps the form open', async () => {
    mockApi()
    api.post.mockRejectedValue({ response: { status: 422, data: { message: 'x', errors: {
      treatment_method: ['The treatment method field is required.'],
      'attachments.0': ['Photos must be PNG or JPG images.'],
    } } } })
    renderAt()
    const user = userEvent.setup()
    const dialog = await openReport(user)
    await user.selectOptions(await within(dialog).findByLabelText('Animal ID'), '4')
    await user.click(within(dialog).getByRole('button', { name: 'Save report' }))

    expect(await within(dialog).findByText('The treatment method field is required.')).toBeInTheDocument()
    expect(within(dialog).getByText('Photos must be PNG or JPG images.')).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('asks for a recovery date only when the status is Recovered', async () => {
    mockApi()
    renderAt()
    const user = userEvent.setup()
    const dialog = await openReport(user)
    expect(within(dialog).queryByLabelText('Recovered on')).not.toBeInTheDocument()
    await user.selectOptions(within(dialog).getByLabelText('Current status'), 'RECOVERED')
    expect(within(dialog).getByLabelText('Recovered on')).toBeInTheDocument()
    await user.selectOptions(within(dialog).getByLabelText('Current status'), 'UNDER_TREATMENT')
    expect(within(dialog).queryByLabelText('Recovered on')).not.toBeInTheDocument()
  })
})

describe('viewing and managing a case', () => {
  async function openCase(user, tag = 'COW-004') {
    await user.click(await screen.findByRole('button', { name: `View case for ${tag}` }))
    return screen.findByRole('dialog', { name: `Disease case: ${tag}` })
  }

  it('shows the details and downloads each private photo', async () => {
    mockApi()
    renderAt()
    const dialog = await openCase(userEvent.setup())
    expect(await within(dialog).findByText('Intramammary antibiotics')).toBeInTheDocument()
    expect(dialog).toHaveTextContent('Awaiting vet visit')
    expect(dialog).toHaveTextContent('Photos (2)')
    expect(await within(dialog).findAllByRole('img')).toHaveLength(2)
    expect(api.get).toHaveBeenCalledWith('/api/diseases/photos/11/file', { responseType: 'blob' })
    expect(api.get).toHaveBeenCalledWith('/api/diseases/photos/12/file', { responseType: 'blob' })
  })

  it('moves a case to the next status with everything else unchanged', async () => {
    mockApi()
    api.patch.mockResolvedValue({ data: { case: CASES[0] } })
    renderAt()
    const user = userEvent.setup()
    const dialog = await openCase(user)
    await within(dialog).findByText('Intramammary antibiotics')

    const save = within(dialog).getByRole('button', { name: 'Save status' })
    expect(save).toBeDisabled()
    await user.selectOptions(within(dialog).getByLabelText('Update status'), 'UNDER_TREATMENT')
    await user.click(save)

    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/api/diseases/cases/1', expect.objectContaining({
      status: 'UNDER_TREATMENT', disease_name: 'Mastitis', severity: 'MODERATE', treatment_method: 'Intramammary antibiotics', reported_on: '2026-10-10',
    })))
    expect(await screen.findByText('Case for COW-004 is now under treatment.')).toBeInTheDocument()
  })

  it('adds photos to an existing case', async () => {
    mockApi()
    api.post.mockResolvedValue({ data: { case: {} } })
    renderAt()
    const user = userEvent.setup()
    const dialog = await openCase(user)
    await within(dialog).findByText('Intramammary antibiotics')

    await user.upload(within(dialog).getByLabelText('Add photos'), file('new.png', 'image/png'))
    await user.click(await within(dialog).findByRole('button', { name: 'Upload 1 photo' }))

    await waitFor(() => expect(api.post).toHaveBeenCalled())
    const [url, body] = api.post.mock.calls[0]
    expect(url).toBe('/api/diseases/cases/1/photos')
    expect(body.getAll('attachments[]').map((f) => f.name)).toEqual(['new.png'])
  })

  it('removes a photo only after a second confirming click', async () => {
    mockApi()
    api.delete.mockResolvedValue({ data: {} })
    renderAt()
    const user = userEvent.setup()
    const dialog = await openCase(user)
    await within(dialog).findByText('Intramammary antibiotics')

    await user.click(within(dialog).getByRole('button', { name: 'Remove photo udder_left.jpg' }))
    expect(api.delete).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: 'Yes, remove' }))

    await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/api/diseases/photos/11'))
  })

  it('edits the details of a case', async () => {
    mockApi()
    api.patch.mockResolvedValue({ data: { case: CASES[0] } })
    renderAt()
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Edit case for COW-004' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit disease case: COW-004' })
    expect(within(dialog).getByLabelText('Disease / symptom')).toHaveValue('Mastitis')
    expect(within(dialog).getByLabelText('Severity')).toHaveValue('MODERATE')
    expect(within(dialog).queryByLabelText('Photos (PNG or JPG, optional)')).not.toBeInTheDocument()   // photos are managed in the case window

    const treatment = within(dialog).getByLabelText('Treatment method')
    await user.clear(treatment)
    await user.type(treatment, 'New antibiotic course')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/api/diseases/cases/1', expect.objectContaining({ treatment_method: 'New antibiotic course', status: 'WARNING', recovered_on: null })))
    expect(await screen.findByText('Disease case updated.')).toBeInTheDocument()
  })

  it('asks before deleting, mentioning the photos, then deletes', async () => {
    mockApi()
    api.delete.mockResolvedValue({ data: {} })
    renderAt()
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Delete case for COW-004' }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete disease case?' })
    expect(dialog).toHaveTextContent('together with its 2 photos')
    expect(dialog).toHaveTextContent("health status will be updated")
    expect(api.delete).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: 'Yes, delete case' }))

    await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/api/diseases/cases/1'))
    expect(await screen.findByText('The disease case for COW-004 was deleted.')).toBeInTheDocument()
  })

  it('keeps the case when the delete is cancelled', async () => {
    mockApi()
    renderAt()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Delete case for COW-004' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }))
    expect(api.delete).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('animal profile', () => {
  it('shows the disease history and reports a case for that animal', async () => {
    mockApi()
    renderAt('/livestock/4')
    const user = userEvent.setup()

    const section = (await screen.findByRole('heading', { name: 'Disease history' })).closest('section')
    const row = (await within(section).findByText('Mastitis')).closest('tr')
    expect(row).toHaveTextContent('Moderate')
    expect(row).toHaveTextContent('Warning')

    await user.click(screen.getByRole('button', { name: 'Report disease case' }))
    const dialog = await screen.findByRole('dialog', { name: 'Report new disease case' })
    expect(dialog).toHaveTextContent('Animal: COW-004')              // fixed: no animal picker
    expect(within(dialog).queryByLabelText('Animal ID')).not.toBeInTheDocument()
    expect(within(dialog).getByLabelText('Species')).toHaveValue('Cow')
  })
})

describe('photo helpers', () => {
  it('accepts PNG and JPG up to 5 MB and explains everything else', () => {
    const { accepted, problems } = checkPhotos([file('a.png', 'image/png'), file('b.jpg', 'image/jpeg'), file('c.gif', 'image/gif'), file('d.png', 'image/png', PHOTO_RULES.maxBytes + 1), file('e.png', 'image/png', PHOTO_RULES.maxBytes)])
    expect(accepted.map((f) => f.name)).toEqual(['a.png', 'b.jpg', 'e.png'])     // exactly 5 MB is allowed
    expect(problems).toHaveLength(2)
  })

  it('counts pictures already chosen towards the limit of five', () => {
    const { accepted, problems } = checkPhotos([file('x.png', 'image/png'), file('y.png', 'image/png')], 4)
    expect(accepted.map((f) => f.name)).toEqual(['x.png'])
    expect(problems[0]).toMatch(/at most 5/)
  })

  it('writes sizes people can read', () => {
    expect(formatFileSize(512)).toBe('512 B')
    expect(formatFileSize(482113)).toBe('471 KB')
    expect(formatFileSize(6.5 * 1024 * 1024)).toBe('6.5 MB')
  })
})
