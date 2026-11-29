import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { CustomerForm } from '../components/CustomerForm'
import { Modal, ModalHeader } from '../components/Modal'
import {
  displayStaffName,
  getConversationByCustomer,
  getCustomer,
  getCustomerAppointments,
  getCustomerLastVisitDate,
  getService,
} from '../data/selectors'
import { formatCurrencyDkk, formatShortDateDa } from '../lib/dates'
import { findPossibleDuplicates } from '../lib/names'
import { formatAppointmentStatus } from '../lib/status'
import { useWorkspace } from '../store/WorkspaceProvider'

export function CustomerProfilePage() {
  const { customerId } = useParams()
  const { data, updateCustomer, deleteCustomer, mergeCustomers } = useWorkspace()
  const navigate = useNavigate()
  const [editing, setEditing] = useState(false)
  const customer = customerId ? getCustomer(data, customerId) : undefined

  if (!customer) {
    return <Navigate to="/kunder" replace />
  }

  const history = getCustomerAppointments(data, customer.id)
  const duplicates = findPossibleDuplicates(customer, data.customers)
  const conversation = getConversationByCustomer(data, customer.id)

  return (
    <div className="stack">
      <header className="page-header">
        <p className="eyebrow">
          <Link to="/kunder" className="text-link">
            Kunder
          </Link>
        </p>
        <h1>{customer.name}</h1>
      </header>

      <section className="panel">
        <div className="panel__header">
          <h2>Profil</h2>
          <div className="row-actions">
          <button type="button" className="text-link text-button" onClick={() => setEditing(true)}>
            Rediger
          </button>
          {conversation ? (
            <Link to={`/beskeder/${conversation.id}`} className="text-link">
              Se samtale
            </Link>
          ) : null}
          </div>
        </div>
        {editing ? (
          <Modal label="Rediger kunde" onClose={() => setEditing(false)}>
            <ModalHeader title="Rediger kunde" onClose={() => setEditing(false)} />
            <CustomerForm
              initial={{
                name: customer.name,
                phone: customer.phone,
                email: customer.email,
                notes: customer.notes,
              }}
              submitLabel="Gem"
              onCancel={() => setEditing(false)}
              onSubmit={(value) => {
                updateCustomer(customer.id, value)
                setEditing(false)
              }}
            />
            <div className="danger-zone">
              <button
                type="button"
                className="ghost-button ghost-button--danger"
                onClick={() => {
                  const count = history.length
                  const warning =
                    count > 0
                      ? `Slet ${customer.name}? Kundens ${count} ${count === 1 ? 'aftale' : 'aftaler'} slettes også. Det kan ikke fortrydes.`
                      : `Slet ${customer.name}? Det kan ikke fortrydes.`
                  if (window.confirm(warning)) {
                    deleteCustomer(customer.id)
                    navigate('/kunder', { replace: true })
                  }
                }}
              >
                Slet kunde
              </button>
            </div>
          </Modal>
        ) : null}
        <dl className="details">
          <div>
            <dt>Telefon</dt>
            <dd>{customer.phone || '—'}</dd>
          </div>
          <div>
            <dt>E-mail</dt>
            <dd>{customer.email || '—'}</dd>
          </div>
          <div>
            <dt>Kunde siden</dt>
            <dd>{customer.customerSince || '—'}</dd>
          </div>
          <div>
            <dt>Foretrukken medarbejder</dt>
            <dd>{customer.preferredStaff ? displayStaffName(data, customer.preferredStaff) : '—'}</dd>
          </div>
          <div>
            <dt>Sidste besøg</dt>
            <dd>{formatShortDateDa(getCustomerLastVisitDate(data, customer))}</dd>
          </div>
          {customer.notes ? (
            <div>
              <dt>Note</dt>
              <dd>{customer.notes}</dd>
            </div>
          ) : null}
        </dl>
      </section>

      {duplicates.length > 0 ? (
        <section className="panel">
          <div className="panel__header">
            <h2>Mulige dubletter</h2>
            <span className="text-link">Er det den samme person?</span>
          </div>
          <ul className="list">
            {duplicates.map((other) => {
              const count = getCustomerAppointments(data, other.id).length
              return (
                <li key={other.id} className="list-row">
                  <Link to={`/kunder/${other.id}`} className="list-row__body pending-link">
                    <p className="list-row__title">{other.name}</p>
                    <p className="list-row__meta">
                      {[other.phone, other.email, `${count} ${count === 1 ? 'aftale' : 'aftaler'}`]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </Link>
                  <button
                    type="button"
                    className="ghost-button"
                    onClick={() => {
                      if (
                        window.confirm(
                          `Læg de to kunder sammen til én? Alle aftaler og oplysninger fra “${other.name}”${other.phone || other.email ? ` (${other.phone || other.email})` : ''} flyttes over på denne kunde.`,
                        )
                      ) {
                        mergeCustomers(customer.id, other.id)
                      }
                    }}
                  >
                    Læg sammen
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ) : null}

      <section className="panel">
        <div className="panel__header">
          <h2>Aftalehistorik</h2>
        </div>
        {history.length === 0 ? (
          <p className="empty-panel">Ingen aftaler endnu.</p>
        ) : (
          <ul className="list">
            {history.map((appointment) => {
              const service = getService(data, appointment.serviceId)

              return (
                <li key={appointment.id}>
                  <Link to={`/kalender/${appointment.id}`} className="list-row">
                    <span className="list-row__time">{formatShortDateDa(appointment.date)}</span>
                    <div className="list-row__body">
                      <p className="list-row__title">
                        {appointment.time} · {service?.name ?? 'Ydelse'}
                      </p>
                      <p className="list-row__meta">
                        {displayStaffName(data, appointment.staffName)} ·{' '}
                        {formatAppointmentStatus(appointment.status)}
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
    </div>
  )
}
