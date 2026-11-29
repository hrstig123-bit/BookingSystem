import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { BookingPage } from './booking/BookingPage'
import { AdminPage } from './pages/Admin'
import { AppLayout } from './components/layout/AppLayout'
import { CalendarPage } from './pages/Calendar'
import { CustomerProfilePage } from './pages/CustomerProfile'
import { CustomersPage } from './pages/Customers'
import { DashboardPage } from './pages/Dashboard'
import { MessagesPage } from './pages/Messages'
import { LoginPage, StatusScreen } from './pages/Login'
import { OnboardingPage } from './pages/Onboarding'
import { SettingsPage } from './pages/Settings'
import { WorkspaceProvider, useSession } from './store/WorkspaceProvider'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Offentlig booking-side for kunder – uden login og uden ejer-menuen */}
        <Route path="book/:slug" element={<BookingPage />} />
        {/* Intern side til at lave kundenøgler – beskyttet af ADMIN_PASSWORD */}
        <Route path="admin" element={<AdminPage />} />
        <Route
          path="*"
          element={
            <WorkspaceProvider>
              <OwnerApp />
            </WorkspaceProvider>
          }
        />
      </Routes>
    </BrowserRouter>
  )
}

/** Brugersiden for salonejeren. Kræver login. */
function OwnerApp() {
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

  if (!state.data.business.onboarded) {
    return <OnboardingPage />
  }

  return (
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
  )
}
