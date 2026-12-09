import { Navigate, Route, Routes } from 'react-router-dom'
import AppShell from './components/AppShell'
import { GuestOnly, RequireAuth } from './auth/guards'
import ComingSoonPage from './pages/ComingSoonPage'
import FarmsPage from './pages/admin/FarmsPage'
import UsersPage from './pages/admin/UsersPage'
import DashboardPage from './pages/DashboardPage'
import DiseaseRecordsPage from './pages/health/DiseaseRecordsPage'
import HealthLayout from './pages/health/HealthLayout'
import InspectionRecordsPage from './pages/health/InspectionRecordsPage'
import QrHealthCheckPage from './pages/health/QrHealthCheckPage'
import VaccinationRecordsPage from './pages/health/VaccinationRecordsPage'
import LivestockPage from './pages/livestock/LivestockPage'
import LivestockProfilePage from './pages/livestock/LivestockProfilePage'
import LoginPage from './pages/LoginPage'
import NotFoundPage from './pages/NotFoundPage'
import NotificationsPage from './pages/NotificationsPage'
import RegisterPage from './pages/RegisterPage'
import ReportsPage from './pages/ReportsPage'

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<GuestOnly><LoginPage /></GuestOnly>} />
      <Route path="/register" element={<GuestOnly><RegisterPage /></GuestOnly>} />

      {/* Everything inside needs a login and gets the side menu */}
      <Route element={<RequireAuth><AppShell /></RequireAuth>}>
        <Route index element={<DashboardPage />} />
        <Route path="livestock" element={<LivestockPage />} />
        <Route path="livestock/:id" element={<LivestockProfilePage />} />
        <Route path="health" element={<HealthLayout />}>
          <Route index element={<Navigate to="inspections" replace />} />
          <Route path="inspections" element={<InspectionRecordsPage />} />
          <Route path="inspections/scan" element={<QrHealthCheckPage />} />
          <Route path="vaccinations" element={<VaccinationRecordsPage />} />
          <Route path="diseases" element={<DiseaseRecordsPage />} />
        </Route>
        <Route path="reports" element={<ReportsPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="admin/users" element={<RequireAuth role="ADMIN"><UsersPage /></RequireAuth>} />
        <Route path="admin/farms" element={<RequireAuth role="ADMIN"><FarmsPage /></RequireAuth>} />
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
