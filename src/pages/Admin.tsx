import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { copyText } from '../lib/clipboard'

type KeyRow = {
  key: string
  note: string
  createdAt: string
  usedAt: string | null
  businessName: string | null
  ownerEmail: string | null
}

const STORAGE_KEY = 'wokr-admin-password'

function readStoredPassword(): string {
  try {
    return sessionStorage.getItem(STORAGE_KEY) ?? ''
  } catch {
    return ''
  }
}

function storePassword(value: string) {
  try {
    if (value) {
      sessionStorage.setItem(STORAGE_KEY, value)
    } else {
      sessionStorage.removeItem(STORAGE_KEY)
    }
  } catch {
    // Ignoreres: så skal adgangskoden bare skrives igen.
  }
}

async function adminRequest<T>(
  password: string,
  method: string,
  body?: unknown,
  path = '/api/admin/keys',
): Promise<T> {
  const response = await fetch(path, {
    method,
    headers: {
      'x-admin-password': password,
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const payload = (await response.json().catch(() => null)) as { error?: string } | null
  if (!response.ok) {
    throw new Error(payload?.error || 'Noget gik galt')
  }
  return payload as T
}

function formatDate(value: string | null): string {
  if (!value) {
    return ''
  }
  return new Intl.DateTimeFormat('da-DK', { day: 'numeric', month: 'short', year: 'numeric' }).format(
    new Date(value),
  )
}

/** Intern side til at lave kundenøgler til nye kunder. Beskyttet af ADMIN_PASSWORD på serveren. */
export function AdminPage() {
  const [password, setPassword] = useState(readStoredPassword)
  const [draft, setDraft] = useState('')
  const [keys, setKeys] = useState<KeyRow[] | null>(null)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [created, setCreated] = useState<string | null>(null)
  const [copied, setCopied] = useState<string | null>(null)

  const load = useCallback(async (pass: string) => {
    try {
      const rows = await adminRequest<KeyRow[]>(pass, 'GET')
      setKeys(rows)
      setError('')
      storePassword(pass)
      setPassword(pass)
    } catch (caught) {
      setKeys(null)
      setPassword('')
      storePassword('')
      setError(caught instanceof Error ? caught.message : 'Noget gik galt')
    }
  }, [])

  useEffect(() => {
    document.title = 'Wokr — Admin'
    const stored = readStoredPassword()
    if (stored) {
      void load(stored)
    }
  }, [load])

  async function createKey(event: FormEvent) {
    event.preventDefault()
    try {
      const result = await adminRequest<{ key: string }>(password, 'POST', { note })
      setCreated(result.key)
      setNote('')
      await load(password)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Noget gik galt')
    }
  }

  async function removeKey(row: KeyRow) {
    const what = row.businessName
      ? `Slet ${row.businessName} helt? Virksomheden, alle dens kunder og aftaler, ejerens login og nøglen ${row.key} fjernes. Det kan ikke fortrydes.`
      : `Slet den ubrugte nøgle ${row.key}?`
    if (!window.confirm(what)) {
      return
    }
    try {
      await adminRequest(password, 'DELETE', undefined, `/api/admin/keys/${encodeURIComponent(row.key)}`)
      await load(password)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Noget gik galt')
    }
  }

  function copy(text: string) {
    void copyText(text).then((ok) => {
      if (!ok) {
        return
      }
      setCopied(text)
      window.setTimeout(() => setCopied(null), 2000)
    })
  }

  if (!keys) {
    return (
      <div className="login">
        <form
          className="login__card panel"
          onSubmit={(event) => {
            event.preventDefault()
            void load(draft.trim())
          }}
        >
          <div className="login__brand">
            <span className="sidebar__mark">W</span>
            <span>Wokr admin</span>
          </div>
          <h1 className="login__title">Kundenøgler</h1>
          <label className="field">
            Admin-adgangskode
            <input
              type="password"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              required
              autoFocus
            />
          </label>
          {error ? <p className="conflict-note">{error}</p> : null}
          <button type="submit" className="primary-button login__submit">
            Åbn
          </button>
        </form>
      </div>
    )
  }

  const unused = keys.filter((row) => !row.usedAt).length

  return (
    <main className="page">
      <div className="stack">
        <header className="page-header page-header--split">
          <div>
            <p className="eyebrow">Wokr admin</p>
            <h1>Kundenøgler</h1>
          </div>
          <button
            type="button"
            className="ghost-button"
            onClick={() => {
              storePassword('')
              setKeys(null)
              setPassword('')
            }}
          >
            Lås
          </button>
        </header>

        <section className="panel">
          <div className="panel__header">
            <h2>Lav en ny nøgle</h2>
          </div>
          <form className="edit-form" onSubmit={createKey}>
            <p className="muted">
              Giv nøglen til den nye kunde. De skriver den, når de trykker “Opret en konto”. Hver nøgle
              virker kun én gang og står bagefter under kundens Indstillinger.
            </p>
            <div className="copy-row">
              <input
                className="admin-note"
                value={note}
                placeholder="Hvem er den til? (valgfri)"
                onChange={(event) => setNote(event.target.value)}
              />
              <button type="submit" className="primary-button">
                Lav nøgle
              </button>
            </div>
            {created ? (
              <div className="copy-row">
                <code className="copy-row__link">{created}</code>
                <button type="button" className="ghost-button" onClick={() => copy(created)}>
                  {copied === created ? 'Kopieret ✓' : 'Kopiér'}
                </button>
              </div>
            ) : null}
            {error ? <p className="conflict-note">{error}</p> : null}
          </form>
        </section>

        <ResetPasswordSection password={password} />

        <section className="panel">
          <div className="panel__header">
            <h2>
              Alle nøgler ({keys.length}, {unused} ubrugte)
            </h2>
          </div>
          {keys.length === 0 ? (
            <p className="empty-panel">Ingen nøgler endnu.</p>
          ) : (
            <ul className="list">
              {keys.map((row) => (
                <li key={row.key} className="list-row">
                  <div className="list-row__body">
                    <p className="list-row__title">
                      <code>{row.key}</code>
                      {row.usedAt ? null : <span className="pending-tag">Ubrugt</span>}
                    </p>
                    <p className="list-row__meta">
                      {row.usedAt
                        ? `${row.businessName ?? 'Virksomhed slettet'}${row.ownerEmail ? ` · ${row.ownerEmail}` : ''} · oprettet ${formatDate(row.usedAt)}`
                        : `Lavet ${formatDate(row.createdAt)}`}
                      {row.note ? ` · ${row.note}` : ''}
                    </p>
                  </div>
                  <div className="row-actions">
                    {row.usedAt ? null : (
                      <button type="button" className="ghost-button" onClick={() => copy(row.key)}>
                        {copied === row.key ? 'Kopieret ✓' : 'Kopiér'}
                      </button>
                    )}
                    <button
                      type="button"
                      className="ghost-button ghost-button--danger"
                      onClick={() => void removeKey(row)}
                    >
                      Slet
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  )
}

/** Ny adgangskode til en bruger, der har glemt sin. */
function ResetPasswordSection({ password }: { password: string }) {
  const [email, setEmail] = useState('')
  const [next, setNext] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function submit(event: FormEvent) {
    event.preventDefault()
    setMessage('')
    setError('')
    try {
      await adminRequest(password, 'POST', { email, password: next }, '/api/admin/reset-password')
      setMessage(`Adgangskoden for ${email.trim()} er ændret.`)
      setEmail('')
      setNext('')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Noget gik galt')
    }
  }

  return (
    <section className="panel">
      <div className="panel__header">
        <h2>Nulstil adgangskode</h2>
      </div>
      <form className="edit-form" onSubmit={submit}>
        <p className="muted">
          Til en bruger, der har glemt sin adgangskode. Brugeren bliver logget ud alle steder.
        </p>
        <div className="field-row">
          <label className="field">
            E-mail
            <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </label>
          <label className="field">
            Ny adgangskode (mindst 8 tegn)
            <input
              type="password"
              autoComplete="new-password"
              minLength={8}
              value={next}
              onChange={(event) => setNext(event.target.value)}
              required
            />
          </label>
        </div>
        <div className="form-actions">
          <button type="submit" className="primary-button">
            Gem ny adgangskode
          </button>
        </div>
        {message ? <p className="muted">{message}</p> : null}
        {error ? <p className="conflict-note">{error}</p> : null}
      </form>
    </section>
  )
}
