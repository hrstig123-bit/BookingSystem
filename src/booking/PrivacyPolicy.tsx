import { useEffect } from 'react'
import type { BookingBusiness } from './types'

/**
 * Privatlivspolitik for kunder, der booker hos en virksomhed.
 * Virksomheden er dataansvarlig; Wokr opbevarer data for den som databehandler.
 * Teksten beskriver, hvad systemet faktisk gemmer – ret den, hvis det ændrer sig.
 */
export function PrivacyPolicy({ business }: { business: BookingBusiness }) {
  const contact = [business.address, business.phone && `tlf. ${business.phone}`, business.email]
    .filter(Boolean)
    .join(' · ')

  return (
    <div className="bk-policy">
      <h2 className="bk-heading">Privatlivspolitik for booking hos {business.name}</h2>

      <h3>Hvem er ansvarlig for dine oplysninger?</h3>
      <p>
        {business.name} er dataansvarlig for de oplysninger, du giver, når du booker en tid.
        {contact ? ` Kontakt: ${contact}.` : ''}
      </p>

      <h3>Hvilke oplysninger gemmer vi?</h3>
      <p>
        Dit navn, dit telefonnummer og/eller din e-mail, din eventuelle bemærkning og hvilke tider du har
        booket hos os.
      </p>

      <h3>Hvorfor gemmer vi dem?</h3>
      <p>
        For at kunne håndtere din booking, kontakte dig om den – fx hvis tiden skal ændres – og holde styr
        på dine aftaler hos os. Retsgrundlaget er, at oplysningerne er nødvendige for at indgå og opfylde
        aftalen om din booking (databeskyttelsesforordningens artikel 6, stk. 1, litra b).
      </p>

      <h3>Hvem får adgang til dem?</h3>
      <p>
        Vi sælger ikke dine oplysninger og bruger dem ikke til markedsføring. Bookingsystemet Wokr
        opbevarer oplysningerne for os som databehandler på servere i EU (Amsterdam, Holland).
      </p>

      <h3>Hvor længe gemmer vi dem?</h3>
      <p>
        Så længe du er kunde hos os. Når oplysningerne ikke længere er nødvendige, sletter vi dem.
      </p>

      <h3>Dine rettigheder</h3>
      <p>
        Du har ret til at få indsigt i de oplysninger, vi har om dig, og til at få dem rettet eller slettet.
        Du kan også gøre indsigelse mod eller bede om begrænsning af behandlingen. Kontakt {business.name},
        hvis du vil bruge dine rettigheder. Du kan klage til Datatilsynet på{' '}
        <a href="https://www.datatilsynet.dk" target="_blank" rel="noreferrer">
          datatilsynet.dk
        </a>
        .
      </p>
    </div>
  )
}

/** Privatlivspolitikken i et vindue over bookingsiden. */
export function PrivacyPolicyModal({
  business,
  onClose,
}: {
  business: BookingBusiness
  onClose: () => void
}) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="bk-modal" onClick={onClose}>
      <div
        className="bk-card bk-modal__card"
        role="dialog"
        aria-modal="true"
        aria-label="Privatlivspolitik"
        onClick={(event) => event.stopPropagation()}
      >
        <PrivacyPolicy business={business} />
        <button type="button" className="bk-submit" onClick={onClose}>
          Luk
        </button>
      </div>
    </div>
  )
}
