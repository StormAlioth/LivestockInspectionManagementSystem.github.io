import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import QRCode from 'qrcode'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { AuthProvider } from '../auth/AuthContext'
import api from '../api/client'
import { decodeQrFromFile } from '../utils/qr'

vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }, getCsrfCookie: vi.fn().mockResolvedValue({}) }
})
// Keep the real QR decoder and messages; only the picture-file reader (needs a real browser) is faked.
vi.mock('../utils/qr', async (importOriginal) => ({ ...(await importOriginal()), decodeQrFromFile: vi.fn() }))
vi.mock('qrcode', () => ({ default: { toDataURL: vi.fn().mockResolvedValue('data:image/png;base64,AAAA') } }))

const FARMER = { user_id: 2, full_name: 'Ahmad Farhan', username: 'ahmad', email: 'a@x.test', role: 'FARMER', farm_id: 1, awaiting_farm: false }
const ADMIN = { user_id: 1, full_name: 'Nur Aisyah', username: 'admin', email: 'admin@x.test', role: 'ADMIN', farm_id: null, awaiting_farm: false }
const TAG = 'LIMS:3f2b8c1e-9d4a-4e7b-8a61-0c5d2e9f7b11'

const ANIMALS = [
  { livestock_id: 9, farm_id: 1, farm_name: 'Ladang Berkat', tag_code: 'GOAT-104', name: 'Dara', species: 'GOAT', breed: 'Boer', gender: 'FEMALE', quantity: 1, birth_date: '2025-12-01', acquisition_date: '2026-04-01', health_status: 'HEALTHY', location_id: null, location_name: null, latest_weight_kg: 28, latest_weight_date: '2026-09-01', last_inspected_at: null },
  { livestock_id: 4, farm_id: 1, farm_name: 'Ladang Berkat', tag_code: 'COW-004', name: 'Mawar', species: 'COW', breed: 'Friesian', gender: 'FEMALE', quantity: 1, birth_date: '2022-10-01', acquisition_date: '2024-10-01', health_status: 'SICK', location_id: 1, location_name: 'Barn A', latest_weight_kg: 498, latest_weight_date: '2026-10-11', last_inspected_at: '2026-10-11 08:15:00' },
]
const COW = { ...ANIMALS[1], livestock_id: 1, tag_code: 'COW-001', name: 'Bella', health_status: 'HEALTHY', latest_weight_kg: 448, birth_date_is_estimated: true, created_by_name: 'Ahmad Farhan' }
const SUMMARY = { total: 7, healthy: 5, under_observation: 1, attention: 1 }
const HISTORY = [
  { inspection_id: 3, inspected_at: '2026-10-14 09:30:00', method: 'QR_SCAN', health_status: 'HEALTHY', notes: 'Eating well', inspected_by: 'Ahmad Farhan' },
  { inspection_id: 2, inspected_at: '2026-10-01 10:00:00', method: 'MANUAL', health_status: 'SICK', notes: null, inspected_by: 'Hafiz Bin Rahman' },
]
const page = (data) => ({ data, total: data.length, current_page: 1, last_page: 1 })
const notFound = () => Promise.reject({ response: { status: 404, data: { message: 'Not found' } } })

function mockApi({ me = FARMER, animals = ANIMALS, summary = SUMMARY } = {}) {
  api.get.mockImplementation((url) => {
    if (url === '/api/me') return Promise.resolve({ data: { user: me } })
    if (url === '/api/health/inspections/summary') return Promise.resolve({ data: { summary } })
    if (url === '/api/health/inspections') return Promise.resolve({ data: page(animals) })
    if (url === '/api/admin/farms') return Promise.resolve({ data: page([{ farm_id: 1, farm_name: 'Ladang Berkat' }]) })
    if (url === '/api/livestock/1') return Promise.resolve({ data: { livestock: COW } })
    if (url === '/api/livestock/1/weights') return Promise.resolve({ data: { data: [{ weight_id: 1, weight_kg: 448, measured_on: '2026-10-10', recorded_by: 'Ahmad Farhan', notes: null }] } })
    if (url === '/api/livestock/1/inspections') return Promise.resolve({ data: { data: HISTORY } })
    if (url === '/api/livestock/1/qr') return Promise.resolve({ data: { payload: TAG, tag_code: 'COW-001', name: 'Bella' } })
    return notFound()
  })
}

