import { useId, useState, type FormEvent } from 'react'
import { formatCurrencyDkk, formatDuration } from '../lib/dates'
import { formatOpeningHours } from '../lib/hours'
import { useWorkspace } from '../store/WorkspaceProvider'
import { BookingLinkPanel } from '../components/BookingLink'
import { ApiError } from '../lib/api'
import { WokrTermsDocs } from '../legal/WokrTerms'
import { WOKR_OWNER } from '../legal/terms'
import type { OpeningHours, Service, StaffMember } from '../types'

export function SettingsPage() {
  return (
    <div className="stack">
      <header className="page-header">
        <p className="eyebrow">Indstillinger</p>
        <h1>Virksomhed</h1>
      </header>

      <BusinessSection />
      <ContactSection />
      <HoursSection />
      <ServicesSection />
      <StaffSection />
      <BookingLinkPanel />
      <PasswordSection />
      <CustomerKeySection />
      <GuideSection />
      <LegalSection />
    </div>
  )
}

function StaffSection() {
  const { data, addStaff, updateStaff, deleteStaff } = useWorkspace()
  const [adding, setAdding] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)

  return (
    <section className="panel">
      <div className="panel__header">
        <h2>Medarbejdere</h2>
        <button type="button" className="text-link text-link--button" onClick={() => setAdding(true)}>
          Tilføj medarbejder
        </button>
      </div>

      <ul className="list">
        {data.staff.map((member) => (
          <li key={member.id}>
            {editingId === member.id ? (
              <StaffEditor
                member={member}
                onCancel={() => setEditingId(null)}
                onSave={(next) => {
                  updateStaff(member.id, next)
                  setEditingId(null)
                }}
              />
            ) : (
              <div className="list-row">
                <div className="list-row__body">
                  <p className="list-row__title">{member.name}</p>
                  {member.role ? <p className="list-row__meta">{member.role}</p> : null}
                </div>
                <div className="row-actions">
                  <button
                    type="button"
                    className="text-link text-link--button"
                    onClick={() => setEditingId(member.id)}
                  >
                    Rediger
                  </button>
                  {data.staff.length > 1 ? (
                    <button
                      type="button"
                      className="text-link text-link--button"
                      onClick={() => {
                        if (window.confirm(`Fjern ${member.name}?`)) {
                          deleteStaff(member.id)
                        }
                      }}
                    >
                      Fjern
                    </button>
                  ) : null}
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>

      {adding ? (
        <StaffEditor
          onCancel={() => setAdding(false)}
          onSave={(next) => {
            addStaff(next)
            setAdding(false)
          }}
        />
      ) : null}
    </section>
  )
}

function StaffEditor({
  member,
  onSave,
  onCancel,
}: {
  member?: StaffMember
  onSave: (input: Omit<StaffMember, 'id'>) => void
  onCancel: () => void
}) {
  const [name, setName] = useState(member?.name ?? '')
  const [role, setRole] = useState(member?.role ?? '')

  function save(event: FormEvent) {
    event.preventDefault()
    if (!name.trim()) {
      return
    }
    onSave({ name: name.trim(), role: role.trim() })
  }

  return (
    <form className="edit-form edit-form--nested" onSubmit={save}>
      <div className="field-row">
        <Field label="Navn" value={name} onChange={setName} placeholder="Fx Sofie Hansen" />
        <Field label="Rolle (valgfri)" value={role} onChange={setRole} placeholder="Fx Medarbejder" />
      </div>
      <FormActions onCancel={onCancel} saveLabel={member ? 'Gem' : 'Tilføj'} />
    </form>
  )
}

function CustomerKeySection() {
  const { data } = useWorkspace()

  return (
    <section className="panel">
      <div className="panel__header">
        <h2>Din kundenøgle</h2>
      </div>
      <dl className="details">
        <div>
          <dt>Nøgle</dt>
          <dd>
            <code>{data.business.customerKey || '—'}</code>
          </dd>
        </div>
      </dl>
      <p className="edit-form muted">
        Brug nøglen, hvis du kontakter os på{' '}
        <a href={`mailto:${WOKR_OWNER.email}`}>{WOKR_OWNER.email}</a>, så vi ved, hvem du er.
      </p>
    </section>
  )
}

function GuideSection() {
  const { updateBusiness } = useWorkspace()

  return (
    <section className="panel">
      <div className="panel__header">
        <h2>Opsætningsguide</h2>
        <button
          type="button"
          className="text-link text-link--button"
          onClick={() => updateBusiness({ onboarded: false })}
        >
          Start guiden igen
        </button>
      </div>
    </section>
  )
}

function LegalSection() {
  return (
    <section className="panel">
      <div className="panel__header">
        <h2>Vilkår og privatliv</h2>
      </div>
      <div className="edit-form">
        <p className="muted legal-intro">
          Wokrs vilkår, vores privatlivspolitik for dig og databehandleraftalen for de oplysninger om
          dine kunder, som Wokr opbevarer for dig.
        </p>
        <WokrTermsDocs />
      </div>
    </section>
  )
}

function PasswordSection() {
  const { changePassword } = useWorkspace()
  const [open, setOpen] = useState(false)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function save(event: FormEvent) {
    event.preventDefault()
    if (next.length < 8) {
      setMessage('Den nye adgangskode skal være mindst 8 tegn.')
      return
    }

    setBusy(true)
    setMessage('')
    try {
      await changePassword(current, next)
      setOpen(false)
      setCurrent('')
      setNext('')
      setMessage('Adgangskoden er skiftet.')
    } catch (error) {
      setMessage(error instanceof ApiError && error.message ? error.message : 'Kunne ikke skifte adgangskoden.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="panel">
      <div className="panel__header">
        <h2>Adgangskode</h2>
        {!open ? (
          <button type="button" className="text-link text-link--button" onClick={() => setOpen(true)}>
            Skift adgangskode
          </button>
        ) : null}
      </div>
      {open ? (
        <form className="edit-form" onSubmit={save}>
          <div className="field-row">
            <label className="field">
              Nuværende adgangskode
              <input
                type="password"
                autoComplete="current-password"
                value={current}
                onChange={(event) => setCurrent(event.target.value)}
                required
              />
            </label>
            <label className="field">
              Ny adgangskode (mindst 8 tegn)
              <input
                type="password"
                autoComplete="new-password"
                value={next}
                onChange={(event) => setNext(event.target.value)}
                required
              />
            </label>
          </div>
          {message ? <p className="conflict-note">{message}</p> : null}
          <div className="form-actions">
            <button type="button" className="ghost-button" onClick={() => setOpen(false)}>
              Annuller
            </button>
            <button type="submit" className="primary-button" disabled={busy}>
              Gem
            </button>
          </div>
        </form>
      ) : message ? (
        <p className="edit-form muted">{message}</p>
      ) : null}
    </section>
  )
}

function BusinessSection() {
  const { data, updateBusiness } = useWorkspace()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(data.business)

  function startEdit() {
    setDraft(data.business)
    setEditing(true)
  }

  function save(event: FormEvent) {
    event.preventDefault()
    updateBusiness({
      name: draft.name,
      cvr: draft.cvr,
      website: draft.website,
    })
    setEditing(false)
  }

  return (
    <section className="panel">
      <div className="panel__header">
        <h2>Virksomhedsnavn</h2>
        {!editing ? (
          <button type="button" className="text-link text-link--button" onClick={startEdit}>
            Rediger
          </button>
        ) : null}
      </div>

      {editing ? (
        <form className="edit-form" onSubmit={save}>
          <Field
            label="Virksomhedsnavn"
            value={draft.name}
            onChange={(value) => setDraft((current) => ({ ...current, name: value }))}
          />
          <Field
            label="CVR"
            value={draft.cvr}
            onChange={(value) => setDraft((current) => ({ ...current, cvr: value }))}
          />
          <Field
            label="Hjemmeside"
            value={draft.website}
            onChange={(value) => setDraft((current) => ({ ...current, website: value }))}
          />
          <FormActions onCancel={() => setEditing(false)} />
        </form>
      ) : (
        <dl className="details">
          <div>
            <dt>Navn</dt>
            <dd>{data.business.name}</dd>
          </div>
          <div>
            <dt>CVR</dt>
            <dd>{data.business.cvr}</dd>
          </div>
          <div>
            <dt>Hjemmeside</dt>
            <dd>{data.business.website}</dd>
          </div>
        </dl>
      )}
    </section>
  )
}

function ContactSection() {
  const { data, updateBusiness } = useWorkspace()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(data.business)

  function startEdit() {
    setDraft(data.business)
    setEditing(true)
  }

  function save(event: FormEvent) {
    event.preventDefault()
    updateBusiness({
      address: draft.address,
      city: draft.city,
      phone: draft.phone,
      email: draft.email,
    })
    setEditing(false)
  }

  return (
    <section className="panel">
      <div className="panel__header">
        <h2>Kontaktoplysninger</h2>
        {!editing ? (
          <button type="button" className="text-link text-link--button" onClick={startEdit}>
            Rediger
          </button>
        ) : null}
      </div>

      {editing ? (
        <form className="edit-form" onSubmit={save}>
          <Field
            label="Adresse"
            value={draft.address}
            onChange={(value) => setDraft((current) => ({ ...current, address: value }))}
          />
          <Field
            label="By"
            value={draft.city}
            onChange={(value) => setDraft((current) => ({ ...current, city: value }))}
          />
          <Field
            label="Telefon"
            value={draft.phone}
            onChange={(value) => setDraft((current) => ({ ...current, phone: value }))}
          />
          <Field
            label="E-mail"
            value={draft.email}
            onChange={(value) => setDraft((current) => ({ ...current, email: value }))}
          />
          <FormActions onCancel={() => setEditing(false)} />
        </form>
      ) : (
        <dl className="details">
          <div>
            <dt>Adresse</dt>
            <dd>{data.business.address}</dd>
          </div>
          <div>
            <dt>By</dt>
            <dd>{data.business.city}</dd>
          </div>
          <div>
            <dt>Telefon</dt>
            <dd>{data.business.phone}</dd>
          </div>
          <div>
            <dt>E-mail</dt>
            <dd>{data.business.email}</dd>
          </div>
        </dl>
      )}
    </section>
  )
}

function HoursSection() {
  const { data, updateOpeningHours } = useWorkspace()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(data.openingHours)

  function startEdit() {
    setDraft(data.openingHours.map((item) => ({ ...item })))
    setEditing(true)
  }

  function save(event: FormEvent) {
    event.preventDefault()
    updateOpeningHours(draft)
    setEditing(false)
  }

  function updateDay(day: string, patch: Partial<OpeningHours>) {
    setDraft((current) => current.map((item) => (item.day === day ? { ...item, ...patch } : item)))
  }

  return (
    <section className="panel">
      <div className="panel__header">
        <h2>Åbningstider</h2>
        {!editing ? (
          <button type="button" className="text-link text-link--button" onClick={startEdit}>
            Rediger
          </button>
        ) : null}
      </div>

      {editing ? (
        <form className="edit-form" onSubmit={save}>
          {draft.map((item) => (
            <div key={item.day} className="hours-row">
              <p className="hours-row__day">{item.day}</p>
              <label className="hours-row__closed">
                <input
                  type="checkbox"
                  checked={item.closed}
                  onChange={(event) => updateDay(item.day, { closed: event.target.checked })}
                />
                Lukket
              </label>
              <input
                type="time"
                value={item.open}
                disabled={item.closed}
                onChange={(event) => updateDay(item.day, { open: event.target.value })}
              />
              <input
                type="time"
                value={item.close}
                disabled={item.closed}
                onChange={(event) => updateDay(item.day, { close: event.target.value })}
              />
            </div>
          ))}
          <FormActions onCancel={() => setEditing(false)} />
        </form>
      ) : (
        <dl className="details">
          {data.openingHours.map((item) => (
            <div key={item.day}>
              <dt>{item.day}</dt>
              <dd>{formatOpeningHours(item)}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  )
}

function ServicesSection() {
  const { data, addService, updateService, deleteService } = useWorkspace()
  const [adding, setAdding] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)

  return (
    <section className="panel">
      <div className="panel__header">
        <h2>Ydelser</h2>
        <button type="button" className="text-link text-link--button" onClick={() => setAdding(true)}>
          Tilføj ydelse
        </button>
      </div>

      {data.services.length === 0 && !adding ? (
        <p className="empty-panel">
          Du har ingen ydelser endnu. Tilføj det, kunderne kan booke, med pris og hvor lang tid det tager.
        </p>
      ) : null}

      <ul className="list">
        {data.services.map((service) => (
          <li key={service.id}>
            {editingId === service.id ? (
              <ServiceEditor
                service={service}
                onCancel={() => setEditingId(null)}
                onSave={(next) => {
                  updateService(service.id, next)
                  setEditingId(null)
                }}
              />
            ) : (
              <div className="list-row">
                <div className="list-row__body">
                  <p className="list-row__title">
                    {service.name} — {formatCurrencyDkk(service.priceDkk)} —{' '}
                    {formatDuration(service.durationMinutes)}
                  </p>
                </div>
                <div className="row-actions">
                  <button
                    type="button"
                    className="text-link text-link--button"
                    onClick={() => setEditingId(service.id)}
                  >
                    Rediger
                  </button>
                  <button
                    type="button"
                    className="text-link text-link--button"
                    onClick={() => {
                      if (window.confirm(`Slet ydelsen “${service.name}”?`)) {
                        deleteService(service.id)
                      }
                    }}
                  >
                    Slet
                  </button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>

      {adding ? (
        <ServiceEditor
          onCancel={() => setAdding(false)}
          onSave={(next) => {
            addService(next)
            setAdding(false)
          }}
        />
      ) : null}
    </section>
  )
}

function ServiceEditor({
  service,
  onSave,
  onCancel,
}: {
  service?: Service
  onSave: (input: Omit<Service, 'id'>) => void
  onCancel: () => void
}) {
  const [name, setName] = useState(service?.name ?? '')
  const [price, setPrice] = useState(String(service?.priceDkk ?? ''))
  const [duration, setDuration] = useState(String(service?.durationMinutes ?? ''))

  function save(event: FormEvent) {
    event.preventDefault()
    const priceDkk = Number(price)
    const durationMinutes = Number(duration)

    if (!name.trim() || Number.isNaN(priceDkk) || Number.isNaN(durationMinutes)) {
      return
    }

    onSave({
      name: name.trim(),
      priceDkk,
      durationMinutes,
    })
  }

  return (
    <form className="edit-form edit-form--nested" onSubmit={save}>
      <Field label="Navn" value={name} onChange={setName} placeholder="Fx Konsultation" />
      <div className="field-row">
        <Field label="Pris (kr.)" value={price} onChange={setPrice} inputMode="numeric" />
        <Field
          label="Varighed (min.)"
          value={duration}
          onChange={setDuration}
          inputMode="numeric"
        />
      </div>
      <FormActions onCancel={onCancel} saveLabel={service ? 'Gem' : 'Tilføj'} />
    </form>
  )
}

function Field({
  label,
  value,
  onChange,
  inputMode,
  placeholder,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  inputMode?: 'numeric'
  placeholder?: string
}) {
  const id = useId()

  return (
    <label className="field" htmlFor={id}>
      <span>{label}</span>
      <input
        id={id}
        value={value}
        placeholder={placeholder}
        inputMode={inputMode}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  )
}

function FormActions({
  onCancel,
  saveLabel = 'Gem',
}: {
  onCancel: () => void
  saveLabel?: string
}) {
  return (
    <div className="form-actions">
      <button type="button" className="ghost-button" onClick={onCancel}>
        Annuller
      </button>
      <button type="submit" className="primary-button">
        {saveLabel}
      </button>
    </div>
  )
}
