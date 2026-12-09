import { useEffect, useState, type FormEvent } from 'react'
import { WokrTermsDocs } from '../legal/WokrTerms'
import { ApiError, api } from '../lib/api'
import { useSession } from '../store/WorkspaceProvider'

function errorText(caught: unknown, fallback: string): string {
  return caught instanceof ApiError && caught.message ? caught.message : fallback
}

export function LoginPage() {
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [signup, setSignup] = useState<{ enabled: boolean; codeRequired: boolean } | null>(null)

  useEffect(() => {
    api
      .get<{ enabled: boolean; codeRequired: boolean }>('/api/auth/signup')
      .then(setSignup)
      .catch(() => setSignup(null))
  }, [])

  return (
    <div className="login">
      {mode === 'login' ? (
        <LoginForm onSignup={signup?.enabled ? () => setMode('signup') : undefined} />
      ) : (
        <SignupForm codeRequired={signup?.codeRequired ?? false} onLogin={() => setMode('login')} />
      )}
    </div>
  )
}

function Brand() {
  return (
    <div className="login__brand">
      <span className="sidebar__mark">W</span>
      <span>Wokr</span>
    </div>
  )
}

function LoginForm({ onSignup }: { onSignup?: () => void }) {
  const { login } = useSession()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')

    try {
      await login(email.trim(), password)
    } catch (caught) {
      setError(errorText(caught, 'Kunne ikke logge ind. Tjek forbindelsen og prøv igen.'))
      setBusy(false)
    }
  }

  return (
    <form className="login__card panel" onSubmit={handleSubmit}>
      <Brand />
      <h1 className="login__title">Log ind</h1>
      <label className="field">
        E-mail
        <input
          type="email"
          autoComplete="username"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
          autoFocus
        />
      </label>
      <label className="field">
        Adgangskode
        <input
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
      </label>
      {error ? <p className="conflict-note">{error}</p> : null}
      <button type="submit" className="primary-button login__submit" disabled={busy}>
        {busy ? 'Logger ind…' : 'Log ind'}
      </button>
      {onSignup ? (
        <p className="login__switch">
          Ny virksomhed?{' '}
          <button type="button" onClick={onSignup}>
            Opret en konto
          </button>
        </p>
      ) : null}
    </form>
  )
}

function SignupForm({ codeRequired, onLogin }: { codeRequired: boolean; onLogin: () => void }) {
  const { signup } = useSession()
  const [form, setForm] = useState({ salon: '', name: '', email: '', password: '', code: '' })
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  function set(field: keyof typeof form) {
    return (event: { target: { value: string } }) =>
      setForm((current) => ({ ...current, [field]: event.target.value }))
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (form.password.length < 8) {
      setError('Adgangskoden skal være mindst 8 tegn.')
      return
    }
    if (!acceptedTerms) {
      setError('Sæt flueben ved vilkårene for at oprette kontoen.')
      return
    }

    setBusy(true)
    setError('')
    try {
      await signup({ ...form, email: form.email.trim(), acceptedTerms })
    } catch (caught) {
      setError(errorText(caught, 'Kunne ikke oprette kontoen. Prøv igen.'))
      setBusy(false)
    }
  }

  return (
    <form className="login__card panel" onSubmit={handleSubmit}>
      <Brand />
      <h1 className="login__title">Opret din virksomhed</h1>
      <label className="field">
        Virksomhedens navn
        <input value={form.salon} onChange={set('salon')} required autoFocus />
      </label>
      <label className="field">
        Dit navn
        <input autoComplete="name" value={form.name} onChange={set('name')} required />
      </label>
      <label className="field">
        E-mail
        <input type="email" autoComplete="username" value={form.email} onChange={set('email')} required />
      </label>
      <label className="field">
        Adgangskode (mindst 8 tegn)
        <input
          type="password"
          autoComplete="new-password"
          value={form.password}
          onChange={set('password')}
          required
        />
      </label>
      {codeRequired ? (
        <label className="field">
          Kundenøgle
          <input
            value={form.code}
            onChange={set('code')}
            placeholder="WOKR-XXXX-XXXX"
            autoCapitalize="characters"
            required
          />
          <span className="login__hint">
            Har du ingen nøgle?{' '}
            <a href="https://www.motivelab.dk/contact?topic=wokr" target="_blank" rel="noreferrer">
              Få en gratis
            </a>
          </span>
        </label>
      ) : null}
      <label className="login__consent">
        <input
          type="checkbox"
          checked={acceptedTerms}
          onChange={(event) => setAcceptedTerms(event.target.checked)}
        />
        <span>Jeg accepterer Wokrs vilkår, privatlivspolitik og databehandleraftale.</span>
      </label>
      <details className="login__terms">
        <summary>Læs vilkårene</summary>
        <WokrTermsDocs />
      </details>
      {error ? <p className="conflict-note">{error}</p> : null}
      <button type="submit" className="primary-button login__submit" disabled={busy}>
        {busy ? 'Opretter…' : 'Opret konto'}
      </button>
      <p className="login__switch">
        Har du allerede en konto?{' '}
        <button type="button" onClick={onLogin}>
          Log ind
        </button>
      </p>
    </form>
  )
}

export function StatusScreen({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="login">
      <div className="login__status">
        <p>{message}</p>
        {onRetry ? (
          <button type="button" className="ghost-button" onClick={onRetry}>
            Prøv igen
          </button>
        ) : null}
      </div>
    </div>
  )
}
