import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { AuthProvider } from '../auth/AuthContext'
import api from '../api/client'
import { downloadBlob } from '../utils/download'
import { todayISO } from '../utils/livestock'
import { HEALTH_REPORT, LIVESTOCK_REPORT, VACCINATION_REPORT } from './fixtures/reports'

vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }, getCsrfCookie: vi.fn().mockResolvedValue({}) }
})
vi.mock('../utils/download', () => ({ downloadBlob: vi.fn() }))

const FARMER = { user_id: 2, full_name: 'Ahmad Farhan', username: 'ahmad', email: 'a@x.test', role: 'FARMER', farm_id: 1, awaiting_farm: false }
const ADMIN = { user_id: 1, full_name: 'Nur Aisyah', username: 'admin', email: 'admin@x.test', role: 'ADMIN', farm_id: null, awaiting_farm: false }
const REPORTS = { livestock: LIVESTOCK_REPORT, health: HEALTH_REPORT, vaccination: VACCINATION_REPORT }
const HISTORY = [
  { report_id: 3, type: 'health', report_name: 'Health Report - Cows (2026-10-01 to 2026-10-31)', generated_at: '2026-11-29 09:00:00', filters: { species: 'COW', date_from: '2026-10-01', date_to: '2026-10-31', farm_id: null } },
  { report_id: 2, type: 'livestock', report_name: 'Livestock Report - All species', generated_at: '2026-11-28 14:00:00', filters: { species: null, date_from: null, date_to: null, farm_id: null } },
]
const page = (data) => ({ data, total: data.length, current_page: 1, last_page: 1 })

function mockApi({ me = FARMER, history = HISTORY, failGenerate = false, failDownload = false } = {}) {
  api.get.mockImplementation((url) => {
    if (url === '/api/me') return Promise.resolve({ data: { user: me } })
    if (url === '/api/reports/history') return Promise.resolve({ data: { data: history } })
    const m = url.match(/^\/api\/reports\/(livestock|health|vaccination)$/)
    if (m) return failDownload ? Promise.reject({ response: { status: 500, data: { message: 'Report server error' } } }) : Promise.resolve({ data: { report: REPORTS[m[1]] } })
    if (url === '/api/admin/farms') return Promise.resolve({ data: page([{ farm_id: 1, farm_name: 'Ladang Berkat' }, { farm_id: 2, farm_name: 'Ladang Sejahtera' }]) })
    if (url === '/api/notifications/unread-count') return Promise.resolve({ data: { total: 0, by_category: {} } })
    return Promise.resolve({ data: page([]) })
  })
  api.post.mockImplementation((url) => {
    const m = url.match(/^\/api\/reports\/(\w+)\/generate$/)
    if (!m) return Promise.reject({ response: { status: 404, data: { message: 'Not found' } } })
    if (failGenerate) return Promise.reject({ response: { status: 422, data: { message: 'x', errors: { date_to: ['The date to field must be a date after or equal to date from.'] } } } })
    return Promise.resolve({ data: { report: REPORTS[m[1]], history: HISTORY[0] } })
  })
}

const renderPage = () => render(<MemoryRouter initialEntries={['/reports']}><AuthProvider><App /></AuthProvider></MemoryRouter>)
const readBlob = (blob) => new Promise((resolve) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.readAsText(blob) })
const generate = async (user) => { await user.click(await screen.findByRole('button', { name: 'Generate Report' })) }
const historyCalls = () => api.get.mock.calls.filter(([u]) => u === '/api/reports/history').length

beforeEach(() => { vi.clearAllMocks() })

describe('the Reports page', () => {
  it('offers the three reports, the filters, and no downloads until a report has been generated', async () => {
    mockApi()
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Reports' })).toBeInTheDocument()
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Livestock', 'Health', 'Vaccination'])
    expect(screen.getByLabelText('From')).toBeInTheDocument()
    expect(screen.getByLabelText('To')).toBeInTheDocument()
    expect(screen.getByLabelText('Species')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Download PDF' })).not.toBeInTheDocument()     // the report is shown BEFORE it can be exported
    expect(screen.queryByRole('button', { name: 'Export CSV' })).not.toBeInTheDocument()
  })

  it('explains what the dates mean for each report', async () => {
    mockApi()
    renderPage()
    const user = userEvent.setup()
    expect(await screen.findByText(/select animals by the day they were acquired/)).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: 'Health' }))
    expect(screen.getByText(/health picture is as of now/)).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: 'Vaccination' }))
    expect(screen.getByText(/dates apply to vaccinations given/)).toBeInTheDocument()
  })

  it('gives admins a farm filter and farmers none', async () => {
    mockApi({ me: FARMER })
    const farmer = renderPage()
    await screen.findByRole('button', { name: 'Generate Report' })
    expect(screen.queryByLabelText('Farm')).not.toBeInTheDocument()
    farmer.unmount()
    mockApi({ me: ADMIN })
    renderPage()
    expect(await screen.findByLabelText('Farm')).toBeInTheDocument()
  })
})

