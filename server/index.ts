import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express, { type Request, type Response } from 'express'
import {
  SESSION_COOKIE,
  clearFailures,
  hashPassword,
  createSession,
  isLocked,
  loadAuth,
  readCookie,
  recordFailure,
  requireAuth,
  verifyPassword,
} from './auth.ts'
import { getDb } from './db.ts'
import { adminRouter, attachKey, backfillKeys, claimKey, generateKey, normalizeKey, releaseKey } from './keys.ts'
import { publicRouter } from './public.ts'
import { connectRouter } from './connect.ts'
import { notifyConnect } from './notifyConnect.ts'
import { SalonError, createSalon } from './salons.ts'
import { loadWorkspace } from './workspace.ts'
import { TERMS_UPDATED } from '../src/legal/terms.ts'

const here = path.dirname(fileURLToPath(import.meta.url))
const isProduction = process.env.NODE_ENV === 'production'
const port = Number(process.env.PORT ?? 3001)

const app = express()
app.disable('x-powered-by')
app.set('trust proxy', 1)
app.use(express.json({ limit: '100kb' }))

// ---------- Validering ----------

class BadRequest extends Error {}

const DATE = /^\d{4}-\d{2}-\d{2}$/
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const ID = /^[A-Za-z0-9_-]{1,64}$/
const STATUSES = new Set(['pending', 'confirmed', 'completed', 'cancelled', 'declined'])

function text(value: unknown, field: string, max = 500): string {
  if (typeof value !== 'string' || value.length > max) {
    throw new BadRequest(`Ugyldig ${field}`)
  }
  return value.trim()
}

function optionalText(value: unknown, field: string, max = 500): string | undefined {
  return value === undefined ? undefined : text(value, field, max)
}

function int(value: unknown, field: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw new BadRequest(`Ugyldig ${field}`)
  }
  return value
}

function matching(value: unknown, pattern: RegExp, field: string): string {
  if (typeof value !== 'string' || !pattern.test(value)) {
    throw new BadRequest(`Ugyldig ${field}`)
  }
  return value
}

function newId(value: unknown): string {
  return typeof value === 'string' && ID.test(value) ? value : randomUUID()
}

function businessOf(req: Request): string {
  return req.auth!.businessId
}

async function ensureFound(rows: unknown[], res: Response): Promise<boolean> {
  if (rows.length === 0) {
    res.status(404).json({ error: 'Findes ikke' })
    return false
  }
  return true
}

// ---------- Login ----------

function setSessionCookie(res: Response, token: string, expires: Date) {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProduction,
    expires,
    path: '/',
  })
}

app.post('/api/auth/login', async (req, res) => {
  const email = text(req.body?.email, 'e-mail', 200).toLowerCase()
  const password = text(req.body?.password, 'adgangskode', 200)

  if (isLocked(email)) {
    res.status(429).json({ error: 'For mange forsøg. Prøv igen om 15 minutter.' })
    return
  }

  const db = await getDb()
  const [user] = await db.query<{ id: string; password_hash: string }>(
    'select id, password_hash from users where email = $1',
    [email],
  )

  if (!user || !(await verifyPassword(password, user.password_hash))) {
    recordFailure(email)
    res.status(401).json({ error: 'Forkert e-mail eller adgangskode' })
    return
  }

  clearFailures(email)
  const session = await createSession(user.id)
  setSessionCookie(res, session.token, session.expires)
  res.json({ ok: true })
})

// Nye virksomheder opretter sig selv her med en kundenøgle, som I laver på /admin.
// Nøglen kan kun bruges én gang og gemmes på virksomheden. Lokalt (ikke produktion) kan man
// oprette sig uden nøgle; så laves der automatisk en.
app.get('/api/auth/signup', (_req, res) => {
  res.json({ enabled: true, codeRequired: isProduction })
})

