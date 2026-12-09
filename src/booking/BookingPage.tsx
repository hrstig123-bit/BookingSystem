import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import {
  addDays,
  formatCurrencyDkk,
  formatDuration,
  formatLongDateDa,
  parseIsoDate,
  toIsoDate,
} from '../lib/dates'
import { PrivacyPolicyModal } from './PrivacyPolicy'
import { bookingApi, bookingEndTime } from './api'
import { openingForDate } from './slots'
import {
  BookingError,
  type BookingBusiness,
  type BookingConfirmation,
  type BookingService,
  type BookingSlot,
} from './types'
import './booking.css'

type Step = 'service' | 'employee' | 'time' | 'details' | 'done'

const STEP_LABELS: Record<Exclude<Step, 'done'>, string> = {
  service: 'Ydelse',
  employee: 'Medarbejder',
  time: 'Tid',
  details: 'Oplysninger',
}

const STEP_ORDER: Exclude<Step, 'done'>[] = ['service', 'employee', 'time', 'details']

const DAYS_AHEAD = 28

type Contact = {
  firstName: string
  lastName: string
  /** Telefonnummer eller mailadresse – kunden skal skrive mindst én af dem. */
  reach: string
  notes: string
}

const emptyContact: Contact = { firstName: '', lastName: '', reach: '', notes: '' }

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Deler feltet "Telefon eller mailadresse" op i telefon og e-mail. */
function splitReach(reach: string): { phone: string; email: string } {
  const value = reach.trim()
  return value.includes('@') ? { phone: '', email: value } : { phone: value, email: '' }
}

function validateContact(contact: Contact): Partial<Record<keyof Contact, string>> {
  const errors: Partial<Record<keyof Contact, string>> = {}
  if (!contact.firstName.trim()) {
    errors.firstName = 'Skriv dit fornavn'
  }
  const reach = contact.reach.trim()
  if (!reach) {
    errors.reach = 'Skriv mindst ét af dem: telefonnummer eller mailadresse'
  } else if (reach.includes('@')) {
    if (!EMAIL.test(reach)) {
      errors.reach = 'Mailadressen ser forkert ud'
    }
  } else {
    const digits = reach.replace(/[\s-]/g, '').replace(/^(\+45|0045)/, '')
    if (!/^\d{8}$/.test(digits)) {
      errors.reach = 'Skriv et telefonnummer på 8 cifre eller en mailadresse'
    }
  }
  return errors
}

function formatDayChip(isoDate: string) {
  const date = parseIsoDate(isoDate)
  return {
    weekday: new Intl.DateTimeFormat('da-DK', { weekday: 'short' }).format(date).replace('.', ''),
    day: date.getDate(),
    month: new Intl.DateTimeFormat('da-DK', { month: 'short' }).format(date).replace('.', ''),
  }
}

