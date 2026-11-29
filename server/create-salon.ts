// Opretter en tom salon med én bruger (ejeren), som kan logge ind.
//
//   npm run create-salon -- --salon "Mettes Salon" --name "Mette" --email mette@eksempel.dk --password "hemmelig123"
//
// På Railway køres den samme kommando med DATABASE_URL sat (fx via `railway run`).

import { parseArgs } from 'node:util'
import { getDb } from './db.ts'
import { SalonError, createSalon } from './salons.ts'

const { values } = parseArgs({
  options: {
    salon: { type: 'string' },
    name: { type: 'string' },
    email: { type: 'string' },
    password: { type: 'string' },
  },
})

if (!values.salon || !values.name || !values.email || !values.password) {
  console.error('Brug: npm run create-salon -- --salon "Navn" --name "Ejer" --email x@y.dk --password "..."')
  process.exit(1)
}

try {
  const db = await getDb()
  const result = await createSalon(db, {
    salon: values.salon,
    name: values.name,
    email: values.email,
    password: values.password,
  })
  console.log(`Salonen "${values.salon}" er oprettet (bookingside: /book/${result.slug}).`)
  console.log(`${values.name} kan logge ind med ${values.email.trim().toLowerCase()}.`)
  process.exit(0)
} catch (error) {
  console.error(error instanceof SalonError ? error.message : error)
  process.exit(1)
}
