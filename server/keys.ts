// Kundenøgler: hver ny kunde (virksomhed) får sin egen nøgle, som bruges én gang til at oprette sig.
// Nøglen gemmes på virksomheden og vises under Indstillinger, så I kan se, hvem der er hvem.
// Nye nøgler laves på admin-siden (/admin), som er beskyttet af ADMIN_PASSWORD.

import { randomInt, timingSafeEqual } from 'node:crypto'
import express, { type NextFunction, type Request, type Response } from 'express'
import { getDb, type Db } from './db.ts'
import { clearFailures, hashPassword } from './auth.ts'

// Uden tegn der let forveksles (0/O, 1/I/L).
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

export function generateKey(): string {
  const part = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')
  return `WOKR-${part()}-${part()}`
}

export function normalizeKey(value: unknown): string {
  return typeof value === 'string' ? value.trim().toUpperCase() : ''
}

/** Tager nøglen i brug. Returnerer false, hvis den ikke findes eller allerede er brugt. */
export async function claimKey(db: Db, key: string): Promise<boolean> {
  if (!key) {
    return false
  }
  const rows = await db.query(
    'update invite_keys set used_at = now() where key = $1 and used_at is null returning key',
    [key],
  )
  return rows.length > 0
}

export async function releaseKey(db: Db, key: string): Promise<void> {
  await db.query('update invite_keys set used_at = null, business_id = null where key = $1', [key])
}

export async function attachKey(db: Db, key: string, businessId: string): Promise<void> {
  await db.query('update invite_keys set business_id = $2 where key = $1', [key, businessId])
  await db.query('update businesses set customer_key = $2 where id = $1', [businessId, key])
}

/** Virksomheder fra før kundenøglerne får automatisk en nøgle, så alle kan identificeres. */
export async function backfillKeys(db: Db): Promise<void> {
  const missing = await db.query<{ id: string }>('select id from businesses where customer_key is null')
  for (const business of missing) {
    const key = generateKey()
    await db.query(
      `insert into invite_keys (key, note, used_at, business_id) values ($1, 'Tildelt automatisk', now(), $2)`,
      [key, business.id],
    )
    await db.query('update businesses set customer_key = $2 where id = $1', [business.id, key])
  }
}

// ---------- Admin ----------

let adminFailures = { count: 0, until: 0 }

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  // Mellemrum/linjeskift og evt. anførselstegn omkring værdien på Railway ignoreres.
  const password = (process.env.ADMIN_PASSWORD ?? '').trim().replace(/^(["'])(.*)\1$/, '$2')
  if (!password) {
    res.status(403).json({ error: 'Admin er ikke slået til. Sæt ADMIN_PASSWORD på serveren.' })
    return
  }

  if (adminFailures.count >= 5 && adminFailures.until > Date.now()) {
    res.status(429).json({ error: 'For mange forkerte forsøg. Prøv igen om 15 minutter.' })
    return
  }

  const given = Buffer.from(String(req.headers['x-admin-password'] ?? '').trim())
  const expected = Buffer.from(password)
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    const fresh = adminFailures.until < Date.now()
    adminFailures = { count: fresh ? 1 : adminFailures.count + 1, until: Date.now() + 15 * 60 * 1000 }
    res.status(401).json({ error: 'Forkert admin-adgangskode' })
    return
  }

  adminFailures = { count: 0, until: 0 }
  next()
}

export const adminRouter = express.Router()
adminRouter.use(requireAdmin)

adminRouter.get('/keys', async (_req, res) => {
  const db = await getDb()
  const rows = await db.query<Record<string, any>>(
    `select k.key, k.note, k.created_at, k.used_at, b.name as business_name, u.email as owner_email
       from invite_keys k
       left join businesses b on b.id = k.business_id
       left join business_members m on m.business_id = b.id and m.role = 'owner'
       left join users u on u.id = m.user_id
      order by k.created_at desc`,
  )
  res.json(
    rows.map((row) => ({
      key: row.key,
      note: row.note,
      createdAt: row.created_at,
      usedAt: row.used_at,
      businessName: row.business_name ?? null,
      ownerEmail: row.owner_email ?? null,
    })),
  )
})

// Fjerner en kunde helt: virksomheden med alle data, brugere der kun hører til den, og selve nøglen.
adminRouter.delete('/keys/:key', async (req, res) => {
  const key = normalizeKey(req.params.key)
  const db = await getDb()
  const [row] = await db.query<{ business_id: string | null }>(
    'select business_id from invite_keys where key = $1',
    [key],
  )
  if (!row) {
    res.status(404).json({ error: 'Nøglen findes ikke' })
    return
  }

  if (row.business_id) {
    const owners = await db.query<{ user_id: string }>(
      'select user_id from business_members where business_id = $1',
      [row.business_id],
    )
    await db.query('delete from businesses where id = $1', [row.business_id])
    for (const owner of owners) {
      // Brugeren slettes kun, hvis den ikke også hører til en anden virksomhed.
      await db.query(
        `delete from users where id = $1
           and not exists (select 1 from business_members where user_id = $1)`,
        [owner.user_id],
      )
    }
  }

  await db.query('delete from invite_keys where key = $1', [key])
  res.json({ ok: true })
})

adminRouter.post('/keys', async (req, res) => {
  const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 200) : ''
  const db = await getDb()
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const key = generateKey()
    const rows = await db.query(
      'insert into invite_keys (key, note) values ($1, $2) on conflict (key) do nothing returning key',
      [key, note],
    )
    if (rows.length > 0) {
      res.status(201).json({ key, note })
      return
    }
  }
  res.status(500).json({ error: 'Kunne ikke lave en nøgle. Prøv igen.' })
})

// Nulstiller en brugers adgangskode, fx når en kunde har glemt sin. Alle brugerens logins logges ud.
adminRouter.post('/reset-password', async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : ''
  const password = typeof req.body?.password === 'string' ? req.body.password : ''
  if (!email || password.length < 8) {
    res.status(400).json({ error: 'Skriv e-mail og en adgangskode på mindst 8 tegn.' })
    return
  }
  const db = await getDb()
  const rows = await db.query<{ id: string }>(
    'update users set password_hash = $2 where lower(email) = $1 returning id',
    [email, await hashPassword(password)],
  )
  if (rows.length === 0) {
    res.status(404).json({ error: 'Der findes ingen bruger med den e-mail.' })
    return
  }
  await db.query('delete from sessions where user_id = $1', [rows[0].id])
  clearFailures(email)
  res.json({ ok: true })
})