export function BookingPage() {
  const { slug = '' } = useParams()
  const [business, setBusiness] = useState<BookingBusiness | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [step, setStep] = useState<Step>('service')
  const [service, setService] = useState<BookingService | null>(null)
  const [employeeId, setEmployeeId] = useState<string | null>(null)
  const [date, setDate] = useState<string | null>(null)
  const [time, setTime] = useState<string | null>(null)
  const [contact, setContact] = useState<Contact>(emptyContact)
  const [showErrors, setShowErrors] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false)
  // Fluebenet vises kun, når serveren siger, at kunden ikke har accepteret før (første booking).
  const [privacyNote, setPrivacyNote] = useState<string | null>(null)
  const [showPolicy, setShowPolicy] = useState(false)
  const [confirmation, setConfirmation] = useState<BookingConfirmation | null>(null)

  const [slotsState, setSlotsState] = useState<{
    key: string | null
    slots: BookingSlot[] | null
    error: string | null
  }>({ key: null, slots: null, error: null })
  const [slotsVersion, setSlotsVersion] = useState(0)

  useEffect(() => {
    let active = true
    bookingApi
      .getBusiness(slug)
      .then((result) => {
        if (active) {
          setBusiness(result)
          document.title = `Book tid – ${result.name}`
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setLoadError(
            error instanceof BookingError ? error.message : 'Siden kunne ikke indlæses.',
          )
        }
      })
    return () => {
      active = false
    }
  }, [slug])

  const days = useMemo(() => {
    const today = new Date()
    return Array.from({ length: DAYS_AHEAD }, (_, index) => toIsoDate(addDays(today, index)))
  }, [])

  // Uden valgt dag vises første dag med ledige tider (se effekten nedenfor, der springer tomme dage over)
  const autoKey = service ? `${service.id}|${employeeId ?? ''}` : ''
  const [autoDay, setAutoDay] = useState<{ key: string; day: string } | null>(null)
  const activeDate =
    date ??
    (autoDay && autoDay.key === autoKey ? autoDay.day : null) ??
    (business
      ? (days.find((day) => openingForDate(business.openingHours, day)) ?? days[0])
      : days[0])

  const slotsKey =
    step === 'time' && service
      ? `${service.id}|${employeeId ?? ''}|${activeDate}|${slotsVersion}`
      : null
  const slots = slotsState.key === slotsKey ? slotsState.slots : null
  const slotsError = slotsState.key === slotsKey ? slotsState.error : null

  useEffect(() => {
    if (!slotsKey || !service) {
      return
    }
    let active = true
    bookingApi
      .getSlots(slug, { serviceId: service.id, employeeId, date: activeDate })
      .then((result) => {
        if (active) setSlotsState({ key: slotsKey, slots: result, error: null })
      })
      .catch((error: unknown) => {
        if (active) {
          setSlotsState({
            key: slotsKey,
            slots: null,
            error: error instanceof BookingError ? error.message : 'Kunne ikke hente tider.',
          })
        }
      })
    return () => {
      active = false
    }
  }, [slotsKey, slug, service, employeeId, activeDate])

  // Har kunden ikke selv valgt en dag, og er dagen fuld, går vi videre til næste åbne dag.
  useEffect(() => {
    if (date !== null || !business || !slots || slots.length > 0) {
      return
    }
    const next = days.find((day) => day > activeDate && openingForDate(business.openingHours, day))
    if (next) {
      setAutoDay({ key: autoKey, day: next })
    }
  }, [date, business, slots, days, activeDate, autoKey])

  if (loadError) {
    return (
      <BookingShell>
        <div className="bk-card bk-empty">
          <h1 className="bk-title">Siden findes ikke</h1>
          <p className="bk-muted">{loadError}</p>
        </div>
      </BookingShell>
    )
  }

  if (!business) {
    return (
      <BookingShell>
        <p className="bk-muted bk-loading">Indlæser…</p>
      </BookingShell>
    )
  }

  const employeeName = employeeId
    ? business.employees.find((employee) => employee.id === employeeId)?.name
    : 'Første ledige'

  function goBack() {
    setSubmitError(null)
    if (step === 'employee') setStep('service')
    if (step === 'time') setStep(business!.employees.length > 1 ? 'employee' : 'service')
    if (step === 'details') setStep('time')
  }

  function chooseService(next: BookingService) {
    setService(next)
    setTime(null)
    setStep(business!.employees.length > 1 ? 'employee' : 'time')
  }

  function chooseEmployee(next: string | null) {
    setEmployeeId(next)
    setTime(null)
    setStep('time')
  }

  const contactErrors = validateContact(contact)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setShowErrors(true)
    if (!service || !date || !time || Object.keys(contactErrors).length > 0 || (privacyNote && !acceptedPrivacy)) {
      return
    }

    setSubmitting(true)
    setSubmitError(null)
    try {
      const result = await bookingApi.createBooking(slug, {
        serviceId: service.id,
        employeeId,
        date,
        time,
        firstName: contact.firstName.trim(),
        lastName: contact.lastName.trim(),
        ...splitReach(contact.reach),
        notes: contact.notes.trim(),
        acceptedPrivacy,
      })
      setConfirmation(result)
      setStep('done')
    } catch (error) {
      if (error instanceof BookingError && error.code === 'privacy_required') {
        setPrivacyNote(error.message)
        setShowErrors(false)
        return
      }
      if (error instanceof BookingError && error.code === 'slot_taken') {
        setTime(null)
        setSlotsVersion((value) => value + 1)
        setStep('time')
      }
      setSubmitError(error instanceof BookingError ? error.message : 'Noget gik galt. Prøv igen.')
    } finally {
      setSubmitting(false)
    }
  }

  function startOver() {
    setStep('service')
    setService(null)
    setEmployeeId(null)
    setDate(null)
    setTime(null)
    setContact(emptyContact)
    setShowErrors(false)
    setConfirmation(null)
    setSubmitError(null)
  }

  const visibleSteps = STEP_ORDER.filter(
    (item) => item !== 'employee' || business.employees.length > 1,
  )

  return (
    <BookingShell business={business}>
      {step !== 'done' ? (
        <ol className="bk-steps" aria-label="Trin">
          {visibleSteps.map((item, index) => {
            const current = visibleSteps.indexOf(step as Exclude<Step, 'done'>)
            return (
              <li
                key={item}
                className={
                  index === current ? 'is-current' : index < current ? 'is-done' : undefined
                }
              >
                <span className="bk-steps__num">{index + 1}</span>
                <span className="bk-steps__label">{STEP_LABELS[item]}</span>
              </li>
            )
          })}
        </ol>
      ) : null}

      {step !== 'service' && step !== 'done' ? (
        <button type="button" className="bk-back" onClick={goBack}>
          ← Tilbage
        </button>
      ) : null}

      {submitError ? <p className="bk-alert">{submitError}</p> : null}

      {step === 'service' ? (
        <section>
          <h2 className="bk-heading">Hvad vil du booke?</h2>
          <ul className="bk-list">
            {business.services.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className={`bk-option${service?.id === item.id ? ' is-selected' : ''}`}
                  onClick={() => chooseService(item)}
                >
                  <span>
                    <span className="bk-option__title">{item.name}</span>
                    <span className="bk-option__meta">{formatDuration(item.durationMinutes)}</span>
                    {item.description ? (
                      <span className="bk-option__meta">{item.description}</span>
                    ) : null}
                  </span>
                  <span className="bk-option__price">{formatCurrencyDkk(item.price)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {step === 'employee' ? (
        <section>
          <h2 className="bk-heading">Hvem vil du gerne have?</h2>
          <ul className="bk-list">
            <li>
              <button
                type="button"
                className={`bk-option${employeeId === null ? ' is-selected' : ''}`}
                onClick={() => chooseEmployee(null)}
              >
                <span>
                  <span className="bk-option__title">Første ledige</span>
                  <span className="bk-option__meta">Flest ledige tider</span>
                </span>
              </button>
            </li>
            {business.employees.map((employee) => (
              <li key={employee.id}>
                <button
                  type="button"
                  className={`bk-option${employeeId === employee.id ? ' is-selected' : ''}`}
                  onClick={() => chooseEmployee(employee.id)}
                >
                  <span>
                    <span className="bk-option__title">{employee.name}</span>
                    {employee.role ? (
                      <span className="bk-option__meta">{employee.role}</span>
                    ) : null}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {step === 'time' ? (
        <section>
          <h2 className="bk-heading">Vælg dag og tid</h2>
          <div className="bk-days" role="listbox" aria-label="Dag">
            {days.map((day) => {
              const open = Boolean(openingForDate(business.openingHours, day))
              const chip = formatDayChip(day)
              return (
                <button
                  key={day}
                  type="button"
                  role="option"
                  aria-selected={day === activeDate}
                  disabled={!open}
                  className={`bk-day${day === activeDate ? ' is-selected' : ''}`}
                  onClick={() => {
                    setDate(day)
                    setTime(null)
                  }}
                >
                  <span className="bk-day__weekday">{chip.weekday}</span>
                  <span className="bk-day__num">{chip.day}</span>
                  <span className="bk-day__month">{open ? chip.month : 'lukket'}</span>
                </button>
              )
            })}
          </div>

          {activeDate ? <p className="bk-date-label">{formatLongDateDa(parseIsoDate(activeDate))}</p> : null}

          {slotsError ? <p className="bk-alert">{slotsError}</p> : null}
          {!slots && !slotsError ? <p className="bk-muted">Finder ledige tider…</p> : null}
          {slots && slots.length === 0 ? (
            <p className="bk-muted">Ingen ledige tider denne dag. Prøv en anden dag.</p>
          ) : null}
          {slots && slots.length > 0 ? (
            <div className="bk-times">
              {slots.map((slot) => (
                <button
                  key={slot.time}
                  type="button"
                  className={`bk-time${slot.time === time ? ' is-selected' : ''}`}
                  onClick={() => {
                    setDate(activeDate)
                    setTime(slot.time)
                    setSubmitError(null)
                    setStep('details')
                  }}
                >
                  {slot.time}
                </button>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      {step === 'details' && service && date && time ? (
        <section>
          <h2 className="bk-heading">Dine oplysninger</h2>
          <Summary
            service={service}
            employeeName={employeeName ?? ''}
            date={date}
            time={time}
          />
          <form className="bk-form" onSubmit={submit} noValidate>
            <div className="bk-form__row">
              <Field
                label="Fornavn"
                value={contact.firstName}
                autoComplete="given-name"
                error={showErrors ? contactErrors.firstName : undefined}
                onChange={(value) => setContact({ ...contact, firstName: value })}
              />
              <Field
                label="Efternavn"
                value={contact.lastName}
                autoComplete="family-name"
                onChange={(value) => setContact({ ...contact, lastName: value })}
              />
            </div>
            <Field
              label="Telefon eller mailadresse"
              hint="Udfyld mindst én af dem, så vi kan kontakte dig."
              value={contact.reach}
              autoComplete="email"
              error={showErrors ? contactErrors.reach : undefined}
              onChange={(value) => setContact({ ...contact, reach: value })}
            />
            <label className="bk-field">
              <span className="bk-field__label">Bemærkning (valgfri)</span>
              <textarea
                rows={3}
                value={contact.notes}
                onChange={(event) => setContact({ ...contact, notes: event.target.value })}
              />
            </label>
            {privacyNote ? (
              <>
                <p className="bk-consent-note">{privacyNote}</p>
                <label className={`bk-consent${showErrors && !acceptedPrivacy ? ' has-error' : ''}`}>
                  <input
                    type="checkbox"
                    checked={acceptedPrivacy}
                    onChange={(event) => setAcceptedPrivacy(event.target.checked)}
                  />
                  <span>
                    Jeg har læst og accepterer{' '}
                    <button type="button" className="bk-link" onClick={() => setShowPolicy(true)}>
                      privatlivspolitikken
                    </button>
                  </span>
                </label>
                {showErrors && !acceptedPrivacy ? (
                  <span className="bk-field__error">Sæt flueben ved privatlivspolitikken for at booke.</span>
                ) : null}
              </>
            ) : (
              <p className="bk-muted bk-policy-line">
                Vi behandler dine oplysninger efter{' '}
                <button type="button" className="bk-link" onClick={() => setShowPolicy(true)}>
                  privatlivspolitikken
                </button>
                .
              </p>
            )}
            <button type="submit" className="bk-submit" disabled={submitting}>
              {submitting ? 'Booker…' : 'Bekræft booking'}
            </button>
          </form>
        </section>
      ) : null}

      {showPolicy && business ? (
        <PrivacyPolicyModal business={business} onClose={() => setShowPolicy(false)} />
      ) : null}

      {step === 'done' && confirmation ? (
        <section className="bk-card bk-done">
          <div className="bk-done__check" aria-hidden="true">
            ✓
          </div>
          <h2 className="bk-heading">Din tid er booket</h2>
          <p className="bk-muted">
            Tak, {contact.firstName.trim()}. Vi glæder os til at se dig.
          </p>
          <dl className="bk-summary">
            <div>
              <dt>Ydelse</dt>
              <dd>{confirmation.serviceName}</dd>
            </div>
            <div>
              <dt>Hvornår</dt>
              <dd>
                {formatLongDateDa(parseIsoDate(confirmation.date))}, kl. {confirmation.time}–
                {bookingEndTime(confirmation.time, confirmation.durationMinutes)}
              </dd>
            </div>
            <div>
              <dt>Hos</dt>
              <dd>{confirmation.employeeName}</dd>
            </div>
            <div>
              <dt>Pris</dt>
              <dd>{formatCurrencyDkk(confirmation.price)}</dd>
            </div>
            <div>
              <dt>Adresse</dt>
              <dd>{business.address}</dd>
            </div>
          </dl>
          <button type="button" className="bk-secondary" onClick={startOver}>
            Book en tid mere
          </button>
        </section>
      ) : null}

    </BookingShell>
  )
}

function BookingShell({
  business,
  children,
}: {
  business?: BookingBusiness
  children: ReactNode
}) {
  return (
    <div className="bk-page">
      <div className="bk-wrap">
        {business ? (
          <header className="bk-header">
            <h1 className="bk-title">{business.name}</h1>
            <p className="bk-muted">
              {business.address}
              {business.phone ? ` · ${business.phone}` : ''}
            </p>
          </header>
        ) : null}
        {children}
      </div>
    </div>
  )
}

function Summary({
  service,
  employeeName,
  date,
  time,
}: {
  service: BookingService
  employeeName: string
  date: string
  time: string
}) {
  return (
    <dl className="bk-summary bk-card">
      <div>
        <dt>Ydelse</dt>
        <dd>
          {service.name} · {formatCurrencyDkk(service.price)}
        </dd>
      </div>
      <div>
        <dt>Hvornår</dt>
        <dd>
          {formatLongDateDa(parseIsoDate(date))}, kl. {time}–
          {bookingEndTime(time, service.durationMinutes)}
        </dd>
      </div>
      <div>
        <dt>Hos</dt>
        <dd>{employeeName}</dd>
      </div>
    </dl>
  )
}

function Field({
  label,
  value,
  onChange,
  error,
  type = 'text',
  autoComplete,
  hint,
}: {
  label: string
  hint?: string
  value: string
  onChange: (value: string) => void
  error?: string
  type?: string
  autoComplete?: string
}) {
  return (
    <label className={`bk-field${error ? ' has-error' : ''}`}>
      <span className="bk-field__label">{label}</span>
      {hint ? <span className="bk-field__hint">{hint}</span> : null}
      <input
        type={type}
        value={value}
        autoComplete={autoComplete}
        aria-invalid={Boolean(error)}
        onChange={(event) => onChange(event.target.value)}
      />
      {error ? <span className="bk-field__error">{error}</span> : null}
    </label>
  )
}
