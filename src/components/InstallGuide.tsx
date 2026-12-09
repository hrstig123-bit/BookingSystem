import { useState } from 'react'
import { copyText } from '../lib/clipboard'
import {
  detectPlatform,
  isInAppBrowser,
  promptInstall,
  useInstallState,
  type Platform,
} from '../lib/install'
import { Modal, ModalHeader } from './Modal'

const DISMISS_KEY = 'wokr.installCardDismissed'

function ShareIcon() {
  return (
    <svg className="install-icon" viewBox="0 0 24 24" aria-label="Del-knappen" role="img">
      <path
        d="M12 3v12M12 3l-4 4M12 3l4 4M7 10H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-1"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function AddSquareIcon() {
  return (
    <svg className="install-icon" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="4" y="4" width="16" height="16" rx="4" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 8.5v7M8.5 12h7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

function MenuDotsIcon() {
  return (
    <svg className="install-icon" viewBox="0 0 24 24" aria-label="menuen" role="img">
      <circle cx="12" cy="5.5" r="1.7" fill="currentColor" />
      <circle cx="12" cy="12" r="1.7" fill="currentColor" />
      <circle cx="12" cy="18.5" r="1.7" fill="currentColor" />
    </svg>
  )
}

function Steps({ children }: { children: React.ReactNode }) {
  return <ol className="install-steps">{children}</ol>
}

function IosSteps() {
  return (
    <>
      <Steps>
        <li>
          Tryk på Del-knappen <ShareIcon /> i browserens værktøjslinje (nederst i Safari på iPhone).
        </li>
        <li>
          Rul ned og tryk på <strong>Føj til hjemmeskærm</strong> <AddSquareIcon />.
        </li>
        <li>
          Tryk på <strong>Tilføj</strong> øverst til højre.
        </li>
      </Steps>
      <p className="muted">
        Åbn derefter Wokr fra ikonet på hjemmeskærmen og log ind én gang. Så åbner den som en app
        uden adresselinje.
      </p>
    </>
  )
}

function AndroidSteps({ canPrompt, onInstalled }: { canPrompt: boolean; onInstalled: () => void }) {
  if (canPrompt) {
    return (
      <>
        <p>Tryk på knappen, og bekræft. Så ligger Wokr på din startskærm som en app.</p>
        <button
          type="button"
          className="primary-button install-guide__cta"
          onClick={() => void promptInstall().then((ok) => ok && onInstalled())}
        >
          Installer Wokr
        </button>
      </>
    )
  }

  return (
    <Steps>
      <li>
        Tryk på <MenuDotsIcon /> øverst til højre i Chrome.
      </li>
      <li>
        Tryk på <strong>Installer app</strong> eller <strong>Føj til startskærm</strong>.
      </li>
      <li>
        Tryk på <strong>Installer</strong> for at bekræfte.
      </li>
    </Steps>
  )
}

function DesktopSteps({ canPrompt, onInstalled }: { canPrompt: boolean; onInstalled: () => void }) {
  const link = window.location.origin
  const [copied, setCopied] = useState(false)

  return (
    <>
      <p>Wokr er lavet til at ligge på din telefon, så du altid har kalenderen ved hånden.</p>
      <Steps>
        <li>Åbn adressen herunder i telefonens browser og log ind.</li>
        <li>
          Tryk på <strong>Tilføj app</strong> i menuen, og følg guiden der.
        </li>
      </Steps>
      <div className="copy-row">
        <code className="copy-row__link">{link}</code>
        <button
          type="button"
          className="ghost-button"
          onClick={() =>
            void copyText(link).then((ok) => {
              if (ok) {
                setCopied(true)
                window.setTimeout(() => setCopied(false), 2000)
              }
            })
          }
        >
          {copied ? 'Kopieret ✓' : 'Kopiér'}
        </button>
      </div>
      {canPrompt ? (
        <p className="muted">
          Du kan også installere Wokr på denne computer.{' '}
          <button
            type="button"
            className="text-link text-button"
            onClick={() => void promptInstall().then((ok) => ok && onInstalled())}
          >
            Installer her
          </button>
        </p>
      ) : null}
    </>
  )
}

const TITLES: Record<Platform, string> = {
  ios: 'Tilføj Wokr til hjemmeskærmen',
  android: 'Installer Wokr som app',
  desktop: 'Få Wokr på din telefon',
}

/** Guide til at lægge Wokr på hjemmeskærmen – tilpasset iPhone, Android eller computer. */
export function InstallGuide({ onClose }: { onClose: () => void }) {
  const { canPrompt, standalone } = useInstallState()
  const [platform] = useState(detectPlatform)
  const [justInstalled, setJustInstalled] = useState(false)

  let body: React.ReactNode
  if (standalone || justInstalled) {
    body = (
      <p>
        Wokr er installeret ✓ Du finder den på din hjemmeskærm{platform === 'desktop' ? ' eller i dine programmer' : ''}.
      </p>
    )
  } else if (platform !== 'desktop' && isInAppBrowser()) {
    body = (
      <p>
        Du har åbnet Wokr inde i en anden app (fx Instagram). Åbn siden i{' '}
        {platform === 'ios' ? 'Safari' : 'Chrome'} via menuen <strong>Åbn i browser</strong>, og tryk
        så på Tilføj app igen.
      </p>
    )
  } else if (platform === 'ios') {
    body = <IosSteps />
  } else if (platform === 'android') {
    body = <AndroidSteps canPrompt={canPrompt} onInstalled={() => setJustInstalled(true)} />
  } else {
    body = <DesktopSteps canPrompt={canPrompt} onInstalled={() => setJustInstalled(true)} />
  }

  return (
    <Modal label={TITLES[platform]} onClose={onClose}>
      <ModalHeader title={TITLES[platform]} onClose={onClose} />
      <div className="edit-form install-guide">{body}</div>
    </Modal>
  )
}

/** Knap i menuen, der åbner guiden. Skjules, når Wokr allerede kører som app. */
export function InstallMenuButton({ className, onOpen }: { className: string; onOpen: () => void }) {
  const { standalone } = useInstallState()
  if (standalone) {
    return null
  }

  return (
    <button type="button" className={className} onClick={onOpen}>
      Tilføj app
    </button>
  )
}

/** Kort på oversigten, der foreslår at installere Wokr. Kan lukkes og kommer så ikke igen. */
export function InstallCard({ onOpen }: { onOpen: () => void }) {
  const { standalone } = useInstallState()
  const [dismissed, setDismissed] = useState(() => {
    try {
      return window.localStorage.getItem(DISMISS_KEY) === '1'
    } catch {
      return false
    }
  })

  if (standalone || dismissed) {
    return null
  }

  const platform = detectPlatform()

  return (
    <section className="panel install-card">
      <img src="/icon-192.png" alt="" className="install-card__icon" />
      <div className="install-card__text">
        <strong>{platform === 'desktop' ? 'Få Wokr på din telefon' : 'Læg Wokr på din hjemmeskærm'}</strong>
        <span className="muted">Åbn kalenderen med ét tryk – som en rigtig app.</span>
      </div>
      <div className="install-card__actions">
        <button type="button" className="primary-button" onClick={onOpen}>
          Tilføj app
        </button>
        <button
          type="button"
          className="text-link text-button install-card__dismiss"
          onClick={() => {
            setDismissed(true)
            try {
              window.localStorage.setItem(DISMISS_KEY, '1')
            } catch {
              // Huskes bare ikke.
            }
          }}
        >
          Ikke nu
        </button>
      </div>
    </section>
  )
}
