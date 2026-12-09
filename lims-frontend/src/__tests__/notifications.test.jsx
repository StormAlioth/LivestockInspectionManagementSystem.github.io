import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { AuthProvider } from '../auth/AuthContext'
import api from '../api/client'
import { NotificationsProvider, useNotifications } from '../context/NotificationsContext'
import { notificationTarget } from '../utils/notifications'
import { timeAgo } from '../utils/time'

vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }, getCsrfCookie: vi.fn().mockResolvedValue({}) }
})

const FARMER = { user_id: 2, full_name: 'Ahmad Farhan', username: 'ahmad', email: 'a@x.test', role: 'FARMER', farm_id: 1, awaiting_farm: false }

const pad = (n) => String(n).padStart(2, '0')
/** A database-style timestamp ("YYYY-MM-DD HH:MM:SS") for `minutes` minutes ago, so the test never goes out of date. */
const stamp = (minutes) => {
  const d = new Date(Date.now() - minutes * 60000)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}
const note = (over) => ({ notification_id: 1, category: 'VACCINATION', title: 'Vaccination due soon', message: 'COW-001 FMD booster is due in 20 days.', related_type: 'LIVESTOCK', related_id: 1, is_read: false, created_at: stamp(120), read_at: null, ...over })

const NOTES = [
  note(),
  note({ notification_id: 2, category: 'DISEASE_ALERT', title: 'Health alert: COW-004', message: 'Mastitis case is still in WARNING status.', related_type: 'DISEASE_CASE', related_id: 1, created_at: stamp(300) }),
  note({ notification_id: 3, category: 'VET', title: 'Appointment approved', message: 'COW-002 vaccination approved.', related_type: 'APPOINTMENT', related_id: 2, created_at: stamp(1500) }),
  note({ notification_id: 4, category: 'INSPECTION', title: 'Inspection scheduled', message: 'Routine inspection for Barn A tomorrow.', related_type: 'LIVESTOCK', related_id: null, is_read: true, created_at: stamp(1500) }),
  note({ notification_id: 5, category: 'SYSTEM', title: 'Welcome to LIMS', message: 'Your account is active.', related_type: null, related_id: null, is_read: true, created_at: stamp(60 * 24 * 30) }),
]
const COUNTS = { total: 3, by_category: { INSPECTION: 0, VACCINATION: 1, DISEASE_ALERT: 1, VET: 1, SYSTEM: 0 } }
const page = (data) => ({ data, total: data.length, current_page: 1, last_page: 1 })
const notFound = () => Promise.reject({ response: { status: 404, data: { message: 'Not found' } } })

function mockApi({ items = NOTES, counts = COUNTS } = {}) {
  api.get.mockImplementation((url, cfg) => {
    if (url === '/api/me') return Promise.resolve({ data: { user: FARMER } })
    if (url === '/api/notifications/unread-count') return Promise.resolve({ data: counts })
    if (url === '/api/notifications') {
      const category = cfg?.params?.category
      return Promise.resolve({ data: page(category ? items.filter((n) => n.category === category) : items) })
    }
    if (url === '/api/livestock/1') return Promise.resolve({ data: { livestock: { livestock_id: 1, tag_code: 'COW-001', name: 'Bella', species: 'COW', breed: 'Brahman', gender: 'FEMALE', quantity: 1, birth_date: '2023-01-01', acquisition_date: '2024-01-01', health_status: 'HEALTHY', location_name: null, latest_weight_kg: 448, latest_weight_date: '2026-10-01', birth_date_is_estimated: true, created_by_name: 'Ahmad', farm_id: 1, farm_name: 'F' } } })
    if (url === '/api/livestock/1/weights') return Promise.resolve({ data: { data: [] } })
    return notFound()
  })
}

const renderAt = (path = '/notifications') => render(<MemoryRouter initialEntries={[path]}><AuthProvider><App /></AuthProvider></MemoryRouter>)
const unreadCountCalls = () => api.get.mock.calls.filter(([url]) => url === '/api/notifications/unread-count').length

beforeEach(() => { vi.clearAllMocks() })