app.post('/api/auth/signup', async (req, res) => {
  if (req.body?.acceptedTerms !== true) {
    res.status(400).json({ error: 'Sæt flueben ved vilkårene for at oprette kontoen.' })
    return
  }
  const db = await getDb()
  let key = normalizeKey(req.body?.code)

  if (key || isProduction) {
    if (!(await claimKey(db, key))) {
      res.status(403).json({ error: 'Nøglen findes ikke eller er allerede brugt.' })
      return
    }
  } else {
    key = generateKey()
    await db.query("insert into invite_keys (key, note, used_at) values ($1, 'Lokal test', now())", [key])
  }

  try {
    const result = await createSalon(db, {
      salon: text(req.body?.salon, 'virksomhedsnavn', 120),
      name: text(req.body?.name, 'navn', 120),
      email: text(req.body?.email, 'e-mail', 200),
      password: text(req.body?.password, 'adgangskode', 200),
    })
    await attachKey(db, key, result.businessId)
    await db.query('update businesses set terms_accepted_at = now(), terms_version = $1 where id = $2', [
      TERMS_UPDATED,
      result.businessId,
    ])
    const session = await createSession(result.userId)
    setSessionCookie(res, session.token, session.expires)
    res.status(201).json({ ok: true })
  } catch (error) {
    await releaseKey(db, key)
    if (error instanceof SalonError) {
      res.status(400).json({ error: error.message })
      return
    }
    throw error
  }
})

app.post('/api/auth/logout', async (req, res) => {
  const token = readCookie(req, SESSION_COOKIE)
  if (token) {
    const db = await getDb()
    await db.query('delete from sessions where token = $1', [token])
  }
  res.clearCookie(SESSION_COOKIE, { path: '/' })
  res.json({ ok: true })
})

app.get('/api/auth/me', async (req, res) => {
  const auth = await loadAuth(req)
  if (!auth) {
    res.status(401).json({ error: 'Ikke logget ind' })
    return
  }
  res.json({ email: auth.email, name: auth.name })
})

// ---------- Brugersiden (kræver login) ----------

const api = express.Router()
api.use(requireAuth)

api.get('/workspace', async (req, res) => {
  const db = await getDb()
  res.json(await loadWorkspace(db, businessOf(req)))
})

api.post('/password', async (req, res) => {
  const current = text(req.body?.current, 'adgangskode', 200)
  const next = text(req.body?.next, 'ny adgangskode', 200)
  if (next.length < 8) {
    throw new BadRequest('Den nye adgangskode skal være mindst 8 tegn.')
  }

  const db = await getDb()
  const [user] = await db.query<{ password_hash: string }>('select password_hash from users where id = $1', [
    req.auth!.userId,
  ])
  if (!user || !(await verifyPassword(current, user.password_hash))) {
    res.status(400).json({ error: 'Den nuværende adgangskode er forkert.' })
    return
  }

  await db.query('update users set password_hash = $2 where id = $1', [req.auth!.userId, await hashPassword(next)])
  res.json({ ok: true })
})

api.post('/staff', async (req, res) => {
  const db = await getDb()
  const id = newId(req.body?.id)
  await db.query(
    `insert into staff (id, business_id, name, role, sort_order)
     values ($1, $2, $3, $4, (select coalesce(max(sort_order), 0) + 1 from staff where business_id = $2))`,
    [id, businessOf(req), text(req.body?.name, 'navn', 120), text(req.body?.role ?? '', 'rolle', 120)],
  )
  res.status(201).json({ id })
})

api.patch('/staff/:id', async (req, res) => {
  const db = await getDb()
  const [current] = await db.query<Record<string, any>>('select * from staff where id = $1 and business_id = $2', [
    req.params.id,
    businessOf(req),
  ])
  if (!(await ensureFound(current ? [current] : [], res))) {
    return
  }

  const name = optionalText(req.body?.name, 'navn', 120) || current.name
  const role = optionalText(req.body?.role, 'rolle', 120) ?? current.role
  await db.query('update staff set name = $3, role = $4 where id = $1 and business_id = $2', [
    req.params.id,
    businessOf(req),
    name,
    role,
  ])
  res.json({ ok: true })
})

api.delete('/staff/:id', async (req, res) => {
  const db = await getDb()
  await db.query('delete from staff where id = $1 and business_id = $2', [req.params.id, businessOf(req)])
  res.json({ ok: true })
})

function customerFields(body: Record<string, unknown>) {
  return {
    name: optionalText(body.name, 'navn', 120),
    phone: optionalText(body.phone, 'telefon', 40),
    email: optionalText(body.email, 'e-mail', 200),
    notes: optionalText(body.notes, 'note', 2000),
    preferred_staff: optionalText(body.preferredStaff, 'medarbejder', 120),
  }
}

