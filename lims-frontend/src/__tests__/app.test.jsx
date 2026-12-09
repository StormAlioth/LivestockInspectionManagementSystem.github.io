import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { AuthProvider } from '../auth/AuthContext'
import api from '../api/client'

// Replace the real network layer with a fake backend; keep the real error-formatting helper.
vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() }, getCsrfCookie: vi.fn().mockResolvedValue({}) }
})

const FARMER = { user_id: 2, full_name: 'Ahmad Farhan', username: 'ahmad', email: 'a@x.test', role: 'FARMER', farm_id: 1, awaiting_farm: false }
const NEW_FARMER = { ...FARMER, user_id: 6, full_name: 'Nurul Huda', username: 'nurul', farm_id: null, awaiting_farm: true }
const ADMIN = { user_id: 1, full_name: 'Nur Aisyah', username: 'admin', email: 'admin@x.test', role: 'ADMIN', farm_id: null, awaiting_farm: false }

const unauthorized = () => Promise.reject({ response: { status: 401, data: { message: 'Unauthenticated.' } } })
const EMPTY_PAGE = { data: [], total: 0, current_page: 1, last_page: 1 }
const loggedInAs = (user) => api.get.mockImplementation((url) =>
  Promise.resolve({ data: url === '/api/me' ? { user } : EMPTY_PAGE }))
const notLoggedIn = () => api.get.mockImplementation(unauthorized)

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider><App /></AuthProvider>
    </MemoryRouter>,
  )
}

beforeEach(() => { vi.clearAllMocks() })

describe('route protection', () => {
  it('sends a visitor who is not logged in to the login page', async () => {
    notLoggedIn()
    renderAt('/')
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
  })

  it('keeps a logged-in user off the login page', async () => {
    loggedInAs(FARMER)
    renderAt('/login')
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
  })

  it('shows "User Management" to admins only', async () => {
    loggedInAs(FARMER)
    const farmerView = renderAt('/')
    await screen.findByRole('heading', { name: 'Dashboard' })
    expect(screen.queryByRole('link', { name: 'User Management' })).not.toBeInTheDocument()
    farmerView.unmount()

    loggedInAs(ADMIN)
    renderAt('/')
    expect(await screen.findByRole('link', { name: 'User Management' })).toBeInTheDocument()
  })

  it('redirects a farmer who types the admin URL back to the dashboard', async () => {
    loggedInAs(FARMER)
    renderAt('/admin/users')
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /User & Account Management/ })).not.toBeInTheDocument()
  })

  it('lets an admin open the admin page', async () => {
    loggedInAs(ADMIN)
    renderAt('/admin/users')
    expect(await screen.findByRole('heading', { name: /User & Account Management/ })).toBeInTheDocument()
  })

  it('tells a farmer without a farm that an admin must assign one', async () => {
    loggedInAs(NEW_FARMER)
    renderAt('/')
    expect(await screen.findByText(/has not assigned a farm to you yet/)).toBeInTheDocument()
  })
})

describe('login form', () => {
  it('logs in and shows the dashboard', async () => {
    notLoggedIn()
    api.post.mockResolvedValue({ data: { user: FARMER } })
    renderAt('/login')
    const user = userEvent.setup()

    await user.type(await screen.findByLabelText('Email or Username'), 'ahmad')
    await user.type(screen.getByLabelText('Password'), 'Test@1234')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
    expect(api.post).toHaveBeenCalledWith('/api/login', { login: 'ahmad', password: 'Test@1234' })
  })

  it('shows the server message when the password is wrong', async () => {
    notLoggedIn()
    api.post.mockRejectedValue({ response: { status: 422, data: { message: 'x', errors: { login: ['Incorrect email/username or password.'] } } } })
    renderAt('/login')
    const user = userEvent.setup()

    await user.type(await screen.findByLabelText('Email or Username'), 'ahmad')
    await user.type(screen.getByLabelText('Password'), 'nope')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email/username or password.')
  })

  it('shows the deactivated-account message', async () => {
    notLoggedIn()
    api.post.mockRejectedValue({ response: { status: 403, data: { message: 'This account has been deactivated. Please contact the administrator.' } } })
    renderAt('/login')
    const user = userEvent.setup()

    await user.type(await screen.findByLabelText('Email or Username'), 'razak')
    await user.type(screen.getByLabelText('Password'), 'Test@1234')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('deactivated')
  })

  it('shows a friendly message when the backend is down', async () => {
    notLoggedIn()
    api.post.mockRejectedValue({ message: 'Network Error' })   // no .response = server unreachable
    renderAt('/login')
    const user = userEvent.setup()

    await user.type(await screen.findByLabelText('Email or Username'), 'ahmad')
    await user.type(screen.getByLabelText('Password'), 'x')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server')
  })

  it('keeps the button disabled until both fields are filled', async () => {
    notLoggedIn()
    renderAt('/login')
    const button = await screen.findByRole('button', { name: 'Sign in' })
    expect(button).toBeDisabled()
    await userEvent.setup().type(screen.getByLabelText('Email or Username'), 'ahmad')
    expect(button).toBeDisabled()
  })
})

describe('register form', () => {
  async function fill(user, { confirm = 'Abcdef12' } = {}) {
    await user.type(await screen.findByLabelText('Full Name'), 'Test Person')
    await user.type(screen.getByLabelText('Email'), 't@x.test')
    await user.type(screen.getByLabelText('Username'), 'tester')
    await user.type(screen.getByLabelText('Password'), 'Abcdef12')
    await user.type(screen.getByLabelText('Confirm Password'), confirm)
  }

  it('rejects mismatched passwords without calling the server', async () => {
    notLoggedIn()
    renderAt('/register')
    const user = userEvent.setup()
    await fill(user, { confirm: 'Different1' })
    await user.click(screen.getByRole('button', { name: 'Sign up' }))

    expect(await screen.findByText('The passwords do not match.')).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('shows per-field errors from the server', async () => {
    notLoggedIn()
    api.post.mockRejectedValue({ response: { status: 422, data: { message: 'x', errors: { username: ['The username has already been taken.'] } } } })
    renderAt('/register')
    const user = userEvent.setup()
    await fill(user)
    await user.click(screen.getByRole('button', { name: 'Sign up' }))

    expect(await screen.findByText('The username has already been taken.')).toBeInTheDocument()
  })

  it('goes to the login page with a success notice after signing up', async () => {
    notLoggedIn()
    api.post.mockResolvedValue({ data: { message: 'ok' } })
    renderAt('/register')
    const user = userEvent.setup()
    await fill(user)
    await user.click(screen.getByRole('button', { name: 'Sign up' }))

    await waitFor(() => expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument())
    expect(screen.getByRole('status')).toHaveTextContent('Account created')
  })
})

describe('logout', () => {
  it('signs out and returns to the login page', async () => {
    loggedInAs(FARMER)
    api.post.mockResolvedValue({ data: { message: 'Logged out.' } })
    renderAt('/')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Logout' }))

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
    expect(api.post).toHaveBeenCalledWith('/api/logout')
  })
})
