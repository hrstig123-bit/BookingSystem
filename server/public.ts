// Offentlige kald til bookingsiden (/book/:slug). Kræver ikke login.
// Formen følger src/booking/types.ts, som bookingsiden er bygget efter.

import { randomUUID } from 'node:crypto'
import express, { type Request, type Response } from 'express'
import { computeSlots, type BusyBlock } from '../src/booking/slots.ts'
import type { BookingBusiness, BookingConfirmation, BookingSlot } from '../src/booking/types.ts'
import { tidyName } from '../src/lib/names.ts'
import { getDb, type Db } from './db.ts'
import { notifyConnect } from './notifyConnect.ts'

const DATE = /^\d{4}-\d{2}-\d{2}$/
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const SALON_TIME_ZONE = 'Europe/Copenhagen'
/** Kunder kan tidligst booke så mange minutter ude i fremtiden. */
const MIN_NOTICE_MINUTES = 30
/** Og højst så mange dage frem. */
const MAX_DAYS_AHEAD = 120

type R = Record<string, any>

function fail(res: Response, status: number, message: string) {
  res.status(status).json({ message })
}

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? ''
}

/** Dato og minutter efter midnat lige nu i salonens tidszone. */
function salonNow(): { date: string; minutes: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: SALON_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(new Date())
      .map((part) => [part.type, part.value]),
  )
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  }
}