api.post('/customers', async (req, res) => {
  const fields = customerFields(req.body ?? {})
  if (!fields.name) {
    throw new BadRequest('Kunden skal have et navn')
  }

  const db = await getDb()
  const id = newId(req.body?.id)
  await db.query(
    `insert into customers (id, business_id, name, phone, email, notes, preferred_staff, customer_since)
     values ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      id,
      businessOf(req),
      fields.name,
      fields.phone ?? '',
      fields.email ?? '',
      fields.notes ?? '',
      fields.preferred_staff ?? '',
      optionalText(req.body?.customerSince, 'kunde siden', 40) ?? '',
    ],
  )
  res.status(201).json({ id })
})

api.patch('/customers/:id', async (req, res) => {
  const fields = Object.entries(customerFields(req.body ?? {})).filter(
    ([key, value]) => value !== undefined && !(key === 'name' && value === ''),
  )
  const db = await getDb()
  const rows = await db.query('select id from customers where id = $1 and business_id = $2', [
    req.params.id,
    businessOf(req),
  ])
  if (!(await ensureFound(rows, res))) {
    return
  }

  if (fields.length > 0) {
    const sets = fields.map(([key], index) => `${key} = $${index + 3}`).join(', ')
    await db.query(`update customers set ${sets} where id = $1 and business_id = $2`, [
      req.params.id,
      businessOf(req),
      ...fields.map(([, value]) => value),
    ])
  }
  res.json({ ok: true })
})

api.delete('/customers/:id', async (req, res) => {
  const db = await getDb()
  await db.query('delete from customers where id = $1 and business_id = $2', [req.params.id, businessOf(req)])
  res.json({ ok: true })
})

api.post('/appointments', async (req, res) => {
  const body = req.body ?? {}
  const db = await getDb()
  const customerId = matching(body.customerId, ID, 'kunde')
  const customer = await db.query('select id from customers where id = $1 and business_id = $2', [
    customerId,
    businessOf(req),
  ])
  if (customer.length === 0) {
    throw new BadRequest('Kunden findes ikke')
  }

  const status = body.status ?? 'confirmed'
  if (typeof status !== 'string' || !STATUSES.has(status)) {
    throw new BadRequest('Ugyldig status')
  }

  const id = newId(body.id)
  const serviceId = matching(body.serviceId, ID, 'ydelse')
  const staffName = text(body.staffName, 'medarbejder', 120)
  const date = matching(body.date, DATE, 'dato')
  const time = matching(body.time, TIME, 'tidspunkt')
  const notes = body.notes ? text(body.notes, 'note', 2000) : null
  await db.query(
    `insert into appointments (id, business_id, customer_id, service_id, staff_name, date, time, status, notes)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [id, businessOf(req), customerId, serviceId, staffName, date, time, status, notes],
  )

  void (async () => {
    try {
      const [detail] = await db.query<Record<string, any>>(
        `select c.name as customer_name, c.email as customer_email, c.phone as customer_phone,
                s.name as service_name
           from customers c
           left join services s on s.id = $2 and s.business_id = c.business_id
          where c.id = $1`,
        [customerId, serviceId],
      )
      await notifyConnect({
        id,
        date,
        time,
        status,
        customerName: detail?.customer_name ? String(detail.customer_name) : undefined,
        customerEmail: detail?.customer_email ? String(detail.customer_email) : undefined,
        customerPhone: detail?.customer_phone ? String(detail.customer_phone) : undefined,
        serviceName: detail?.service_name ? String(detail.service_name) : undefined,
        staffName,
        notes,
        event: 'created',
      })
    } catch (error) {
      console.error('[notifyConnect]', error)
    }
  })()

  res.status(201).json({ id })
})

api.patch('/business', async (req, res) => {
  const body = req.body ?? {}
  const fields: Record<string, unknown> = {
    name: optionalText(body.name, 'navn', 120),
    city: optionalText(body.city, 'by', 120),
    address: optionalText(body.address, 'adresse', 200),
    phone: optionalText(body.phone, 'telefon', 40),
    email: optionalText(body.email, 'e-mail', 200),
    cvr: optionalText(body.cvr, 'CVR', 20),
    website: optionalText(body.website, 'hjemmeside', 200),
    booking_interval_minutes:
      body.bookingIntervalMinutes === undefined
        ? undefined
        : int(body.bookingIntervalMinutes, 'interval', 5, 240),
    reminder_hours:
      body.reminderHours === undefined ? undefined : int(body.reminderHours, 'påmindelse', 0, 168),
  }

  if (fields.name === '') {
    delete fields.name
  }

  if (typeof body.onboarded === 'boolean') {
    const db = await getDb()
    await db.query(
      'update businesses set onboarded_at = $2 where id = $1',
      [businessOf(req), body.onboarded ? new Date().toISOString() : null],
    )
  }

  const entries = Object.entries(fields).filter(([, value]) => value !== undefined)
  if (entries.length > 0) {
    const db = await getDb()
    const sets = entries.map(([key], index) => `${key} = $${index + 2}`).join(', ')
    await db.query(`update businesses set ${sets} where id = $1`, [
      businessOf(req),
      ...entries.map(([, value]) => value),
    ])
  }
  res.json({ ok: true })
})

