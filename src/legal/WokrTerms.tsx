import type { ReactNode } from 'react'

/**
 * Wokrs egne dokumenter til virksomhederne, der bruger Wokr:
 * vilkår, privatlivspolitik (for virksomhedens egne oplysninger) og databehandleraftale
 * (for de oplysninger om virksomhedens kunder, som Wokr opbevarer).
 *
 * Udfyld WOKR_OWNER, når firmaoplysningerne er klar. Teksten er et udgangspunkt, ikke juridisk
 * rådgivning – lad en advokat læse den igennem, før der tages betaling.
 */
export const WOKR_OWNER = {
  name: 'Wokr',
  cvr: '',
  email: 'contact@motivelab.dk',
}

export const TERMS_UPDATED = '9. december 2026'

const contactLine = [
  WOKR_OWNER.name,
  WOKR_OWNER.cvr && `CVR ${WOKR_OWNER.cvr}`,
  WOKR_OWNER.email,
]
  .filter(Boolean)
  .join(' · ')

function Doc({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="legal-doc">
      <summary>{title}</summary>
      <div className="legal-doc__body">{children}</div>
    </details>
  )
}

export function WokrTermsDocs() {
  return (
    <div className="legal-docs">
      <Doc title="Vilkår for brug af Wokr">
        <p>
          Wokr leveres af {contactLine}. Ved at oprette en konto og bruge Wokr accepterer
          virksomheden disse vilkår.
        </p>
        <h3>Tjenesten</h3>
        <p>
          Wokr er et bookingsystem med kalender, kundekartotek og en offentlig bookingside. Vi gør
          vores bedste for, at Wokr altid virker, men kan ikke garantere, at tjenesten er uden fejl
          eller nedetid.
        </p>
        <h3>Din konto</h3>
        <p>
          Du er ansvarlig for at holde din adgangskode hemmelig og for det, der sker på din konto. Du
          må ikke bruge Wokr til ulovlige formål eller til at sende spam.
        </p>
        <h3>Dine data</h3>
        <p>
          Dine og dine kunders data tilhører din virksomhed. Vi bruger dem kun til at levere Wokr, som
          beskrevet i privatlivspolitikken og databehandleraftalen nedenfor.
        </p>
        <h3>Ansvar</h3>
        <p>
          Wokr er ikke ansvarlig for indirekte tab, fx tabt omsætning på grund af nedetid eller fejl
          i bookinger. Vores samlede ansvar er begrænset til det beløb, du har betalt for Wokr de
          seneste 12 måneder.
        </p>
        <h3>Opsigelse og ændringer</h3>
        <p>
          Du kan til enhver tid stoppe med at bruge Wokr og bede os slette din konto. Vi kan ændre
          vilkårene; væsentlige ændringer får du besked om, før de træder i kraft.
        </p>
        <p className="muted">Senest opdateret {TERMS_UPDATED}.</p>
      </Doc>

      <Doc title="Wokrs privatlivspolitik for virksomheder">
        <p>
          Her beskriver vi, hvordan Wokr behandler oplysninger om dig som bruger af Wokr – fx
          virksomhedens ejer og medarbejdere. Wokr er dataansvarlig for disse oplysninger. Kontakt:{' '}
          <a href={`mailto:${WOKR_OWNER.email}`}>{WOKR_OWNER.email}</a>.
        </p>
        <h3>Hvad vi gemmer</h3>
        <p>
          Dit navn, din e-mail, en krypteret udgave af din adgangskode, virksomhedens oplysninger
          (navn, adresse, telefon, CVR, hjemmeside) og en login-cookie, så du forbliver logget ind.
        </p>
        <h3>Hvorfor</h3>
        <p>
          For at kunne give dig adgang til Wokr og levere tjenesten. Retsgrundlaget er vores aftale
          med dig (databeskyttelsesforordningens artikel 6, stk. 1, litra b).
        </p>
        <h3>Hvem får adgang</h3>
        <p>
          Vi sælger ikke dine oplysninger og bruger dem ikke til markedsføring fra andre. Data
          opbevares hos vores hostingudbyder Railway på servere i EU (Amsterdam, Holland).
        </p>
        <h3>Cookies</h3>
        <p>Wokr bruger kun en nødvendig login-cookie. Vi bruger ingen sporings- eller reklamecookies.</p>
        <h3>Hvor længe</h3>
        <p>Så længe du har en konto. Beder du os slette den, sletter vi dine oplysninger.</p>
        <h3>Dine rettigheder</h3>
        <p>
          Du kan få indsigt i, rette eller slette dine oplysninger og gøre indsigelse mod
          behandlingen. Skriv til os på{' '}
          <a href={`mailto:${WOKR_OWNER.email}`}>{WOKR_OWNER.email}</a>. Du kan klage til
          Datatilsynet på{' '}
          <a href="https://www.datatilsynet.dk" target="_blank" rel="noreferrer">
            datatilsynet.dk
          </a>
          .
        </p>
        <p className="muted">Senest opdateret {TERMS_UPDATED}.</p>
      </Doc>

      <Doc title="Databehandleraftale">
        <p>
          Denne aftale gælder mellem virksomheden (dataansvarlig) og {contactLine} (databehandler).
          Den dækker de personoplysninger om virksomhedens kunder, som Wokr opbevarer, fx når de
          booker en tid.
        </p>
        <h3>Hvad Wokr behandler</h3>
        <p>
          Kundernes navn, telefonnummer, e-mail, noter og bookinger. Formålet er udelukkende at
          levere bookingsystemet til virksomheden.
        </p>
        <h3>Wokrs forpligtelser</h3>
        <ul>
          <li>Wokr behandler kun oplysningerne efter virksomhedens instruks, dvs. som Wokr er bygget.</li>
          <li>Wokr bruger ikke oplysningerne til egne formål og videregiver dem ikke.</li>
          <li>De, der har adgang til oplysningerne hos Wokr, har tavshedspligt.</li>
          <li>
            Wokr beskytter oplysningerne med krypteret forbindelse (HTTPS), krypterede adgangskoder og
            adgangskontrol, så hver virksomhed kun kan se sine egne data.
          </li>
          <li>Wokr hjælper virksomheden, hvis en kunde vil bruge sine rettigheder, fx indsigt eller sletning.</li>
          <li>Wokr giver besked uden unødig forsinkelse, hvis der sker et brud på sikkerheden.</li>
        </ul>
        <h3>Underdatabehandlere</h3>
        <p>
          Wokr bruger Railway Corp. til hosting. Data ligger på servere i EU (Amsterdam, Holland).
          Virksomheden får besked, hvis vi skifter eller tilføjer underdatabehandlere.
        </p>
        <h3>Når aftalen ophører</h3>
        <p>
          Stopper virksomheden med at bruge Wokr, sletter vi kundernes oplysninger, medmindre
          virksomheden først vil have en kopi.
        </p>
        <p className="muted">Senest opdateret {TERMS_UPDATED}.</p>
      </Doc>
    </div>
  )
}
