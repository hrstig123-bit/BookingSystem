import { useState, type FormEvent, type ReactNode } from 'react'
import { useBookingLink } from '../components/BookingLink'
import { formatCurrencyDkk, formatDuration } from '../lib/dates'
import { useWorkspace } from '../store/WorkspaceProvider'
import type { OpeningHours } from '../types'
import { copyText } from '../lib/clipboard'

const STEPS = ['Velkommen', 'Virksomhed', 'Åbningstider', 'Ydelser', 'Medarbejdere', 'Bookinglink', 'Klar'] as const

/** Opsætningsguide, som nye kunder ser første gang, de logger ind. */
export function OnboardingPage() {
  const { data, updateBusiness } = useWorkspace()
  const [step, setStep] = useState(0)
  const next = () => setStep((current) => Math.min(current + 1, STEPS.length - 1))
  const back = () => setStep((current) => Math.max(current - 1, 0))
  const finish = () => updateBusiness({ onboarded: true })

  return (
    <div className="onboarding">
      <div className="onboarding__card panel">
        <div className="onboarding__top">
          <div className="login__brand">
            <span className="sidebar__mark">W</span>
            <span>Wokr</span>
          </div>
          <button type="button" className="text-link text-button" onClick={finish}>
            Spring guiden over
          </button>
        </div>

        <div className="onboarding__progress" aria-label={`Trin ${step + 1} af ${STEPS.length}`}>
          {STEPS.map((label, index) => (
            <span
              key={label}
              className={`onboarding__dot${index <= step ? ' onboarding__dot--done' : ''}`}
            />
          ))}
        </div>

        {step === 0 ? (
          <Step
            title={`Velkommen, ${data.business.name}!`}
            text="Wokr samler din kalender, dine kunder og din online booking ét sted. Vi sætter det op sammen på et par minutter – du kan altid ændre alt bagefter under Indstillinger."
            onNext={next}
            nextLabel="Kom i gang"
          />
        ) : null}

        {step === 1 ? <BusinessStep onBack={back} onNext={next} /> : null}
        {step === 2 ? <HoursStep onBack={back} onNext={next} /> : null}
        {step === 3 ? <ServicesStep onBack={back} onNext={next} /> : null}
        {step === 4 ? <StaffStep onBack={back} onNext={next} /> : null}
        {step === 5 ? <LinkStep onBack={back} onNext={next} /> : null}

        {step === 6 ? (
          <Step
            title="Du er klar!"
            onBack={back}
            onNext={finish}
            nextLabel="Gå til Wokr"
          >
            <ul className="onboarding__tips">
              <li>
                <strong>Kalender:</strong> Nye bookinger fra dine kunder er grå og stiplede. Tryk ✓ for
                at godkende eller ✕ for at afvise.
              </li>
              <li>
                <strong>Ny aftale:</strong> Tryk på et tidspunkt i kalenderen for selv at booke en kunde.
              </li>
              <li>
                <strong>Fri:</strong> Brug “Tilføj fri” til frokost, ferie og lignende, så ingen kan booke
                der.
              </li>
              <li>
                <strong>Kunder:</strong> Alle, der booker, kommer automatisk ind i dit kundekartotek.
              </li>
            </ul>
          </Step>
        ) : null}
      </div>
    </div>
  )
}

