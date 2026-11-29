import { useState, type FormEvent } from 'react'
import type { NewCustomer } from '../store/WorkspaceProvider'

export const EMPTY_CUSTOMER: NewCustomer = { name: '', phone: '', email: '', notes: '' }

/** Felterne til en kunde. Bruges både til ny kunde og til at rette en kunde. */
export function CustomerFields({
  value,
  onChange,
  autoFocus,
}: {
  value: NewCustomer
  onChange: (next: NewCustomer) => void
  autoFocus?: boolean
}) {
  return (
    <>
      <label className="field">
        Navn
        <input
          value={value.name}
          onChange={(event) => onChange({ ...value, name: event.target.value })}
          required
          autoFocus={autoFocus}
        />
      </label>
      <div className="field-row">
        <label className="field">
          Telefon
          <input
            type="tel"
            value={value.phone}
            onChange={(event) => onChange({ ...value, phone: event.target.value })}
          />
        </label>
        <label className="field">
          E-mail
          <input
            type="email"
            value={value.email}
            onChange={(event) => onChange({ ...value, email: event.target.value })}
          />
        </label>
      </div>
      <label className="field">
        Note (valgfri)
        <textarea
          rows={2}
          value={value.notes}
          placeholder="Fx særlige ønsker eller noget, du skal huske"
          onChange={(event) => onChange({ ...value, notes: event.target.value })}
        />
      </label>
    </>
  )
}

export function CustomerForm({
  initial = EMPTY_CUSTOMER,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: NewCustomer
  submitLabel: string
  onSubmit: (value: NewCustomer) => void
  onCancel: () => void
}) {
  const [value, setValue] = useState(initial)

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!value.name.trim()) {
      return
    }
    onSubmit(value)
  }

  return (
    <form className="edit-form" onSubmit={handleSubmit}>
      <CustomerFields value={value} onChange={setValue} autoFocus />
      <div className="form-actions">
        <button type="button" className="ghost-button" onClick={onCancel}>
          Annuller
        </button>
        <button type="submit" className="primary-button" disabled={!value.name.trim()}>
          {submitLabel}
        </button>
      </div>
    </form>
  )
}