const renderAt = (path) => render(<MemoryRouter initialEntries={[path]}><AuthProvider><App /></AuthProvider></MemoryRouter>)
const summaryCalls = () => api.get.mock.calls.filter(([url]) => url === '/api/health/inspections/summary')

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { vi.unstubAllGlobals() })

describe('Health Management section', () => {
  it('opens on Inspection Records and offers all three sub-pages', async () => {
    mockApi()
    renderAt('/health')
    expect(await screen.findByRole('heading', { name: 'Inspection Records' })).toBeInTheDocument()
    const tabs = screen.getByRole('navigation', { name: 'Health Management sections' })
    expect(within(tabs).getByRole('link', { name: 'Inspection Records' })).toBeInTheDocument()
    expect(within(tabs).getByRole('link', { name: 'Vaccination Records' })).toBeInTheDocument()
    expect(within(tabs).getByRole('link', { name: 'Disease Records' })).toBeInTheDocument()
  })
})

describe('Inspection Records page', () => {
  it('shows the four summary cards with their counts', async () => {
    mockApi()
    renderAt('/health/inspections')
    for (const [label, value] of [['Total Animals', '7'], ['Healthy', '5'], ['Under Observation', '1'], ['Attention', '1']]) {
      expect(await within(await screen.findByRole('group', { name: label })).findByText(value)).toBeInTheDocument()
    }
  })

  it('lists animals with status and last-inspected, flagging animals never inspected', async () => {
    mockApi()
    renderAt('/health/inspections')
    const table = await screen.findByRole('table')
    const never = (await within(table).findByText('GOAT-104')).closest('tr')
    expect(within(never).getByText('Never')).toBeInTheDocument()
    const sick = within(table).getByText('COW-004').closest('tr')
    expect(within(sick).getByText('Sick')).toBeInTheDocument()
    expect(within(sick).getByText(/2026/)).toBeInTheDocument()
    expect(within(sick).getByText('498 kg')).toBeInTheDocument()
  })

  it('shows "No records found." when nothing matches', async () => {
    mockApi({ animals: [] })
    renderAt('/health/inspections')
    expect(await screen.findByText('No records found.')).toBeInTheDocument()
  })

  it('sends species, status, search and date filters to the server (and species to the cards)', async () => {
    mockApi()
    renderAt('/health/inspections')
    const user = userEvent.setup()
    await screen.findByText('COW-004')

    await user.selectOptions(screen.getByLabelText('Filter by species'), 'COW')
    await user.selectOptions(screen.getByLabelText('Filter by health status'), 'SICK')
    await user.type(screen.getByRole('searchbox', { name: 'Search animals' }), 'mawar')
    await user.type(screen.getByLabelText('Last inspected from'), '2026-10-01')
    await user.type(screen.getByLabelText('to'), '2026-10-31')

    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/health/inspections', { params: expect.objectContaining({
      species: 'COW', status: 'SICK', search: 'mawar', date_from: '2026-10-01', date_to: '2026-10-31',
    }) }))
    expect(api.get).toHaveBeenCalledWith('/api/health/inspections/summary', { params: expect.objectContaining({ species: 'COW' }) })
  })

  it('refuses a date range that ends before it starts, without asking the server', async () => {
    mockApi()
    renderAt('/health/inspections')
    const user = userEvent.setup()
    await screen.findByText('COW-004')

    await user.type(screen.getByLabelText('Last inspected from'), '2026-10-20')
    await user.type(screen.getByLabelText('to'), '2026-10-10')

    expect(await screen.findByRole('alert')).toHaveTextContent('"from" date is after the "to" date')
    const calls = api.get.mock.calls.filter(([u, c]) => u === '/api/health/inspections' && c.params.date_from === '2026-10-20' && c.params.date_to === '2026-10-10')
    expect(calls).toHaveLength(0)     // the impossible range was never sent
  })

  it('records an inspection, then refreshes the cards', async () => {
    mockApi()
    api.post.mockResolvedValue({ data: { inspection_id: 9, livestock: { ...ANIMALS[0], health_status: 'UNDER_OBSERVATION' } } })
    renderAt('/health/inspections')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Record inspection for GOAT-104' }))
    const dialog = await screen.findByRole('dialog', { name: 'Record inspection: GOAT-104' })
    expect(within(dialog).getByLabelText('Health status found')).toHaveValue('HEALTHY')    // starts at the current status
    const cardsBefore = summaryCalls().length

    await user.selectOptions(within(dialog).getByLabelText('Health status found'), 'UNDER_OBSERVATION')
    await user.type(within(dialog).getByLabelText('Notes (optional)'), 'Slight limp')
    await user.click(within(dialog).getByRole('button', { name: 'Save inspection' }))

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/livestock/9/inspections', { health_status: 'UNDER_OBSERVATION', notes: 'Slight limp', method: 'MANUAL' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Inspection recorded for GOAT-104.')
    await waitFor(() => expect(summaryCalls().length).toBeGreaterThan(cardsBefore))      // cards re-read (03_01_05)
  })

  it('has a "Scan cow QR" button that opens the QR Health Check page', async () => {
    mockApi()
    renderAt('/health/inspections')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('link', { name: 'Scan cow QR' }))
    expect(await screen.findByRole('heading', { name: 'QR Health Check' })).toBeInTheDocument()
  })

  it('gives admins a farm filter and a farm column', async () => {
    mockApi({ me: ADMIN })
    renderAt('/health/inspections')
    expect(await screen.findByLabelText('Filter by farm')).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Farm' })).toBeInTheDocument()
  })
})