api.put('/opening-hours', async (req, res) => {
  const list = req.body
  if (!Array.isArray(list) || list.length !== 7) {
    throw new BadRequest('Ugyldige åbningstider')
  }

  const db = await getDb()
  for (const [index, item] of list.entries()) {
    const closed = Boolean(item?.closed)
    const open = matching(item?.open, TIME, 'åbningstid')
    const close = matching(item?.close, TIME, 'lukketid')
    await db.query(
      `insert into opening_hours (business_id, day_index, closed, open, close)
       values ($1, $2, $3, $4, $5)
       on conflict (business_id, day_index)
       do update set closed = excluded.closed, open = excluded.open, close = excluded.close`,
      [businessOf(req), index, closed, open, close],
    )
  }
  res.json({ ok: true })
})

api.post('/services', async (req, res) => {
  const db = await getDb()
  const id = newId(req.body?.id)
  await db.query(
    'insert into services (id, business_id, name, duration_minutes, price_dkk) values ($1, $2, $3, $4, $5)',
    [
      id,
      businessOf(req),
      text(req.body?.name, 'navn', 120),
      int(req.body?.durationMinutes, 'varighed', 5, 720),
      int(req.body?.priceDkk, 'pris', 0, 100000),
    ],
  )
  res.status(201).json({ id })
})

api.patch('/services/:id', async (req, res) => {
  const db = await getDb()
  const [current] = await db.query<Record<string, any>>(
    'select * from services where id = $1 and business_id = $2',
    [req.params.id, businessOf(req)],
  )
  if (!(await ensureFound(current ? [current] : [], res))) {
    return
  }

  const body = req.body ?? {}
  const name = optionalText(body.name, 'navn', 120) || current.name
  const duration =
    body.durationMinutes === undefined
      ? current.duration_minutes
      : int(body.durationMinutes, 'varighed', 5, 720)
  const price = body.priceDkk === undefined ? current.price_dkk : int(body.priceDkk, 'pris', 0, 100000)

  await db.query(
    'update services set name = $3, duration_minutes = $4, price_dkk = $5 where id = $1 and business_id = $2',
    [req.params.id, businessOf(req), name, duration, price],
  )
  res.json({ ok: true })
})

api.delete('/services/:id', async (req, res) => {
  const db = await getDb()
  await db.query('delete from services where id = $1 and business_id = $2', [
    req.params.id,
    businessOf(req),
  ])
  res.json({ ok: true })
})

api.patch('/appointments/:id', async (req, res) => {
  const db = await getDb()
  const [current] = await db.query<Record<string, any>>(
    'select * from appointments where id = $1 and business_id = $2',
    [req.params.id, businessOf(req)],
  )
  if (!(await ensureFound(current ? [current] : [], res))) {
    return
  }

  const body = req.body ?? {}
  const next = {
    date: body.date === undefined ? current.date : matching(body.date, DATE, 'dato'),
    time: body.time === undefined ? current.time : matching(body.time, TIME, 'tidspunkt'),
    service_id: body.serviceId === undefined ? current.service_id : matching(body.serviceId, ID, 'ydelse'),
    staff_name: body.staffName === undefined ? current.staff_name : text(body.staffName, 'medarbejder', 120),
    status: current.status as string,
    notes: 'notes' in body ? (body.notes == null ? null : text(body.notes, 'note', 2000) || null) : current.notes,
  }

  if (body.status !== undefined) {
    if (typeof body.status !== 'string' || !STATUSES.has(body.status)) {
      throw new BadRequest('Ugyldig status')
    }
    next.status = body.status
  }

  await db.query(
    `update appointments
        set date = $3, time = $4, service_id = $5, staff_name = $6, status = $7, notes = $8
      where id = $1 and business_id = $2`,
    [req.params.id, businessOf(req), next.date, next.time, next.service_id, next.staff_name, next.status, next.notes],
  )

  const appointmentId = String(req.params.id)
  const businessId = businessOf(req)
  void (async () => {
    try {
      const [detail] = await db.query<Record<string, any>>(
        `select c.name as customer_name, c.email as customer_email, c.phone as customer_phone,
                s.name as service_name
           from appointments a
           left join customers c on c.id = a.customer_id
           left join services s on s.id = a.service_id
          where a.id = $1 and a.business_id = $2`,
        [appointmentId, businessId],
      )
      await notifyConnect({
        id: appointmentId,
        date: String(next.date),
        time: String(next.time),
        status: next.status,
        customerName: detail?.customer_name ? String(detail.customer_name) : undefined,
        customerEmail: detail?.customer_email ? String(detail.customer_email) : undefined,
        customerPhone: detail?.customer_phone ? String(detail.customer_phone) : undefined,
        serviceName: detail?.service_name ? String(detail.service_name) : undefined,
        staffName: String(next.staff_name ?? ''),
        notes: next.notes == null ? null : String(next.notes),
        event: 'updated',
      })
    } catch (error) {
      console.error('[notifyConnect]', error)
    }
  })()

  res.json({ ok: true })
})

