import { useState } from 'react'
import { useWorkspace } from '../store/WorkspaceProvider'
import { copyText } from '../lib/clipboard'

export function useBookingLink(): string {
  const { data } = useWorkspace()
  return `${window.location.origin}/book/${data.business.slug}`
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)

  return (
    <button
      type="button"
      className="ghost-button"
      onClick={() => {
        void copyText(text).then((ok) => {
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
  )
}

/** Virksomhedens link til bookingsiden med en kopiér-knap – til Instagram-bio og hjemmeside. */
export function BookingLinkPanel() {
  const link = useBookingLink()

  return (
    <section className="panel">
      <div className="panel__header">
        <h2>Din bookingside</h2>
        <a href={link} target="_blank" rel="noreferrer" className="text-link">
          Åbn
        </a>
      </div>
      <div className="edit-form">
        <p className="muted">
          Sæt linket i din Instagram-bio eller bag en “Book tid”-knap på din hjemmeside. Nye
          bookinger dukker op i kalenderen, hvor du godkender dem.
        </p>
        <div className="copy-row">
          <code className="copy-row__link">{link}</code>
          <CopyButton text={link} />
        </div>
      </div>
    </section>
  )
}
