import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { AuthProvider } from '../auth/AuthContext'
import api from '../api/client'

vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() }, getCsrfCookie: vi.fn().mockResolvedValue({}) }
})

const ADMIN  = { user_id: 1, full_name: 'Nur Aisyah', username: 'admin', email: 'admin@x.test', role: 'ADMIN', farm_id: null, awaiting_farm: false }
const FARMER = { user_id: 2, full_name: 'Ahmad Farhan', username: 'ahmad', email: 'a@x.test', role: 'FARMER', farm_id: 1, awaiting_farm: false }

const USERS = [
  { user_id: 1, full_name: 'Nur Aisyah', username: 'admin', email: 'admin@x.test', role: 'ADMIN', account_status: 'ACTIVE', farm_id: null, farm_name: null, last_login_at: null },
  { user_id: 2, full_name: 'Ahmad Farhan', username: 'ahmad', email: 'a@x.test', role: 'FARMER', account_status: 'ACTIVE', farm_id: 1, farm_name: 'Ladang Berkat', last_login_at: null },
  { user_id: 6, full_name: 'Nurul Huda', username: 'nurul', email: 'n@x.test', role: 'FARMER', account_status: 'ACTIVE', farm_id: null, farm_name: null, last_login_at: null },
  { user_id: 7, full_name: 'Razak Ismail', username: 'razak', email: 'r@x.test', role: 'FARMER', account_status: 'INACTIVE', farm_id: 3, farm_name: 'Ladang Maju', last_login_at: null },
]
const FARMS = [
  { farm_id: 1, farm_name: 'Ladang Berkat', address: 'Jitra, Kedah', owner_name: 'Haji Ismail', owner_contact_number: '012-4567890', owner_id_number: '620315025011', farmers_count: 2, livestock_count: 7, updated_at: null },
  { farm_id: 3, farm_name: 'Ladang Maju', address: 'Alor Setar', owner_name: 'Lim Wei Jie', owner_contact_number: '016-2233445', owner_id_number: '880104025337', farmers_count: 1, livestock_count: 3, updated_at: null },
]
const page = (data) => ({ data, total: data.length, current_page: 1, last_page: 1 })

function mockApi({ me = ADMIN } = {}) {
  api.get.mockImplementation((url) => {
    if (url === '/api/me') return Promise.resolve({ data: { user: me } })
    if (url === '/api/admin/users') return Promise.resolve({ data: page(USERS) })
    if (url === '/api/admin/farms') return Promise.resolve({ data: page(FARMS) })
    if (url.startsWith('/api/admin/users/')) {
      const u = USERS.find((x) => `/api/admin/users/${x.user_id}` === url)
      return Promise.resolve({ data: { user: { ...u, farm: null } } })
    }
    if (url.startsWith('/api/admin/farms/')) {
      return Promise.resolve({ data: { farm: { ...FARMS[0], created_at: '2026-10-01T02:00:00Z', created_by_name: 'Nur Aisyah', updated_by: null, updated_by_name: null, farmers: [{ user_id: 2, full_name: 'Ahmad Farhan' }] } } })
    }
    return Promise.reject({ response: { status: 404, data: { message: 'Not found' } } })
  })
}

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider><App /></AuthProvider>
    </MemoryRouter>,
  )
}

beforeEach(() => { vi.clearAllMocks() })