api.post('/time-off', async (req, res) => {
  const body = req.body ?? {}
  const start = matching(body.start, TIME, 'starttid')
  const end = matching(body.end, TIME, 'sluttid')
  if (end <= start) {
    throw new BadRequest('Sluttid skal være efter starttid')
  }

  const db = await getDb()
  const id = newId(body.id)
  await db.query(
    `insert into time_off (id, business_id, date, start_time, end_time, staff_name, note)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [
      id,
      businessOf(req),
      matching(body.date, DATE, 'dato'),
      start,
      end,
      body.staffName == null || body.staffName === '' ? null : text(body.staffName, 'medarbejder', 120),
      text(body.note ?? '', 'note', 200),
    ],
  )
  res.status(201).json({ id })
})

api.delete('/time-off/:id', async (req, res) => {
  const db = await getDb()
  await db.query('delete from time_off where id = $1 and business_id = $2', [
    req.params.id,
    businessOf(req),
  ])
  res.json({ ok: true })
})

api.patch('/conversations/:id', async (req, res) => {
  const db = await getDb()
  const body = req.body ?? {}
  const rows = await db.query('select id from conversations where id = $1 and business_id = $2', [
    req.params.id,
    businessOf(req),
  ])
  if (!(await ensureFound(rows, res))) {
    return
  }

  if (body.handledBy !== undefined) {
    if (body.handledBy !== 'ai' && body.handledBy !== 'owner') {
      throw new BadRequest('Ugyldig værdi')
    }
    await db.query('update conversations set handled_by = $2 where id = $1', [req.params.id, body.handledBy])
  }
  if (body.unread !== undefined) {
    await db.query('update conversations set unread = $2 where id = $1', [req.params.id, Boolean(body.unread)])
  }
  res.json({ ok: true })
})

api.post('/conversations/:id/messages', async (req, res) => {
  const db = await getDb()
  const body = req.body ?? {}
  const rows = await db.query('select id from conversations where id = $1 and business_id = $2', [
    req.params.id,
    businessOf(req),
  ])
  if (!(await ensureFound(rows, res))) {
    return
  }

  const author = body.author === 'ai' ? 'ai' : 'owner'
  const id = newId(body.id)
  await db.query(
    `insert into messages (id, conversation_id, sender, author, body, sent_at)
     values ($1, $2, 'business', $3, $4, $5)`,
    [id, req.params.id, author, text(body.body, 'besked', 4000), matching(body.sentAt, TIME, 'tidspunkt')],
  )
  await db.query(
    `update conversations set unread = false, handled_by = case when $2 = 'owner' then 'owner' else handled_by end
      where id = $1`,
    [req.params.id, author],
  )
  res.status(201).json({ id })
})

app.use('/api/public', publicRouter)
app.use('/api/admin', adminRouter)
app.use('/api/connect', connectRouter)
app.use('/api', api)

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Findes ikke' })
})

// ---------- Selve appen (efter `npm run build`) ----------

const distDir = path.resolve(here, '..', 'dist')
if (existsSync(distDir)) {
  app.use(express.static(distDir, { index: false, maxAge: isProduction ? '1h' : 0 }))
  app.get(/^(?!\/api\/).*/, (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'))
  })
}

app.use((error: unknown, _req: Request, res: Response, _next: express.NextFunction) => {
  if (error instanceof BadRequest) {
    res.status(400).json({ error: error.message })
    return
  }

  console.error(error)
  res.status(500).json({ error: 'Der skete en fejl på serveren' })
})

await backfillKeys(await getDb())
app.listen(port, () => {
  console.log(`[Wokr] server kører på http://localhost:${port}`)
})
