import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from './components/layout/AppLayout'
import { CalendarPage } from './pages/Calendar'
import { CustomerProfilePage } from './pages/CustomerProfile'
import { CustomersPage } from './pages/Customers'
import { DashboardPage } from './pages/Dashboard'
import { MessagesPage } from './pages/Messages'
import { LoginPage, StatusScreen } from './pages/Login'
import { SettingsPage } from './pages/Settings'
import { useSession } from './store/WorkspaceProvider'

export default function App() {
  const { state, reload } = useSession()

  if (state.status === 'loading') {
    return <StatusScreen message="Indlæser…" />
  }

  if (state.status === 'signed-out') {
    return <LoginPage />
  }

  if (state.status === 'error') {
    return <StatusScreen message={state.message} onRetry={() => void reload()} />
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="kalender" element={<CalendarPage />} />
          <Route path="kalender/:appointmentId" element={<CalendarPage />} />
          <Route path="kunder" element={<CustomersPage />} />
          <Route path="kunder/:customerId" element={<CustomerProfilePage />} />
          <Route path="beskeder" element={<MessagesPage />} />
          <Route path="beskeder/:conversationId" element={<MessagesPage />} />
          <Route path="indstillinger" element={<SettingsPage />} />
          <Route path="calendar" element={<Navigate to="/kalender" replace />} />
          <Route path="customers" element={<Navigate to="/kunder" replace />} />
          <Route path="messages" element={<Navigate to="/beskeder" replace />} />
          <Route path="settings" element={<Navigate to="/indstillinger" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