describe('QR Health Check page', () => {
  const upload = async (user) => user.upload(screen.getByLabelText('Upload QR image'), new File(['x'], 'tag.png', { type: 'image/png' }))

  it('shows the animal in the Scanned Result panel after an uploaded QR image is read', async () => {
    mockApi()
    decodeQrFromFile.mockResolvedValue(TAG)
    api.post.mockResolvedValue({ data: { livestock: { ...COW } } })
    renderAt('/health/inspections/scan')
    const user = userEvent.setup()

    await screen.findByRole('heading', { name: 'Scanned result' })
    await upload(user)

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/qr/lookup', { code: TAG }))
    const panel = (await screen.findByText('Bella')).closest('section')
    expect(panel).toHaveTextContent('COW-001')
    expect(panel).toHaveTextContent('Cow')
    expect(panel).toHaveTextContent('Friesian')    // breed from the record
    expect(within(panel).getByText('Healthy')).toBeInTheDocument()
    expect(within(panel).getByRole('link', { name: 'Open full health record' })).toHaveAttribute('href', '/livestock/1')
  })

  it('tells the user when the QR code is not a LIMS tag', async () => {
    mockApi()
    decodeQrFromFile.mockResolvedValue('https://example.com/menu')
    api.post.mockRejectedValue({ response: { status: 422, data: { message: 'This QR code is not a LIMS animal tag.' } } })
    renderAt('/health/inspections/scan')
    await screen.findByRole('heading', { name: 'Scanned result' })
    await upload(userEvent.setup())
    expect(await screen.findByRole('alert')).toHaveTextContent('not a LIMS animal tag')
  })

  it('tells the user when the tag is not found in the system', async () => {
    mockApi()
    decodeQrFromFile.mockResolvedValue(TAG)
    api.post.mockRejectedValue({ response: { status: 404, data: { message: 'This QR tag was not found in the system.' } } })
    renderAt('/health/inspections/scan')
    await screen.findByRole('heading', { name: 'Scanned result' })
    await upload(userEvent.setup())
    expect(await screen.findByRole('alert')).toHaveTextContent('was not found in the system')
  })

  it('tells the user when the picture has no QR code, without calling the server', async () => {
    mockApi()
    decodeQrFromFile.mockResolvedValue(null)
    renderAt('/health/inspections/scan')
    await screen.findByRole('heading', { name: 'Scanned result' })
    await upload(userEvent.setup())
    expect(await screen.findByRole('alert')).toHaveTextContent('No QR code could be found')
    expect(api.post).not.toHaveBeenCalled()
  })

  it('tells the user when the file is not a readable image', async () => {
    mockApi()
    decodeQrFromFile.mockRejectedValue(new Error('bad image'))
    renderAt('/health/inspections/scan')
    await screen.findByRole('heading', { name: 'Scanned result' })
    await upload(userEvent.setup())
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be read as an image')
  })

  it('shows a clear message when camera permission is denied', async () => {
    mockApi()
    vi.stubGlobal('navigator', { ...navigator, mediaDevices: { getUserMedia: vi.fn().mockRejectedValue(Object.assign(new Error('x'), { name: 'NotAllowedError' })) } })
    renderAt('/health/inspections/scan')
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Start camera' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Camera access was denied')
    expect(screen.getByRole('button', { name: 'Start camera' })).toBeInTheDocument()     // can try again
  })

  it('explains when the browser has no camera support', async () => {
    mockApi()
    vi.stubGlobal('navigator', { ...navigator, mediaDevices: undefined })
    renderAt('/health/inspections/scan')
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Start camera' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('localhost or over HTTPS')
  })

  it('shows the on-screen alignment guide', async () => {
    mockApi()
    renderAt('/health/inspections/scan')
    expect(await screen.findByText(/Align the QR code inside the frame/)).toBeInTheDocument()
  })

  it('records an inspection straight from the scan result, marked as a QR scan', async () => {
    mockApi()
    decodeQrFromFile.mockResolvedValue(TAG)
    api.post.mockResolvedValueOnce({ data: { livestock: { ...COW } } })
      .mockResolvedValueOnce({ data: { inspection_id: 5, livestock: { ...COW, health_status: 'SICK' } } })
    renderAt('/health/inspections/scan')
    const user = userEvent.setup()
    await screen.findByRole('heading', { name: 'Scanned result' })
    await upload(user)

    await user.click(await screen.findByRole('button', { name: 'Record inspection' }))
    const dialog = await screen.findByRole('dialog')
    await user.selectOptions(within(dialog).getByLabelText('Health status found'), 'SICK')
    await user.click(within(dialog).getByRole('button', { name: 'Save inspection' }))

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/livestock/1/inspections', expect.objectContaining({ health_status: 'SICK', method: 'QR_SCAN' })))
    expect(await screen.findByRole('status')).toHaveTextContent('Inspection recorded for COW-001.')
    const panel = screen.getByRole('heading', { name: 'Scanned result' }).closest('section')
    expect(within(panel).getByText('Sick')).toBeInTheDocument()                          // badge updated in place
  })
})

