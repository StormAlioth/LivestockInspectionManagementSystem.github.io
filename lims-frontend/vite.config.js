import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Where Laravel runs on THIS computer (php artisan serve).
const LARAVEL = 'http://127.0.0.1:8000'

/**
 * Forward /api and /sanctum to Laravel, so the browser only ever talks to this one address.
 *
 * Laravel's cookie login ("Sanctum") only starts a session for requests whose Origin/Referer is on its
 * allowed list (SANCTUM_STATEFUL_DOMAINS, which holds localhost:5173). A phone opens this site via the
 * laptop's network address instead, so the headers are rewritten to the allowed one on their way to Laravel.
 */
const laravelProxy = {
  '/api':     { target: LARAVEL, changeOrigin: true, configure: pretendToBeLocalhost },
  '/sanctum': { target: LARAVEL, changeOrigin: true, configure: pretendToBeLocalhost },
}

function pretendToBeLocalhost(proxy) {
  proxy.on('proxyReq', (proxyReq) => {
    proxyReq.setHeader('Origin', 'http://localhost:5173')
    proxyReq.setHeader('Referer', 'http://localhost:5173/')
  })
}

/** Self-signed HTTPS, needed only for phone testing. Loaded on demand so a missing package cannot break normal development. */
async function loadHttpsPlugin() {
  try {
    return (await import('@vitejs/plugin-basic-ssl')).default()
  } catch {
    throw new Error('Phone testing needs one more package. Run "npm install" in this folder, then try "npm run dev:lan" again.')
  }
}

export default defineConfig(async ({ mode }) => {
  const lan = mode === 'lan'     // npm run dev:lan  =  test from a phone or another computer

  return {
    // HTTPS only in lan mode: phone browsers refuse the camera on plain http:// addresses.
    plugins: [react(), ...(lan ? [await loadHttpsPlugin()] : [])],
    server: {
      // Normal mode: this computer only. Lan mode: reachable from other devices on the same network.
      host: lan ? '0.0.0.0' : 'localhost',
      port: 5173,
      strictPort: true,      // stop with an error instead of silently moving to another port
      proxy: laravelProxy,
    },
    preview: { proxy: laravelProxy },
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: './src/setupTests.js',
    },
  }
})