function addDaysIso(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

async function loadBusiness(db: Db, slug: string): Promise<{ id: string; public: BookingBusiness } | null> {
  const [business] = await db.query<R>('select * from businesses where slug = $1', [slug])
  if (!business) {
    return null
  }

  const [hours, services, staff] = await Promise.all([
    db.query<R>('select * from opening_hours where business_id = $1 order by day_index', [business.id]),
    db.query<R>('select * from services where business_id = $1 order by created_at, name', [business.id]),
    db.query<R>('select * from staff where business_id = $1 order by sort_order, name', [business.id]),
  ])

  return {
    id: business.id,
    public: {
      slug: business.slug,
      name: business.name,
      address: [business.address, business.city].filter(Boolean).join(', '),
      phone: business.phone,
      email: business.email,
      bookingIntervalMinutes: Number(business.booking_interval_minutes) || 15,
      openingHours: hours.map((row) => ({
        dayOfWeek: Number(row.day_index),
        isOpen: !row.closed,
        open: row.open,
        close: row.close,
      })),
      services: services.map((row) => ({
        id: row.id,
        name: row.name,
        durationMinutes: Number(row.duration_minutes),
        price: Number(row.price_dkk),
      })),
      employees: staff.map((row) => ({ id: row.id, name: row.name, role: row.role || undefined })),
    },
  }
}

/** Ledige tider for en ydelse på en dato – tager højde for aftaler (også dem der afventer) og fri. */
async function findSlots(
  db: Db,
  businessId: string,
  business: BookingBusiness,
  query: { serviceId: string; employeeId: string | null; date: string },
): Promise<BookingSlot[] | null> {
  const service = business.services.find((item) => item.id === query.serviceId)
  if (!service) {
    return null
  }

  const employees = query.employeeId
    ? business.employees.filter((item) => item.id === query.employeeId)
    : business.employees
  if (employees.length === 0) {
    return query.employeeId ? null : []
  }

  const now = salonNow()
  if (query.date < now.date || query.date > addDaysIso(now.date, MAX_DAYS_AHEAD)) {
    return []
  }

  const [appointments, timeOff] = await Promise.all([
    db.query<R>(
      `select staff_name, service_id, time from appointments
        where business_id = $1 and date = $2 and status in ('pending', 'confirmed', 'completed')`,
      [businessId, query.date],
    ),
    db.query<R>('select staff_name, start_time, end_time from time_off where business_id = $1 and date = $2', [
      businessId,
      query.date,
    ]),
  ])

  const idsByFirstName = new Map<string, string[]>()
  for (const employee of business.employees) {
    const key = firstName(employee.name).toLowerCase()
    idsByFirstName.set(key, [...(idsByFirstName.get(key) ?? []), employee.id])
  }
  const idsFor = (staffName: string | null) =>
    staffName === null
      ? business.employees.map((employee) => employee.id)
      : (idsByFirstName.get(firstName(staffName).toLowerCase()) ?? [])

  const busy: BusyBlock[] = []
  for (const row of appointments) {
    const duration = business.services.find((item) => item.id === row.service_id)?.durationMinutes ?? 60
    const [hours, minutes] = String(row.time).split(':').map(Number)
    const start = hours * 60 + minutes
    for (const employeeId of idsFor(row.staff_name)) {
      busy.push({ employeeId, start, end: start + duration })
    }
  }
  for (const row of timeOff) {
    const [sh, sm] = String(row.start_time).split(':').map(Number)
    const [eh, em] = String(row.end_time).split(':').map(Number)
    for (const employeeId of idsFor(row.staff_name ?? null)) {
      busy.push({ employeeId, start: sh * 60 + sm, end: eh * 60 + em })
    }
  }

  return computeSlots({
    business,
    date: query.date,
    durationMinutes: service.durationMinutes,
    employeeIds: employees.map((employee) => employee.id),
    busy,
    earliestStart: query.date === now.date ? now.minutes + MIN_NOTICE_MINUTES : 0,
  })
}

/** De sidste 8 cifre, så "+45 20 30 40 50" og "20304050" er det samme nummer. */
function phoneKey(phone: string): string {
  return phone.replace(/\D/g, '').slice(-8)
}

function cleanText(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

export const publicRouter = express.Router()

// En simpel bremse mod spam: højst 10 bookinger i timen fra samme IP-adresse.
const bookingsByIp = new Map<string, number[]>()
function tooManyBookings(req: Request): boolean {
  const key = req.ip ?? 'ukendt'
  const hourAgo = Date.now() - 60 * 60 * 1000
  const recent = (bookingsByIp.get(key) ?? []).filter((time) => time > hourAgo)
  recent.push(Date.now())
  bookingsByIp.set(key, recent)
  return recent.length > 10
}

publicRouter.get('/businesses/:slug', async (req, res) => {
  const db = await getDb()
  const found = await loadBusiness(db, req.params.slug)
  if (!found) {
    fail(res, 404, 'Vi kunne ikke finde denne virksomhed.')
    return
  }
  res.json(found.public)
})

publicRouter.get('/businesses/:slug/slots', async (req, res) => {
  const serviceId = typeof req.query.serviceId === 'string' ? req.query.serviceId : ''
  const employeeId = typeof req.query.employeeId === 'string' && req.query.employeeId ? req.query.employeeId : null
  const date = typeof req.query.date === 'string' ? req.query.date : ''
  if (!serviceId || !DATE.test(date)) {
    fail(res, 400, 'Vælg en ydelse og en dato.')
    return
  }

  const db = await getDb()
  const found = await loadBusiness(db, req.params.slug)
  if (!found) {
    fail(res, 404, 'Vi kunne ikke finde denne virksomhed.')
    return
  }

  const slots = await findSlots(db, found.id, found.public, { serviceId, employeeId, date })
  if (!slots) {
    fail(res, 400, 'Ukendt ydelse eller medarbejder.')
    return
  }
  res.json(slots)
})

// Bookinger behandles én ad gangen, så to kunder ikke kan få samme tid.
let bookingQueue: Promise<unknown> = Promise.resolve()

publicRouter.post('/businesses/:slug/bookings', async (req, res) => {
  const body = req.body ?? {}
  const serviceId = cleanText(body.serviceId, 64)
  const employeeId = cleanText(body.employeeId, 64) || null
  const date = cleanText(body.date, 10)
  const time = cleanText(body.time, 5)
  const first = cleanText(body.firstName, 60)
  const last = cleanText(body.lastName, 60)
  const phone = cleanText(body.phone, 30)
  const email = cleanText(body.email, 200)
  const notes = cleanText(body.notes, 1000)

  if (!serviceId || !DATE.test(date) || !TIME.test(time)) {
    fail(res, 400, 'Vælg ydelse, dato og tid.')
    return
  }
  if (!first) {
    fail(res, 400, 'Skriv dit navn.')
    return
  }
  const acceptedPrivacy = body.acceptedPrivacy === true
  if (!phone && !email) {
    fail(res, 400, 'Skriv mindst ét af dem: telefonnummer eller mailadresse.')
    return
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    fail(res, 400, 'E-mailen ser forkert ud.')
    return
  }
  if (tooManyBookings(req)) {
    fail(res, 429, 'Du har lavet mange bookinger på kort tid. Prøv igen senere.')
    return
  }

  const run = async (): Promise<void> => {
    const db = await getDb()
    const found = await loadBusiness(db, req.params.slug)
    if (!found) {
      fail(res, 404, 'Vi kunne ikke finde denne virksomhed.')
      return
    }

    const slots = await findSlots(db, found.id, found.public, { serviceId, employeeId, date })
    if (!slots) {
      fail(res, 400, 'Ukendt ydelse eller medarbejder.')
      return
    }

    const slot = slots.find((item) => item.time === time)
    const chosenId = employeeId ?? slot?.employeeIds[0]
    if (!slot || !chosenId || !slot.employeeIds.includes(chosenId)) {
      fail(res, 409, 'Tiden er desværre lige blevet taget. Vælg en anden.')
      return
    }

    const employee = found.public.employees.find((item) => item.id === chosenId)!
    const service = found.public.services.find((item) => item.id === serviceId)!
    const fullName = tidyName([first, last].filter(Boolean).join(' '))

    // Kender salonen allerede kunden (samme telefonnummer eller mail), bruges den eksisterende kunde.
    const normalizedPhone = phoneKey(phone)
    const existing = await db.query<R>(
      `select id, privacy_accepted_at from customers
        where business_id = $1
          and (($2 <> '' and right(regexp_replace(phone, '\\D', '', 'g'), 8) = $2)
            or ($3 <> '' and lower(email) = lower($3)))
        limit 1`,
      [found.id, normalizedPhone, email],
    )

    // Privatlivspolitikken accepteres første gang; en kendt kunde, der har accepteret før, skal ikke igen.
    if (!acceptedPrivacy && !existing[0]?.privacy_accepted_at) {
      fail(res, 428, `Første gang du booker hos ${found.public.name}, skal du acceptere privatlivspolitikken.`)
      return
    }

    let customerId = existing[0]?.id as string | undefined
    if (!customerId) {
      customerId = randomUUID()
      const since = new Intl.DateTimeFormat('da-DK', {
        month: 'long',
        year: 'numeric',
        timeZone: SALON_TIME_ZONE,
      }).format(new Date())
      await db.query(
        `insert into customers (id, business_id, name, phone, email, customer_since, privacy_accepted_at)
         values ($1, $2, $3, $4, $5, $6, now())`,
        [customerId, found.id, fullName, phone, email, since],
      )
    } else {
      await db.query(
        `update customers set privacy_accepted_at = now() where id = $1 and privacy_accepted_at is null`,
        [customerId],
      )
      if (email) {
        await db.query(`update customers set email = $2 where id = $1 and email = ''`, [customerId, email])
      }
      if (phone) {
        await db.query(`update customers set phone = $2 where id = $1 and phone = ''`, [customerId, phone])
      }
    }

    // Tiden er netop tjekket ledig, så bookingen godkendes med det samme.
    // Kunden får ingen besked, hvis den senere afvises, så den skal ikke afvente godkendelse.
    const id = randomUUID()
    await db.query(
      `insert into appointments
         (id, business_id, customer_id, service_id, staff_name, date, time, status, notes, privacy_accepted_at)
       values ($1, $2, $3, $4, $5, $6, $7, 'confirmed', $8,
               (select privacy_accepted_at from customers where id = $3))`,
      [id, found.id, customerId, serviceId, firstName(employee.name), date, time, notes || 'Booket online.'],
    )

    void notifyConnect({
      id,
      date,
      time,
      status: 'confirmed',
      customerName: fullName,
      customerEmail: email,
      customerPhone: phone,
      serviceName: service.name,
      staffName: firstName(employee.name),
      notes: notes || 'Booket online.',
      event: 'created',
    })

    const confirmation: BookingConfirmation = {
      id,
      date,
      time,
      serviceName: service.name,
      employeeName: employee.name,
      durationMinutes: service.durationMinutes,
      price: service.price,
    }
    res.status(201).json(confirmation)
  }

  const job = bookingQueue.then(run)
  bookingQueue = job.catch(() => undefined)
  await job
})
