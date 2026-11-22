# Wokr

Forretningssystem til små virksomheder. Dette repository er et selvstændigt projekt og hænger ikke sammen med andre repos.

## Kør lokalt

```bash
git clone https://github.com/hrstig123-bit/BookingSystem.git
cd BookingSystem
npm install
```

Kopiér `.env.example` til `.env.local` og udfyld Supabase-værdierne. Commit aldrig `.env.local`.

```bash
npm run dev
```

Appen kører på http://localhost:5173/

## Sådan arbejder vi

`main` er den stabile gren, der kan bruges.

1. Lav en ny gren fra `main` til det, du arbejder på, fx `feature/kalender` eller `fix/beskeder`.
2. Arbejd og commit på grenen. Push grenen til GitHub.
3. Åbn en pull request mod `main`.
4. Når arbejdet er tjekket og klar, merges det til `main`.

Arbejd ikke direkte på `main`.

I Cursor: File → Open Folder på den klonede `Wokr`-mappe, og tjek at du står på din egen gren.