describe('User & Account Management page', () => {
  it('shows ID, name, email, role, farm and status for every user', async () => {
    mockApi()
    renderAt('/admin/users')

    const table = await screen.findByRole('table')
    expect(await within(table).findByText('Ahmad Farhan')).toBeInTheDocument()
    for (const header of ['ID', 'Name', 'Email', 'Role', 'Farm', 'Status']) {
      expect(within(table).getByRole('columnheader', { name: header })).toBeInTheDocument()
    }
    expect(within(table).getByText('Ladang Berkat')).toBeInTheDocument()
    expect(within(table).getByText('Not assigned')).toBeInTheDocument()        // nurul has no farm yet
    expect(within(table).getByText('Inactive')).toBeInTheDocument()            // razak
  })

  it('offers actions for farmers only, never for administrator rows', async () => {
    mockApi()
    renderAt('/admin/users')
    await screen.findByText('Ahmad Farhan')

    expect(screen.getByRole('button', { name: 'Edit Ahmad Farhan' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Edit Nur Aisyah' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Activate Razak Ismail' })).toBeInTheDocument()   // inactive -> activate
  })

  it('sends the search text to the server after the user stops typing', async () => {
    mockApi()
    renderAt('/admin/users')
    await screen.findByText('Ahmad Farhan')

    await userEvent.setup().type(screen.getByRole('searchbox', { name: 'Search users' }), 'nurul')

    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/admin/users', { params: expect.objectContaining({ search: 'nurul' }) }))
  })

  it('filters farmers who are waiting for a farm', async () => {
    mockApi()
    renderAt('/admin/users')
    await screen.findByText('Ahmad Farhan')

    await userEvent.setup().selectOptions(screen.getByLabelText('Filter by farm'), 'none')

    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/admin/users', { params: expect.objectContaining({ farm: 'none' }) }))
  })

  it('asks for confirmation before deactivating, and only then calls the server', async () => {
    mockApi()
    api.post.mockResolvedValue({ data: { user: {} } })
    renderAt('/admin/users')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Deactivate Ahmad Farhan' }))
    const dialog = await screen.findByRole('dialog', { name: 'Deactivate account?' })
    expect(dialog).toHaveTextContent('Ahmad Farhan will no longer be able to sign in')
    expect(api.post).not.toHaveBeenCalled()

    await user.click(within(dialog).getByRole('button', { name: 'Yes, deactivate' }))

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/admin/users/2/deactivate'))
    expect(await screen.findByRole('status')).toHaveTextContent('Ahmad Farhan has been deactivated.')
  })

  it('does nothing when the admin cancels the confirmation', async () => {
    mockApi()
    renderAt('/admin/users')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Deactivate Ahmad Farhan' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('activates an inactive account straight away', async () => {
    mockApi()
    api.post.mockResolvedValue({ data: { user: {} } })
    renderAt('/admin/users')

    await userEvent.setup().click(await screen.findByRole('button', { name: 'Activate Razak Ismail' }))

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/admin/users/7/activate'))
  })
})