describe('animal profile: inspection history and QR tag', () => {
  it('lists the inspection history, newest first, with method and inspector', async () => {
    mockApi()
    renderAt('/livestock/1')
    const section = (await screen.findByRole('heading', { name: 'Inspection history' })).closest('section')
    const rows = within(section).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveTextContent('QR scan')
    expect(rows[0]).toHaveTextContent('Ahmad Farhan')
    expect(rows[0]).toHaveTextContent('Eating well')
    expect(rows[1]).toHaveTextContent('Manual')
    expect(rows[1]).toHaveTextContent('Hafiz Bin Rahman')
  })

  it('shows the QR tag for printing, encoding the random token (not the animal ID)', async () => {
    mockApi()
    const print = vi.fn()
    vi.stubGlobal('print', print)
    renderAt('/livestock/1')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'QR tag' }))
    const dialog = await screen.findByRole('dialog', { name: 'QR tag' })
    expect(await within(dialog).findByAltText('QR tag for COW-001')).toBeInTheDocument()
    expect(QRCode.toDataURL).toHaveBeenCalledWith(TAG, expect.anything())
    expect(TAG).not.toContain('COW-001')

    await user.click(within(dialog).getByRole('button', { name: 'Print tag' }))
    expect(print).toHaveBeenCalled()
  })

  it('records an inspection from the profile and reloads the history', async () => {
    mockApi()
    api.post.mockResolvedValue({ data: { inspection_id: 7, livestock: COW } })
    renderAt('/livestock/1')
    const user = userEvent.setup()
    await screen.findByRole('heading', { name: 'Inspection history' })
    const loadsBefore = api.get.mock.calls.filter(([u]) => u === '/api/livestock/1/inspections').length

    await user.click(screen.getByRole('button', { name: 'Record inspection' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Save inspection' }))

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/livestock/1/inspections', expect.objectContaining({ method: 'MANUAL' })))
    await waitFor(() => expect(api.get.mock.calls.filter(([u]) => u === '/api/livestock/1/inspections').length).toBeGreaterThan(loadsBefore))
  })
})
