import { randomUUID } from 'node:crypto'
import { hashPassword } from './auth.ts'
import type { Db } from './db.ts'

export class SalonError extends Error {}

export function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/æ/g, 'ae')
      .replace(/ø/g, 'oe')
      .replace(/å/g, 'aa')
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'salon'
  )
}

async function uniqueSlug(db: Db, base: string): Promise<string> {
  const rows = await db.query<{ slug: string }>(
    "select slug from businesses where slug = $1 or slug like $1 || '-%'",
    [base],
  )
  const taken = new Set(rows.map((row) => row.slug))
  if (!taken.has(base)) {
    return base
  }

  let index = 2
  while (taken.has(`${base}-${index}`)) {
    index += 1
  }
  return `${base}-${index}`
}

/**
 * Opretter en ny, tom salon med én ejer, der kan logge ind.
 * Salonen får standard-åbningstider og ejeren som eneste medarbejder – resten tilføjer ejeren selv.
 */
export async function createSalon(
  db: Db,
  input: { salon: string; name: string; email: string; password: string },
): Promise<{ userId: string; businessId: string; slug: string }> {
  const salon = input.salon.trim()
  const name = input.name.trim()
  const email = input.email.trim().toLowerCase()

  if (!salon || !name || !email) {
    throw new SalonError('Udfyld virksomhedens navn, dit navn og din e-mail.')
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new SalonError('E-mailen ser forkert ud.')
  }

  if (input.password.length < 8) {
    throw new SalonError('Adgangskoden skal være mindst 8 tegn.')
  }

  const existing = await db.query('select id from users where email = $1', [email])
  if (existing.length > 0) {
    throw new SalonError('Der findes allerede en bruger med den e-mail.')
  }

  const userId = randomUUID()
  const businessId = randomUUID()
  const slug = await uniqueSlug(db, slugify(salon))

  await db.query('insert into users (id, email, name, password_hash) values ($1, $2, $3, $4)', [
    userId,
    email,
    name,
    await hashPassword(input.password),
  ])
  await db.query('insert into businesses (id, slug, name, email) values ($1, $2, $3, $4)', [
    businessId,
    slug,
    salon,
    email,
  ])
  await db.query("insert into business_members (business_id, user_id, role) values ($1, $2, 'owner')", [
    businessId,
    userId,
  ])

  const defaultHours: [boolean, string, string][] = [
    [false, '09:00', '17:00'],
    [false, '09:00', '17:00'],
    [false, '09:00', '17:00'],
    [false, '09:00', '17:00'],
    [false, '09:00', '17:00'],
    [false, '09:00', '14:00'],
    [true, '09:00', '17:00'],
  ]

  for (const [index, [closed, open, close]] of defaultHours.entries()) {
    await db.query(
      'insert into opening_hours (business_id, day_index, closed, open, close) values ($1, $2, $3, $4, $5)',
      [businessId, index, closed, open, close],
    )
  }

  await db.query('insert into staff (id, business_id, name, role) values ($1, $2, $3, $4)', [
    randomUUID(),
    businessId,
    name,
    'Indehaver',
  ])

  return { userId, businessId, slug }
}