describe('creating a farmer account', () => {
  async function openForm(user) {
    await user.click(await screen.findByRole('button', { name: '+ New user' }))
    return screen.findByRole('dialog', { name: 'New farmer account' })
  }
  async function fillUser(user, dialog) {
    await user.type(within(dialog).getByLabelText('Full name'), 'Siti Aminah')
    await user.type(within(dialog).getByLabelText('Email'), 'siti@x.test')
    await user.type(within(dialog).getByLabelText('Username'), 'sitiaminah')
    await user.type(within(dialog).getByLabelText('Password'), 'Abcdef12')
    await user.type(within(dialog).getByLabelText('Confirm password'), 'Abcdef12')
  }

  it('creates the user together with a new farm (all five farm details)', async () => {
    mockApi()
    api.post.mockResolvedValue({ data: { user: {} } })
    renderAt('/admin/users')
    const user = userEvent.setup()
    const dialog = await openForm(user)

    await fillUser(user, dialog)
    await user.type(within(dialog).getByLabelText('Farm name'), 'Ladang Aminah')
    await user.type(within(dialog).getByLabelText('Farm address'), 'Kodiang, Kedah')
    await user.type(within(dialog).getByLabelText('Owner name'), 'Aminah Binti Ali')
    await user.type(within(dialog).getByLabelText('Owner contact number'), '012-3456789')
    await user.type(within(dialog).getByLabelText(/Owner ID number/), '700101-02-1234')
    await user.click(within(dialog).getByRole('button', { name: 'Create account' }))

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/admin/users', {
      full_name: 'Siti Aminah', email: 'siti@x.test', username: 'sitiaminah',
      password: 'Abcdef12', password_confirmation: 'Abcdef12',
      farm: { farm_name: 'Ladang Aminah', address: 'Kodiang, Kedah', owner_name: 'Aminah Binti Ali', owner_contact_number: '012-3456789', owner_id_number: '700101-02-1234' },
    }))
    expect(await screen.findByRole('status')).toHaveTextContent('Account created.')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('can attach the new user to an existing farm instead', async () => {
    mockApi()
    api.post.mockResolvedValue({ data: { user: {} } })
    renderAt('/admin/users')
    const user = userEvent.setup()
    const dialog = await openForm(user)

    await fillUser(user, dialog)
    await user.click(within(dialog).getByLabelText('Use an existing farm'))
    await user.selectOptions(await within(dialog).findByLabelText('Farm'), '3')
    await user.click(within(dialog).getByRole('button', { name: 'Create account' }))

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/admin/users', expect.objectContaining({ farm_id: 3 })))
    expect(api.post.mock.calls[0][1]).not.toHaveProperty('farm')
  })

  it('shows the server error next to the right farm field', async () => {
    mockApi()
    api.post.mockRejectedValue({ response: { status: 422, data: { message: 'x', errors: { 'farm.owner_contact_number': ['Enter a valid phone number.'] } } } })
    renderAt('/admin/users')
    const user = userEvent.setup()
    const dialog = await openForm(user)

    await fillUser(user, dialog)
    await user.click(within(dialog).getByRole('button', { name: 'Create account' }))

    expect(await within(dialog).findByText('Enter a valid phone number.')).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()   // stays open so nothing typed is lost
  })

  it('does not call the server when the passwords differ', async () => {
    mockApi()
    renderAt('/admin/users')
    const user = userEvent.setup()
    const dialog = await openForm(user)

    await user.type(within(dialog).getByLabelText('Password'), 'Abcdef12')
    await user.type(within(dialog).getByLabelText('Confirm password'), 'Different1')
    await user.click(within(dialog).getByRole('button', { name: 'Create account' }))

    expect(await within(dialog).findByText('The passwords do not match.')).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('closes with Escape', async () => {
    mockApi()
    renderAt('/admin/users')
    const user = userEvent.setup()
    await openForm(user)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('editing a farmer account', () => {
  it('assigns a farm to a farmer who was waiting for one', async () => {
    mockApi()
    api.patch.mockResolvedValue({ data: { user: {} } })
    renderAt('/admin/users')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Edit Nurul Huda' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit farmer account' })
    await waitFor(() => expect(within(dialog).getByLabelText('Full name')).toHaveValue('Nurul Huda'))
    await user.selectOptions(await within(dialog).findByLabelText('Farm'), '1')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/api/admin/users/6', { full_name: 'Nurul Huda', email: 'n@x.test', username: 'nurul', farm_id: 1 }))
  })

  it('sends a new password only when "Set a new password" is ticked', async () => {
    mockApi()
    api.patch.mockResolvedValue({ data: { user: {} } })
    renderAt('/admin/users')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Edit Ahmad Farhan' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit farmer account' })
    await waitFor(() => expect(within(dialog).getByLabelText('Full name')).toHaveValue('Ahmad Farhan'))
    expect(within(dialog).queryByLabelText('New password')).not.toBeInTheDocument()

    await user.click(within(dialog).getByLabelText('Set a new password'))
    await user.type(within(dialog).getByLabelText('New password'), 'Newpass12')
    await user.type(within(dialog).getByLabelText('Confirm password'), 'Newpass12')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/api/admin/users/2', expect.objectContaining({ password: 'Newpass12', password_confirmation: 'Newpass12' })))
  })
})

describe('Farm Management page', () => {
  it('lists farms with the owner ID number hidden except its last 4 characters', async () => {
    mockApi()
    renderAt('/admin/farms')

    const table = await screen.findByRole('table')
    expect(await within(table).findByText('Ladang Berkat')).toBeInTheDocument()
    expect(within(table).getByText('ID ********5011')).toBeInTheDocument()
    expect(within(table).queryByText(/620315025011/)).not.toBeInTheDocument()
  })

  it('edits a farm and shows who recorded it', async () => {
    mockApi()
    api.patch.mockResolvedValue({ data: { farm: {} } })
    renderAt('/admin/farms')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Edit Ladang Berkat' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit farm details' })
    await waitFor(() => expect(within(dialog).getByLabelText('Farm name')).toHaveValue('Ladang Berkat'))
    expect(dialog).toHaveTextContent('by Nur Aisyah')
    expect(dialog).toHaveTextContent('Not edited since it was recorded')

    const address = within(dialog).getByLabelText('Farm address')
    await user.clear(address)
    await user.type(address, 'Lot 9, Jitra')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/api/admin/farms/1', expect.objectContaining({ address: 'Lot 9, Jitra', farm_name: 'Ladang Berkat' })))
  })

  it('shows the admin menu items to admins and sends farmers away from these pages', async () => {
    mockApi({ me: FARMER })
    renderAt('/admin/farms')
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Farm Management' })).not.toBeInTheDocument()
    // and the farm list was never even requested
    expect(api.get).not.toHaveBeenCalledWith('/api/admin/farms', expect.anything())
  })
})