describe('generating a report', () => {
  it('shows the livestock report on screen: cards, charts and tables', async () => {
    mockApi()
    renderPage()
    const user = userEvent.setup()
    await generate(user)

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/reports/livestock/generate', {}))      // no filters chosen = nothing sent
    const report = await screen.findByRole('region', { name: 'Livestock Report' })
    expect(within(within(report).getByRole('group', { name: 'Total animals' })).getByText('530')).toBeInTheDocument()
    expect(within(within(report).getByRole('group', { name: 'Chickens (birds)' })).getByText('520')).toBeInTheDocument()
    for (const chart of ['Livestock by species', 'By age group', 'By farm location']) expect(within(report).getByText(chart, { selector: 'figcaption' })).toBeInTheDocument()
    for (const table of ['By species', 'By age group', 'By farm location', 'Animal list']) expect(within(report).getByRole('region', { name: table })).toBeInTheDocument()
    expect(within(within(report).getByRole('region', { name: 'Animal list' })).getByText('COW-004')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Download PDF' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeInTheDocument()
  })

  it('shows the health and vaccination reports with the lists the requirements ask for', async () => {
    mockApi()
    renderPage()
    const user = userEvent.setup()

    await user.click(await screen.findByRole('tab', { name: 'Health' }))
    await generate(user)
    const health = await screen.findByRole('region', { name: 'Health Report' })
    expect(within(health).getByRole('region', { name: 'Animals needing attention' })).toHaveTextContent('Newcastle Disease')
    expect(within(health).getByRole('region', { name: 'Active disease occurrences' })).toBeInTheDocument()
    expect(within(within(health).getByRole('group', { name: 'Sick' })).getByText('1')).toBeInTheDocument()
    expect(api.post).toHaveBeenCalledWith('/api/reports/health/generate', {})

    await user.click(screen.getByRole('tab', { name: 'Vaccination' }))
    await generate(user)
    const vacc = await screen.findByRole('region', { name: 'Vaccination Report' })
    expect(within(vacc).getByRole('region', { name: 'Upcoming vaccinations' })).toHaveTextContent('Approved at 10:30')
    expect(within(vacc).getByRole('region', { name: 'Overdue boosters' })).toHaveTextContent('35')
    expect(within(within(vacc).getByRole('group', { name: 'Overdue' })).getByText('2')).toBeInTheDocument()
  })

  it('sends only the filters that were chosen', async () => {
    mockApi({ me: ADMIN })
    renderPage()
    const user = userEvent.setup()
    await user.selectOptions(await screen.findByLabelText('Species'), 'COW')
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-10-01' } })
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-10-31' } })
    await user.selectOptions(await within(screen.getByLabelText('Farm')).findByRole('option', { name: 'Ladang Sejahtera' }).then((o) => o.closest('select')), '2')
    await generate(user)
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/reports/livestock/generate', { species: 'COW', date_from: '2026-10-01', date_to: '2026-10-31', farm_id: '2' }))
  })

  it('refuses a "from" date after the "to" date before asking the server', async () => {
    mockApi()
    renderPage()
    await screen.findByRole('button', { name: 'Generate Report' })
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-10-20' } })
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-10-10' } })
    expect(await screen.findByRole('alert')).toHaveTextContent('"from" date is after the "to" date')
    expect(screen.getByRole('button', { name: 'Generate Report' })).toBeDisabled()
  })

  it('has quick ranges for the last 30 days, this month and all time', async () => {
    mockApi()
    renderPage()
    const user = userEvent.setup()
    await screen.findByRole('button', { name: 'Generate Report' })
    const now = new Date()
    const back29 = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29)

    await user.click(screen.getByRole('button', { name: 'Last 30 days' }))
    expect(screen.getByLabelText('From')).toHaveValue(todayISO(back29))
    expect(screen.getByLabelText('To')).toHaveValue(todayISO(now))
    await user.click(screen.getByRole('button', { name: 'This month' }))
    expect(screen.getByLabelText('From')).toHaveValue(todayISO(new Date(now.getFullYear(), now.getMonth(), 1)))
    await user.click(screen.getByRole('button', { name: 'All time' }))
    expect(screen.getByLabelText('From')).toHaveValue('')
    expect(screen.getByLabelText('To')).toHaveValue('')
  })

  it('clears the shown report when another report type is chosen', async () => {
    mockApi()
    renderPage()
    const user = userEvent.setup()
    await generate(user)
    await screen.findByRole('region', { name: 'Livestock Report' })
    await user.click(screen.getByRole('tab', { name: 'Health' }))
    expect(screen.queryByRole('region', { name: 'Livestock Report' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Download PDF' })).not.toBeInTheDocument()
  })

  it('shows the server message if the report cannot be generated, and no stale report', async () => {
    mockApi({ failGenerate: true })
    renderPage()
    await generate(userEvent.setup())
    expect(await screen.findByText(/date to field must be a date after or equal/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Download PDF' })).not.toBeInTheDocument()
  })
})

describe('downloading what is on screen', () => {
  it('saves a real PDF named after the report and the day', async () => {
    mockApi()
    renderPage()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('tab', { name: 'Health' }))
    await generate(user)
    await user.click(await screen.findByRole('button', { name: 'Download PDF' }))

    await waitFor(() => expect(downloadBlob).toHaveBeenCalledTimes(1))
    const [blob, filename] = downloadBlob.mock.calls[0]
    expect(filename).toMatch(/^LIMS_Health_Report_\d{4}-\d{2}-\d{2}\.pdf$/)
    expect(blob.type).toBe('application/pdf')
    expect(blob.size).toBeGreaterThan(1000)
  })

  it('saves a CSV that holds exactly the figures shown', async () => {
    mockApi()
    renderPage()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('tab', { name: 'Vaccination' }))
    await generate(user)
    const shown = within(await screen.findByRole('region', { name: 'Overdue boosters' })).getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell').map((c) => c.textContent))
    await user.click(screen.getByRole('button', { name: 'Export CSV' }))

    await waitFor(() => expect(downloadBlob).toHaveBeenCalledTimes(1))
    const [blob, filename] = downloadBlob.mock.calls[0]
    expect(filename).toMatch(/^LIMS_Vaccination_Report_\d{4}-\d{2}-\d{2}\.csv$/)
    const text = await readBlob(blob)
    expect(text).toContain('LIMS Vaccination Report')
    for (const row of shown) expect(text).toContain(row.join(','))                  // every row of the on-screen table is in the file
  })
})

describe('Recent Reports', () => {
  it('lists name, type and date, newest first', async () => {
    mockApi()
    renderPage()
    const section = (await screen.findByRole('heading', { name: 'Recent Reports' })).closest('section')
    await within(section).findByText('Health Report - Cows (2026-10-01 to 2026-10-31)')           // wait until the list has loaded
    const rows = within(section).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(2)
    expect(rows[0]).toHaveTextContent('Health Report - Cows (2026-10-01 to 2026-10-31)')
    expect(rows[0]).toHaveTextContent('Health')
    expect(rows[0]).toHaveTextContent('2026')
    expect(rows[1]).toHaveTextContent('Livestock')
  })

  it('says so when nothing has been generated yet', async () => {
    mockApi({ history: [] })
    renderPage()
    expect(await screen.findByText('No reports yet. Generate one above.')).toBeInTheDocument()
  })

  it('adds a newly generated report to the list', async () => {
    mockApi()
    renderPage()
    await screen.findByRole('heading', { name: 'Recent Reports' })
    const before = historyCalls()
    await generate(userEvent.setup())
    await waitFor(() => expect(historyCalls()).toBeGreaterThan(before))
  })

  it('downloads an earlier report again, re-running it with the same saved filters', async () => {
    mockApi()
    renderPage()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Download PDF of Health Report - Cows (2026-10-01 to 2026-10-31)' }))

    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/reports/health', { params: { species: 'COW', date_from: '2026-10-01', date_to: '2026-10-31' } }))
    await waitFor(() => expect(downloadBlob).toHaveBeenCalledTimes(1))
    expect(downloadBlob.mock.calls[0][1]).toMatch(/\.pdf$/)
  })

  it('downloads an earlier report as CSV too, and leaves out filters that were never set', async () => {
    mockApi()
    renderPage()
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Download CSV of Livestock Report - All species' }))
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/reports/livestock', { params: {} }))
    await waitFor(() => expect(downloadBlob).toHaveBeenCalledTimes(1))
    expect(downloadBlob.mock.calls[0][1]).toMatch(/\.csv$/)
  })

  it('shows the server message if an earlier report cannot be re-run', async () => {
    mockApi({ failDownload: true })
    renderPage()
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Download PDF of Livestock Report - All species' }))
    expect(await screen.findByText('Report server error')).toBeInTheDocument()
    expect(downloadBlob).not.toHaveBeenCalled()
  })
})
