import { NavLink, Outlet } from 'react-router-dom'

// LIMS_03_01_01: Health Management has three sub-pages.
const TABS = [
  { to: 'inspections', label: 'Inspection Records' },
  { to: 'vaccinations', label: 'Vaccination Records' },
  { to: 'diseases', label: 'Disease Records' },
]

export default function HealthLayout() {
  return (
    <>
      <h1>Health Management</h1>
      <nav className="tabs" aria-label="Health Management sections">
        {TABS.map((t) => <NavLink key={t.to} to={t.to}>{t.label}</NavLink>)}
      </nav>
      <Outlet />
    </>
  )
}
