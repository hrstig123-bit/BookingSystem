import { Link, useOutletContext } from 'react-router-dom'
import { BookingLinkPanel } from '../components/BookingLink'
import { InstallCard } from '../components/InstallGuide'
import type { LayoutContext } from '../components/layout/AppLayout'
import {
  displayStaffName,
  getCustomer,
  getService,
  getTodaysAppointments,
  getTodaysRevenue,
  getUnreadMessageCount,
  getUpcomingAppointments,
} from '../data/selectors'
import { formatCurrencyDkk, formatLongDateDa, formatShortDateDa } from '../lib/dates'
import { useWorkspace } from '../store/WorkspaceProvider'

export function DashboardPage() {
  const { data } = useWorkspace()
  const today = new Date()
  const todaysAppointments = getTodaysAppointments(data)
  const upcomingAppointments = getUpcomingAppointments(data)
  const unreadMessages = getUnreadMessageCount(data)
  const revenue = getTodaysRevenue(data)
  const { openInstallGuide } = useOutletContext<LayoutContext>()

  return (
    <div className="stack">
      <header className="page-header">
        <p className="eyebrow">{formatLongDateDa(today)}</p>
        <h1>{data.business.name}</h1>
      </header>

      <GettingStarted />

      <section className="metrics" aria-label="Dagens overblik">
        <Link to="/kalender" className="metric">
          <p className="metric__label">Dagens aftaler</p>
          <p className="metric__value">{todaysAppointments.length}</p>
        </Link>
        <Link to="/kunder" className="metric">
          <p className="metric__label">Kunder</p>
          <p className="metric__value">{data.customers.length}</p>
        </Link>
        <Link to="/beskeder" className="metric">
          <p className="metric__label">Ulæste beskeder</p>
          <p className="metric__value">{unreadMessages}</p>
        </Link>
        <Link to="/kalender" className="metric">
          <p className="metric__label">Estimeret omsætning i dag</p>
          <p className="metric__value">{formatCurrencyDkk(revenue)}</p>
        </Link>
      </section>

      <section className="panel">
        <div className="panel__header">
          <h2>Dagens aftaler</h2>
          <Link to="/kalender" className="text-link">
            Se kalender
          </Link>
        </div>
        {todaysAppointments.length === 0 ? (
          <p className="empty-panel">Ingen aftaler i dag.</p>
        ) : (
          <ul className="list">
            {todaysAppointments.map((appointment) => {
              const customer = getCustomer(data, appointment.customerId)
              const service = getService(data, appointment.serviceId)

              return (
                <li key={appointment.id}>
                  <Link to={`/kalender/${appointment.id}`} className="list-row">
                    <span className="list-row__time">{appointment.time}</span>
                    <div className="list-row__body">
                      <p className="list-row__title">{customer?.name}</p>
                      <p className="list-row__meta">
                        {service?.name} · {displayStaffName(data, appointment.staffName)}
                      </p>
                    </div>
                    <span className="list-row__value">
                      {service ? formatCurrencyDkk(service.priceDkk) : '—'}
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="panel">
        <div className="panel__header">
          <h2>Kommende aftaler</h2>
          <Link to="/kalender" className="text-link">
            Se kalender
          </Link>
        </div>
        {upcomingAppointments.length === 0 ? (
          <p className="empty-panel">Ingen kommende aftaler.</p>
        ) : (
          <ul className="list">
            {upcomingAppointments.map((appointment) => {
              const customer = getCustomer(data, appointment.customerId)
              const service = getService(data, appointment.serviceId)

              return (
                <li key={appointment.id}>
                  <Link to={`/kalender/${appointment.id}`} className="list-row">
                    <span className="list-row__time">{formatShortDateDa(appointment.date)}</span>
                    <div className="list-row__body">
                      <p className="list-row__title">{customer?.name}</p>
                      <p className="list-row__meta">
                        {appointment.time} · {service?.name} ·{' '}
                        {displayStaffName(data, appointment.staffName)}
                      </p>
                    </div>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <BookingLinkPanel />
      <InstallCard onOpen={openInstallGuide} />
    </div>
  )
}

function GettingStarted() {
  const { data } = useWorkspace()
  const steps = [
    { done: data.services.length > 0, label: 'Tilføj dine ydelser og priser', to: '/indstillinger', action: 'Indstillinger' },
    { done: data.customers.length > 0, label: 'Tilføj dine kunder', to: '/kunder', action: 'Kunder' },
    { done: data.appointments.length > 0, label: 'Book din første aftale', to: '/kalender', action: 'Kalender' },
  ]

  if (steps.every((step) => step.done)) {
    return null
  }

  return (
    <section className="panel">
      <div className="panel__header">
        <h2>Kom i gang</h2>
        <span className="text-link">Tjek også åbningstider under Indstillinger</span>
      </div>
      <ol className="getting-started">
        {steps.map((step) => (
          <li key={step.label}>
            <span className={`getting-started__check${step.done ? ' getting-started__check--done' : ''}`}>
              {step.done ? '✓' : ''}
            </span>
            <span className={step.done ? 'muted' : undefined}>{step.label}</span>
            {step.done ? null : (
              <Link to={step.to} className="ghost-button button-link">
                {step.action}
              </Link>
            )}
          </li>
        ))}
      </ol>
    </section>
  )
}