describe('the bell', () => {
  it('shows how many notifications are unread', async () => {
    mockApi()
    renderAt('/')
    const bell = await screen.findByRole('link', { name: 'Notifications, 3 unread' })
    expect(bell).toHaveAttribute('href', '/notifications')
    expect(within(bell).getByText('3')).toBeInTheDocument()
  })

  it('shows no number when everything is read', async () => {
    mockApi({ counts: { total: 0, by_category: {} } })
    renderAt('/')
    const bell = await screen.findByRole('link', { name: 'Notifications' })
    expect(bell).not.toHaveTextContent(/\d/)
  })

  it('shows 99+ for very large numbers', async () => {
    mockApi({ counts: { total: 250, by_category: {} } })
    renderAt('/')
    expect(await screen.findByText('99+')).toBeInTheDocument()
  })

  it('stays quiet if the count cannot be loaded', async () => {
    api.get.mockImplementation((url) => (url === '/api/me' ? Promise.resolve({ data: { user: FARMER } }) : notFound()))
    renderAt('/')
    expect(await screen.findByRole('link', { name: 'Notifications' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()   // the page itself is fine
  })

  it('opens the notification page', async () => {
    mockApi()
    renderAt('/')
    await userEvent.setup().click(await screen.findByRole('link', { name: /Notifications/ }))
    expect(await screen.findByRole('heading', { name: 'Notifications' })).toBeInTheDocument()
  })
})

describe('notification page', () => {
  it('lists notifications with title, message and "time ago", newest as given', async () => {
    mockApi()
    renderAt()
    const list = await screen.findByRole('region', { name: 'Notification list' })
    const items = await within(list).findAllByRole('listitem')
    expect(items).toHaveLength(5)
    expect(items[0]).toHaveTextContent('Vaccination due soon')
    expect(items[0]).toHaveTextContent('COW-001 FMD booster is due in 20 days.')
    expect(items[0]).toHaveTextContent('2 hours ago')
    expect(items[1]).toHaveTextContent('5 hours ago')
    expect(items[2]).toHaveTextContent('1 day ago')
    expect(items[4]).not.toHaveTextContent('ago')                // a month old: shows a plain date instead
  })

  it('marks unread items with a red dot and leaves read ones plain', async () => {
    mockApi()
    renderAt()
    const items = await within(await screen.findByRole('region', { name: 'Notification list' })).findAllByRole('listitem')
    expect(within(items[0]).getByRole('img', { name: 'Unread' })).toBeInTheDocument()
    expect(within(items[3]).queryByRole('img', { name: 'Unread' })).not.toBeInTheDocument()
    expect(screen.getAllByRole('img', { name: 'Unread' })).toHaveLength(3)
  })

  it('has the six tabs of the sketch, with unread numbers on them', async () => {
    mockApi()
    renderAt()
    const tabs = await screen.findAllByRole('tab')
    expect(tabs.map((t) => t.textContent.replace(/\d+ unread$|\d+$/g, '').trim())).toEqual(['All', 'Inspection', 'Vaccination', 'Disease Alert', 'Vet', 'System'])
    await waitFor(() => expect(screen.getByRole('tab', { name: /^All/ })).toHaveTextContent('3'))      // numbers load just after the tabs
    expect(screen.getByRole('tab', { name: /^Vet/ })).toHaveTextContent('1')
    expect(screen.getByRole('tab', { name: /^Vaccination/ })).toHaveTextContent('1')
    expect(screen.getByRole('tab', { name: /^System/ })).not.toHaveTextContent(/\d/)
  })

  it('shows one category when a tab is chosen, and everything again for All', async () => {
    mockApi()
    renderAt()
    const user = userEvent.setup()
    await screen.findByText('Welcome to LIMS')

    await user.click(screen.getByRole('tab', { name: /^Vet/ }))
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/notifications', { params: expect.objectContaining({ category: 'VET' }) }))
    expect(await screen.findByText('Appointment approved')).toBeInTheDocument()
    expect(screen.queryByText('Welcome to LIMS')).not.toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /^Vet/ })).toHaveAttribute('aria-selected', 'true')

    await user.click(screen.getByRole('tab', { name: /^All/ }))
    expect(await screen.findByText('Welcome to LIMS')).toBeInTheDocument()
  })

  it('says so when a tab or the whole list is empty', async () => {
    mockApi({ items: [NOTES[0]] })
    renderAt()
    const user = userEvent.setup()
    await screen.findByText('Vaccination due soon')
    await user.click(screen.getByRole('tab', { name: /^System/ }))
    expect(await screen.findByText('No notifications in this tab.')).toBeInTheDocument()
  })

  it('says so when there are no notifications at all', async () => {
    mockApi({ items: [], counts: { total: 0, by_category: {} } })
    renderAt()
    expect(await screen.findByText('You have no notifications.')).toBeInTheDocument()
  })
})

