// Lægger demosalonen "MM Coiffure" ind i den lokale database, så man kan teste.
// Login: demo@wokr.dk / demo1234
//
//   npm run seed-demo
//
// Kører ikke i produktion. Køres den igen, slettes demosalonen og lægges ind på ny
// (datoerne følger altid dags dato).

import { hashPassword } from './auth.ts'
import { getDb } from './db.ts'
import {
  appointments,
  business,
  conversations,
  customers,
  messages,
  openingHours,
  services,
  staff,
  timeOff,
} from '../src/data/demo.ts'

if (process.env.NODE_ENV === 'production') {
  console.error('seed-demo må ikke køres i produktion.')
  process.exit(1)
}

const DEMO_EMAIL = 'demo@wokr.dk'
const BUSINESS_ID = 'demo-business'
const USER_ID = 'demo-user'

const db = await getDb()

await db.query('delete from businesses where id = $1', [BUSINESS_ID])
await db.query('delete from users where id = $1', [USER_ID])

await db.query('insert into users (id, email, name, password_hash) values ($1, $2, $3, $4)', [
  USER_ID,
  DEMO_EMAIL,
  'Mette Madsen',
  await hashPassword('demo1234'),
])
await db.query(
  `insert into businesses (id, slug, name, city, address, phone, email, cvr, website,
                           booking_interval_minutes, reminder_hours)
   values ($1, 'mm-coiffure', $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
  [
    BUSINESS_ID,
    business.name,
    business.city,
    business.address,
    business.phone,
    business.email,
    business.cvr,
    business.website,
    business.bookingIntervalMinutes,
    business.reminderHours,
  ],
)
await db.query("insert into business_members (business_id, user_id, role) values ($1, $2, 'owner')", [
  BUSINESS_ID,
  USER_ID,
])

for (const [index, item] of openingHours.entries()) {
  await db.query(
    'insert into opening_hours (business_id, day_index, closed, open, close) values ($1, $2, $3, $4, $5)',
    [BUSINESS_ID, index, item.closed, item.open, item.close],
  )
}

for (const [index, item] of staff.entries()) {
  await db.query('insert into staff (id, business_id, name, role, sort_order) values ($1, $2, $3, $4, $5)', [
    `demo-${item.id}`,
    BUSINESS_ID,
    item.name,
    item.role,
    index,
  ])
}

const id = (value: string) => `demo-${value}`

for (const item of services) {
  await db.query(
    'insert into services (id, business_id, name, duration_minutes, price_dkk) values ($1, $2, $3, $4, $5)',
    [id(item.id), BUSINESS_ID, item.name, item.durationMinutes, item.priceDkk],
  )
}

for (const item of customers) {
  await db.query(
    `insert into customers (id, business_id, name, phone, email, notes, preferred_staff, customer_since, last_visit)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      id(item.id),
      BUSINESS_ID,
      item.name,
      item.phone,
      item.email,
      item.notes,
      item.preferredStaff,
      item.customerSince,
      item.lastVisit,
    ],
  )
}

for (const item of appointments) {
  await db.query(
    `insert into appointments (id, business_id, customer_id, service_id, staff_name, date, time, status, notes)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      id(item.id),
      BUSINESS_ID,
      id(item.customerId),
      id(item.serviceId),
      item.staffName,
      item.date,
      item.time,
      item.status,
      item.notes ?? null,
    ],
  )
}

for (const item of timeOff) {
  await db.query(
    `insert into time_off (id, business_id, date, start_time, end_time, staff_name, note)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [id(item.id), BUSINESS_ID, item.date, item.start, item.end, item.staffName, item.note],
  )
}

for (const item of conversations) {
  await db.query(
    'insert into conversations (id, business_id, customer_id, unread, handled_by) values ($1, $2, $3, $4, $5)',
    [id(item.id), BUSINESS_ID, id(item.customerId), item.unread, item.handledBy],
  )
}

for (const [index, item] of messages.entries()) {
  await db.query(
    `insert into messages (id, conversation_id, sender, author, body, sent_at, created_at)
     values ($1, $2, $3, $4, $5, $6, now() + ($7 || ' milliseconds')::interval)`,
    [id(item.id), id(item.conversationId), item.sender, item.author, item.body, item.sentAt, String(index)],
  )
}

console.log(`Demosalonen er klar. Log ind med ${DEMO_EMAIL} / demo1234`)
process.exit(0)