function Step({
  title,
  text,
  children,
  onBack,
  onNext,
  nextLabel = 'Næste',
  nextDisabled,
  skippable,
}: {
  title: string
  text?: string
  children?: ReactNode
  onBack?: () => void
  onNext: () => void
  nextLabel?: string
  nextDisabled?: boolean
  skippable?: boolean
}) {
  return (
    <div className="onboarding__step">
      <h1 className="onboarding__title">{title}</h1>
      {text ? <p className="onboarding__text">{text}</p> : null}
      {children}
      <div className="onboarding__actions">
        {onBack ? (
          <button type="button" className="ghost-button" onClick={onBack}>
            Tilbage
          </button>
        ) : (
          <span />
        )}
        <div className="onboarding__actions-right">
          {skippable ? (
            <button type="button" className="text-link text-button" onClick={onNext}>
              Spring over
            </button>
          ) : null}
          <button
            type="button"
            className="primary-button onboarding__next"
            onClick={onNext}
            disabled={nextDisabled}
          >
            {nextLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

function BusinessStep({ onBack, onNext }: { onBack: () => void; onNext: () => void }) {
  const { data, updateBusiness } = useWorkspace()
  const [draft, setDraft] = useState({
    address: data.business.address,
    city: data.business.city,
    phone: data.business.phone,
  })

  function save() {
    updateBusiness(draft)
    onNext()
  }

  return (
    <Step
      title="Hvor ligger din virksomhed?"
      text="Det vises på din bookingside, så kunderne ved, hvor de skal hen, og hvordan de kontakter dig."
      onBack={onBack}
      onNext={save}
      skippable
    >
      <div className="edit-form onboarding__form">
        <label className="field">
          Adresse
          <input
            value={draft.address}
            placeholder="Fx Hovedgaden 12"
            onChange={(event) => setDraft({ ...draft, address: event.target.value })}
          />
        </label>
        <div className="field-row">
          <label className="field">
            Postnr. og by
            <input
              value={draft.city}
              placeholder="Fx 8000 Aarhus C"
              onChange={(event) => setDraft({ ...draft, city: event.target.value })}
            />
          </label>
          <label className="field">
            Telefon
            <input
              type="tel"
              value={draft.phone}
              onChange={(event) => setDraft({ ...draft, phone: event.target.value })}
            />
          </label>
        </div>
      </div>
    </Step>
  )
}

function HoursStep({ onBack, onNext }: { onBack: () => void; onNext: () => void }) {
  const { data, updateOpeningHours } = useWorkspace()
  const [hours, setHours] = useState<OpeningHours[]>(data.openingHours.map((item) => ({ ...item })))

  function update(index: number, patch: Partial<OpeningHours>) {
    setHours((current) => current.map((item, i) => (i === index ? { ...item, ...patch } : item)))
  }

  function save() {
    updateOpeningHours(hours)
    onNext()
  }

  return (
    <Step
      title="Hvornår har du åbent?"
      text="Kunderne kan kun booke inden for dine åbningstider. Vi har udfyldt et forslag – ret det til."
      onBack={onBack}
      onNext={save}
    >
      <div className="onboarding__hours">
        {hours.map((item, index) => (
          <div key={item.day} className="hours-row">
            <p className="hours-row__day">{item.day}</p>
            <label className="hours-row__closed">
              <input
                type="checkbox"
                checked={item.closed}
                onChange={(event) => update(index, { closed: event.target.checked })}
              />
              Lukket
            </label>
            <input
              type="time"
              value={item.open}
              disabled={item.closed}
              onChange={(event) => update(index, { open: event.target.value })}
            />
            <input
              type="time"
              value={item.close}
              disabled={item.closed}
              onChange={(event) => update(index, { close: event.target.value })}
            />
          </div>
        ))}
      </div>
    </Step>
  )
}

function ServicesStep({ onBack, onNext }: { onBack: () => void; onNext: () => void }) {
  const { data, addService, deleteService } = useWorkspace()
  const [name, setName] = useState('')
  const [price, setPrice] = useState('')
  const [duration, setDuration] = useState('30')

  function add(event: FormEvent) {
    event.preventDefault()
    const priceDkk = Number(price)
    const durationMinutes = Number(duration)
    if (!name.trim() || !Number.isFinite(priceDkk) || !(durationMinutes > 0)) {
      return
    }
    addService({ name: name.trim(), priceDkk, durationMinutes })
    setName('')
    setPrice('')
  }

  return (
    <Step
      title="Hvad kan kunderne booke?"
      text="Tilføj det, du tilbyder, med pris og hvor lang tid det tager. Du skal have mindst én ydelse."
      onBack={onBack}
      onNext={onNext}
      nextDisabled={data.services.length === 0}
    >
      {data.services.length > 0 ? (
        <ul className="list onboarding__list">
          {data.services.map((service) => (
            <li key={service.id} className="list-row">
              <div className="list-row__body">
                <p className="list-row__title">{service.name}</p>
                <p className="list-row__meta">
                  {formatCurrencyDkk(service.priceDkk)} · {formatDuration(service.durationMinutes)}
                </p>
              </div>
              <button type="button" className="text-link text-button" onClick={() => deleteService(service.id)}>
                Fjern
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <form className="edit-form onboarding__form" onSubmit={add}>
        <label className="field">
          Navn
          <input value={name} placeholder="Fx Konsultation" onChange={(event) => setName(event.target.value)} />
        </label>
        <div className="field-row">
          <label className="field">
            Pris (kr.)
            <input inputMode="numeric" value={price} onChange={(event) => setPrice(event.target.value)} />
          </label>
          <label className="field">
            Varighed (min.)
            <input inputMode="numeric" value={duration} onChange={(event) => setDuration(event.target.value)} />
          </label>
        </div>
        <div className="form-actions">
          <button type="submit" className="ghost-button" disabled={!name.trim() || !price}>
            + Tilføj ydelse
          </button>
        </div>
      </form>
    </Step>
  )
}

function StaffStep({ onBack, onNext }: { onBack: () => void; onNext: () => void }) {
  const { data, addStaff, deleteStaff } = useWorkspace()
  const [name, setName] = useState('')

  function add(event: FormEvent) {
    event.preventDefault()
    if (!name.trim()) {
      return
    }
    addStaff({ name: name.trim(), role: '' })
    setName('')
  }

  return (
    <Step
      title="Hvem arbejder hos dig?"
      text="Du står der allerede. Har du medarbejdere, kan kunderne vælge, hvem de vil bookes hos."
      onBack={onBack}
      onNext={onNext}
      skippable
    >
      <ul className="list onboarding__list">
        {data.staff.map((member) => (
          <li key={member.id} className="list-row">
            <div className="list-row__body">
              <p className="list-row__title">{member.name}</p>
            </div>
            {data.staff.length > 1 ? (
              <button type="button" className="text-link text-button" onClick={() => deleteStaff(member.id)}>
                Fjern
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      <form className="copy-row onboarding__form" onSubmit={add}>
        <input
          className="admin-note"
          value={name}
          placeholder="Navn på medarbejder"
          onChange={(event) => setName(event.target.value)}
        />
        <button type="submit" className="ghost-button" disabled={!name.trim()}>
          + Tilføj
        </button>
      </form>
    </Step>
  )
}

function LinkStep({ onBack, onNext }: { onBack: () => void; onNext: () => void }) {
  const link = useBookingLink()
  const [copied, setCopied] = useState(false)

  return (
    <Step
      title="Dit bookinglink"
      text="Her booker dine kunder selv. Sæt linket i din Instagram-bio, på Facebook og bag en “Book tid”-knap på din hjemmeside."
      onBack={onBack}
      onNext={onNext}
    >
      <div className="copy-row onboarding__form">
        <code className="copy-row__link">{link}</code>
        <button
          type="button"
          className="ghost-button"
          onClick={() => {
            void copyText(link).then((ok) => {
              if (!ok) {
                return
              }
              setCopied(true)
              window.setTimeout(() => setCopied(false), 2000)
            })
          }}
        >
          {copied ? 'Kopieret ✓' : 'Kopiér link'}
        </button>
      </div>
    </Step>
  )
}
