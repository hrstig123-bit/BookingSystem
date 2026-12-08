# Wokr

Forretningssystem til små virksomheder. Dette repository er et selvstændigt projekt og hænger ikke sammen med andre repos.

## Kør lokalt

```bash
git clone https://github.com/hrstig123-bit/BookingSystem.git
cd BookingSystem
npm install
```

Start serveren og appen i hver sin terminal:

```bash
npm run dev:server    # API + database på http://localhost:3001
npm run dev           # appen på http://localhost:5173/
```

Lokalt bruges en indbygget database i mappen `.data/`, så der skal ikke installeres noget. Den starter tom: åbn http://localhost:5173, tryk "Opret en konto" og opret en testvirksomhed (lokalt kræves ingen invitationskode). Slet mappen `.data/` for at starte forfra.

## Database og API

- Tabellerne står i `server/schema.sql` og oprettes automatisk, når serveren starter.
- Serveren ligger i `server/`. Alle kald til brugersiden ligger under `/api/` og kræver login.
- Datoer gemmes som `YYYY-MM-DD` og klokkeslæt som `HH:MM`.
- Hver virksomhed har sin egen række i `businesses` med et unikt `slug`. Alle andre tabeller har `business_id`, så virksomheder aldrig ser hinandens data.
- Bookingsiden for en virksomhed ligger på `/book/<slug>` (slug står i `businesses.slug` og vises under Indstillinger).
- Bookinger fra bookingsiden lægges i `appointments` med `status = 'confirmed'`: tiden er tjekket ledig, og kunden får at vide, at tiden er booket. Salonen kan stadig aflyse eller flytte dem i kalenderen.

## Railway

1. Opret et projekt på Railway fra dette GitHub-repo.
2. Tilføj en **Postgres**-database og giv appen variablen `DATABASE_URL` (Railway kan referere den automatisk).
3. Railway kører selv `npm run build` og `npm start`.
4. Sæt variablen `ADMIN_PASSWORD` til en hemmelig adgangskode. På `/admin` laver I så en **kundenøgle** til hver ny kunde. Kunden skriver nøglen, når de trykker "Opret en konto". En nøgle virker kun én gang og står bagefter under kundens Indstillinger, så I kan se, hvem der er hvem.
5. Eller opret en virksomhed direkte fra terminalen:

```bash
railway run npm run create-salon -- --salon "Virksomhedens navn" --name "Ejerens navn" --email ejer@eksempel.dk --password "mindst8tegn"
```

## Sådan arbejder vi

`main` er den stabile gren, der kan bruges.

1. Lav en ny gren fra `main` til det, du arbejder på, fx `feature/kalender` eller `fix/beskeder`.
2. Arbejd og commit på grenen. Push grenen til GitHub.
3. Åbn en pull request mod `main`.
4. Når arbejdet er tjekket og klar, merges det til `main`.

Arbejd ikke direkte på `main`.

I Cursor: File → Open Folder på den klonede `Wokr`-mappe, og tjek at du står på din egen gren.
