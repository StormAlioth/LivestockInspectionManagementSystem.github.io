import axios from 'axios'

// Always use "localhost" (not 127.0.0.1) for both the frontend and this URL,
// otherwise the browser will not send the login cookie.
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? 'http://localhost:8000',
  withCredentials: true,   // send and receive the login cookie
  withXSRFToken: true,     // copy the XSRF-TOKEN cookie into the X-XSRF-TOKEN header (needed across ports)
  headers: { Accept: 'application/json' },
})

// Laravel requires this call once before the first POST so the browser holds a CSRF token.
export const getCsrfCookie = () => api.get('/sanctum/csrf-cookie')

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const { response, config } = error

    // 419 = the CSRF token expired. Fetch a fresh one and repeat the request once.
    if (response?.status === 419 && config && !config._csrfRetried) {
      config._csrfRetried = true
      await getCsrfCookie()
      return api(config)
    }

    // 401 = the session ended (timeout, logged out elsewhere, account deactivated).
    if (response?.status === 401) {
      window.dispatchEvent(new Event('auth:expired'))
    }

    return Promise.reject(error)
  },
)

/** Turns any axios error into { status, message, fields } that forms can show. */
export function describeError(error) {
  const res = error?.response
  if (!res) {
    return { status: 0, message: 'Cannot reach the server. Check that the backend is running.', fields: {} }
  }

  const fields = {}
  for (const [name, messages] of Object.entries(res.data?.errors ?? {})) {
    fields[name] = Array.isArray(messages) ? messages[0] : String(messages)
  }

  let message = res.data?.message ?? 'Something went wrong. Please try again.'
  if (res.status === 429) message = 'Too many attempts. Please wait a minute and try again.'

  return { status: res.status, message, fields }
}

export default api
