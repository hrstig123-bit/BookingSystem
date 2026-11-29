import type { Db } from './db.ts'

export const DAY_NAMES = ['Mandag', 'Tirsdag', 'Onsdag', 'Torsdag', 'Fredag', 'Lørdag', 'Søndag']

type R = Record<string, any>

/** Henter alt, som brugersiden skal bruge, i samme form som frontendens WorkspaceData. */
export async function loadWorkspace(db: Db, businessId: string) {
  const [business] = await db.query<R>('select * from businesses where id = $1', [businessId])
  const [hours, staff, services, customers, appointments, timeOff, conversations, messages] =
    await Promise.all([
      db.query<R>('select * from opening_hours where business_id = $1 order by day_index', [businessId]),
      db.query<R>('select * from staff where business_id = $1 order by sort_order, name', [businessId]),
      db.query<R>('select * from services where business_id = $1 order by created_at, name', [businessId]),
      db.query<R>('select * from customers where business_id = $1 order by name', [businessId]),
      db.query<R>('select * from appointments where business_id = $1 order by date, time', [businessId]),
      db.query<R>('select * from time_off where business_id = $1 order by date, start_time', [businessId]),
      db.query<R>('select * from conversations where business_id = $1', [businessId]),
      db.query<R>(
        `select m.* from messages m
           join conversations c on c.id = m.conversation_id
          where c.business_id = $1
          order by m.created_at`,
        [businessId],
      ),
    ])

  const hoursByDay = new Map(hours.map((row) => [Number(row.day_index), row]))

  return {
    business: {
      slug: business.slug,
      customerKey: business.customer_key ?? '',
      onboarded: Boolean(business.onboarded_at),
      name: business.name,
      city: business.city,
      address: business.address,
      phone: business.phone,
      email: business.email,
      cvr: business.cvr,
      website: business.website,
      bookingIntervalMinutes: Number(business.booking_interval_minutes),
      reminderHours: Number(business.reminder_hours),
    },
    openingHours: DAY_NAMES.map((day, index) => {
      const row = hoursByDay.get(index)
      return {
        day,
        closed: row ? Boolean(row.closed) : index === 6,
        open: row?.open ?? '09:00',
        close: row?.close ?? '17:00',
      }
    }),
    staff: staff.map((row) => ({ id: row.id, name: row.name, role: row.role })),
    services: services.map((row) => ({
      id: row.id,
      name: row.name,
      durationMinutes: Number(row.duration_minutes),
      priceDkk: Number(row.price_dkk),
    })),
    customers: customers.map((row) => ({
      id: row.id,
      name: row.name,
      phone: row.phone,
      email: row.email,
      lastVisit: row.last_visit,
      customerSince: row.customer_since,
      preferredStaff: row.preferred_staff,
      notes: row.notes,
    })),
    appointments: appointments.map((row) => ({
      id: row.id,
      customerId: row.customer_id,
      serviceId: row.service_id,
      staffName: row.staff_name,
      date: row.date,
      time: row.time,
      status: row.status,
      ...(row.notes ? { notes: row.notes } : {}),
    })),
    timeOff: timeOff.map((row) => ({
      id: row.id,
      date: row.date,
      start: row.start_time,
      end: row.end_time,
      staffName: row.staff_name ?? null,
      note: row.note,
    })),
    conversations: conversations.map((row) => ({
      id: row.id,
      customerId: row.customer_id,
      unread: Boolean(row.unread),
      handledBy: row.handled_by,
    })),
    messages: messages.map((row) => ({
      id: row.id,
      conversationId: row.conversation_id,
      sender: row.sender,
      author: row.author,
      body: row.body,
      sentAt: row.sent_at,
    })),
  }
}