describe('opening notifications', () => {
  it('marks an unread one as read, refreshes the bell, and goes to what it is about', async () => {
    mockApi()
    api.post.mockResolvedValue({ data: { notification: { ...NOTES[0], is_read: true } } })
    renderAt()
    const user = userEvent.setup()
    const before = await (async () => { await screen.findByText('Vaccination due soon'); return unreadCountCalls() })()

    await user.click(screen.getByRole('button', { name: /Vaccination due soon/ }))

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/notifications/1/read'))
    expect(await screen.findByRole('heading', { name: 'COW-001 - Bella' })).toBeInTheDocument()     // the animal it was about
    expect(unreadCountCalls()).toBeGreaterThan(before)                                                // the bell number was re-read
  })

  it('does not mark an already-read notification again', async () => {
    mockApi({ items: [note({ is_read: true })], counts: { total: 0, by_category: {} } })
    renderAt()
    await userEvent.setup().click(await screen.findByRole('button', { name: /Vaccination due soon/ }))
    expect(await screen.findByRole('heading', { name: 'COW-001 - Bella' })).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('marks an information-only notification as read and stays on the page', async () => {
    mockApi({ items: [note({ notification_id: 9, category: 'SYSTEM', title: 'Farm assigned', related_type: null, related_id: null })] })
    api.post.mockResolvedValue({ data: { notification: {} } })
    renderAt()
    await userEvent.setup().click(await screen.findByRole('button', { name: /Farm assigned/ }))
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/notifications/9/read'))
    expect(screen.getByRole('heading', { name: 'Notifications' })).toBeInTheDocument()
  })

  it('still opens the page it is about if marking it read fails', async () => {
    mockApi()
    api.post.mockRejectedValue({ response: { status: 500, data: { message: 'boom' } } })
    renderAt()
    await userEvent.setup().click(await screen.findByRole('button', { name: /Vaccination due soon/ }))
    expect(await screen.findByRole('heading', { name: 'COW-001 - Bella' })).toBeInTheDocument()
  })
})

describe('marking everything as read', () => {
  it('marks all of them and says how many', async () => {
    mockApi()
    api.post.mockResolvedValue({ data: { updated: 3 } })
    renderAt()
    await screen.findByText('Vaccination due soon')
    await userEvent.setup().click(screen.getByRole('button', { name: 'Mark all as read' }))
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/notifications/read-all', {}))
    expect(await screen.findByText('3 notifications marked as read.')).toBeInTheDocument()
  })

  it('marks only the open tab', async () => {
    mockApi()
    api.post.mockResolvedValue({ data: { updated: 1 } })
    renderAt()
    const user = userEvent.setup()
    await screen.findByText('Vaccination due soon')
    await user.click(screen.getByRole('tab', { name: /^Vet/ }))
    await user.click(screen.getByRole('button', { name: 'Mark all as read' }))
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/notifications/read-all', { category: 'VET' }))
    expect(await screen.findByText('1 notification marked as read.')).toBeInTheDocument()
  })

  it('is disabled when there is nothing unread', async () => {
    mockApi({ counts: { total: 0, by_category: {} } })
    renderAt()
    await screen.findByText('Vaccination due soon')
    expect(screen.getByRole('button', { name: 'Mark all as read' })).toBeDisabled()
  })
})

describe('keeping the bell up to date', () => {
  function Probe() { const { counts } = useNotifications(); return <p data-testid="total">{counts.total}</p> }

  it('re-reads the count on a timer and stops when the page is left', async () => {
    mockApi()
    const view = render(<NotificationsProvider intervalMs={30}><Probe /></NotificationsProvider>)
    expect(await screen.findByText('3')).toBeInTheDocument()
    await waitFor(() => expect(unreadCountCalls()).toBeGreaterThanOrEqual(3))

    view.unmount()
    const after = unreadCountCalls()
    await new Promise((r) => setTimeout(r, 120))
    expect(unreadCountCalls()).toBe(after)                    // no more requests once the shell is gone
  })

  it('re-reads the count when the browser tab becomes visible again', async () => {
    mockApi()
    render(<NotificationsProvider intervalMs={600000}><Probe /></NotificationsProvider>)
    await screen.findByText('3')
    const before = unreadCountCalls()
    document.dispatchEvent(new Event('visibilitychange'))
    await waitFor(() => expect(unreadCountCalls()).toBeGreaterThan(before))
  })
})

describe('timeAgo', () => {
  const NOW = new Date(2026, 9, 17, 12, 0, 0)
  const ago = (seconds) => new Date(NOW.getTime() - seconds * 1000)

  it('uses the right unit and plural', () => {
    expect(timeAgo(ago(5), NOW)).toBe('just now')
    expect(timeAgo(ago(44), NOW)).toBe('just now')
    expect(timeAgo(ago(45), NOW)).toBe('1 minute ago')
    expect(timeAgo(ago(5 * 60), NOW)).toBe('5 minutes ago')
    expect(timeAgo(ago(59 * 60), NOW)).toBe('59 minutes ago')
    expect(timeAgo(ago(60 * 60), NOW)).toBe('1 hour ago')
    expect(timeAgo(ago(2 * 3600 + 20), NOW)).toBe('2 hours ago')
    expect(timeAgo(ago(23 * 3600), NOW)).toBe('23 hours ago')
    expect(timeAgo(ago(24 * 3600), NOW)).toBe('1 day ago')
    expect(timeAgo(ago(3 * 86400), NOW)).toBe('3 days ago')
    expect(timeAgo(ago(6 * 86400 + 3600), NOW)).toBe('6 days ago')
  })

  it('shows a plain date from a week on', () => {
    expect(timeAgo(ago(7 * 86400), NOW)).toMatch(/2026/)
    expect(timeAgo(ago(7 * 86400), NOW)).not.toMatch(/ago/)
  })

  it('reads the database format and ISO, and survives bad input', () => {
    expect(timeAgo('2026-10-17 10:00:00', NOW)).toBe('2 hours ago')
    expect(timeAgo('2026-10-17T10:00:00', NOW)).toBe('2 hours ago')
    expect(timeAgo(null, NOW)).toBe('')
    expect(timeAgo('garbage', NOW)).toBe('')
  })

  it('does not show negative times when the server clock is slightly ahead', () => {
    expect(timeAgo(new Date(NOW.getTime() + 30000), NOW)).toBe('just now')
  })
})

describe('where a notification leads', () => {
  it('maps each kind to a page, and information-only ones to nothing', () => {
    expect(notificationTarget({ related_type: 'LIVESTOCK', related_id: 7 })).toBe('/livestock/7')
    expect(notificationTarget({ related_type: 'LIVESTOCK', related_id: null })).toBeNull()
    expect(notificationTarget({ related_type: 'DISEASE_CASE', related_id: 3 })).toBe('/health/diseases')
    expect(notificationTarget({ related_type: 'APPOINTMENT', related_id: 2 })).toBe('/health/vaccinations')
    expect(notificationTarget({ related_type: 'USER', related_id: 6 })).toBe('/admin/users')
    expect(notificationTarget({ related_type: 'FARM', related_id: 1 })).toBe('/livestock')
    expect(notificationTarget({ related_type: null, related_id: null })).toBeNull()
  })
})
