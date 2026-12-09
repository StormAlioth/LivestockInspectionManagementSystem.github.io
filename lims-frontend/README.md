# LIMS frontend (React + Vite, JavaScript)

Needs Node.js 22 and the Laravel backend running at http://localhost:8000.

    npm install
    npm run dev        # opens at http://localhost:5173  (use "localhost", not 127.0.0.1)
    npm test           # 15 automated tests (they use a fake backend)
    npm run build      # production build into dist/

If the backend is not at http://localhost:8000, copy `.env.example` to `.env` and change VITE_API_URL.

Sample logins (password Test@1234): admin, ahmad, hafiz, siti, weijie, nurul, razak (razak is deactivated).

## Structure
- src/api/client.js        axios client: cookies, CSRF handling, error formatting
- src/auth/AuthContext.jsx who is logged in; login / register / logout
- src/auth/guards.jsx      RequireAuth (optionally role="ADMIN") and GuestOnly
- src/components/          AuthLayout (login/register panels), AppShell (side menu), Field
- src/pages/               Login, Register, Dashboard, placeholders for later pages
- src/__tests__/           tests
