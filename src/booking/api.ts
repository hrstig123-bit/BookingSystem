// Booking-sidens eneste forbindelse til omverdenen.
//
// Siden taler med serveren (server/public.ts) via disse endpoints:
//   GET  {API}/public/businesses/:slug                      -> BookingBusiness
//   GET  {API}/public/businesses/:slug/slots?serviceId&employeeId&date -> BookingSlot[]
//   POST {API}/public/businesses/:slug/bookings  (BookingRequest)       -> BookingConfirmation
//        409 = tiden er taget, 404 = ukendt virksomhed, 400 = ugyldige data
//
// Med VITE_API_URL=demo bruges demodata (MM Coiffure på /book/mm-coiffure) uden server.

import * as demo from '../data/demo'
import { addMinutesToTime, timeToMinutes, toIsoDate } from '../lib/dates'
import { firstName } from '../lib/names'
import { computeSlots, type BusyBlock } from './slots'
import {
  BookingError,
  type BookingBusiness,
  type BookingConfirmation,
  type BookingRequest,
  type BookingSlot,
  type SlotQuery,
} from './types'

// Normalt kører bookingsiden på samme server som brugersiden, så kaldene går til /api.
// VITE_API_URL=demo bruger demodata uden server.
const configuredUrl = import.meta.env.VITE_API_URL?.trim().replace(/\/$/, '')
const API_URL = configuredUrl && configuredUrl !== 'demo' ? configuredUrl : '/api'

export const usingDemoData = configuredUrl === 'demo'

// ---------------------------------------------------------------------------
// Railway-backend
// ---------------------------------------------------------------------------

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init?.headers },
    })
  } catch {
    throw new BookingError('network', 'Kunne ikke få forbindelse. Tjek din internetforbindelse.')
  }

  if (response.ok) {
    return (await response.json()) as T
  }

  const body = (await response.json().catch(() => ({}))) as { message?: string }
  if (response.status === 404) {
    throw new BookingError('not_found', body.message ?? 'Siden findes ikke.')
  }
  if (response.status === 409) {
    throw new BookingError('slot_taken', body.message ?? 'Tiden er desværre lige blevet taget.')
  }
  if (response.status === 400) {
    throw new BookingError('invalid', body.message ?? 'Nogle oplysninger er ugyldige.')
  }
  throw new BookingError('network', body.message ?? 'Noget gik galt. Prøv igen.')
}

const remoteApi = {
  getBusiness(slug: string) {
    return request<BookingBusiness>(`/public/businesses/${encodeURIComponent(slug)}`)
  },
  getSlots(slug: string, query: SlotQuery) {
    const params = new URLSearchParams({ serviceId: query.serviceId, date: query.date })
    if (query.employeeId) {
      params.set('employeeId', query.employeeId)
    }
    return request<BookingSlot[]>(
      `/public/businesses/${encodeURIComponent(slug)}/slots?${params.toString()}`,
    )
  },
  createBooking(slug: string, booking: BookingRequest) {
    return request<BookingConfirmation>(`/public/businesses/${encodeURIComponent(slug)}/bookings`, {
      method: 'POST',
      body: JSON.stringify(booking),
    })
  },
}

// ---------------------------------------------------------------------------
// Demodata (kun i hukommelsen – forsvinder ved genindlæsning)
// ---------------------------------------------------------------------------

const DEMO_SLUG = 'mm-coiffure'

const demoBusiness: BookingBusiness = {
  slug: DEMO_SLUG,
  name: demo.business.name,
  address: demo.business.address,
  phone: demo.business.phone,
  email: demo.business.email,
  bookingIntervalMinutes: demo.business.bookingIntervalMinutes,
  openingHours: demo.openingHours.map((day, index) => ({
    dayOfWeek: index,
    isOpen: !day.closed,
    open: day.open,
    close: day.close,
  })),
  services: demo.services.map((service) => ({
    id: service.id,
    name: service.name,
    durationMinutes: service.durationMinutes,
    price: service.priceDkk,
  })),
  employees: demo.staff.map((member) => ({ id: member.id, name: member.name, role: member.role })),
}

type DemoBooking = { employeeId: string; serviceId: string; date: string; time: string }

const demoBookings: DemoBooking[] = demo.appointments
  .filter((appointment) => appointment.status !== 'cancelled')
  .map((appointment) => ({
    employeeId:
      demo.staff.find(
        (member) =>
          member.name === appointment.staffName || firstName(member.name) === appointment.staffName,
      )?.id ?? '',
    serviceId: appointment.serviceId,
    date: appointment.date,
    time: appointment.time,
  }))

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function demoBusinessFor(slug: string): BookingBusiness {
  if (slug !== DEMO_SLUG) {
    throw new BookingError('not_found', 'Vi kunne ikke finde denne virksomhed.')
  }
  return demoBusiness
}

function demoSlots(query: SlotQuery): BookingSlot[] {
  const service = demoBusiness.services.find((item) => item.id === query.serviceId)
  if (!service) {
    throw new BookingError('invalid', 'Ukendt ydelse.')
  }

  const busy: BusyBlock[] = demoBookings
    .filter((booking) => booking.date === query.date)
    .map((booking) => {
      const duration =
        demoBusiness.services.find((item) => item.id === booking.serviceId)?.durationMinutes ?? 30
      const start = timeToMinutes(booking.time)
      return { employeeId: booking.employeeId, start, end: start + duration }
    })

  const now = new Date()
  const isToday = query.date === toIsoDate(now)
  if (query.date < toIsoDate(now)) {
    return []
  }

  return computeSlots({
    business: demoBusiness,
    date: query.date,
    durationMinutes: service.durationMinutes,
    employeeIds: query.employeeId
      ? [query.employeeId]
      : demoBusiness.employees.map((employee) => employee.id),
    busy,
    // Man kan tidligst booke 30 min. ude i fremtiden
    earliestStart: isToday ? now.getHours() * 60 + now.getMinutes() + 30 : 0,
  })
}

const demoApi = {
  async getBusiness(slug: string) {
    await wait(250)
    return demoBusinessFor(slug)
  },
  async getSlots(slug: string, query: SlotQuery) {
    await wait(200)
    demoBusinessFor(slug)
    return demoSlots(query)
  },
  async createBooking(slug: string, booking: BookingRequest): Promise<BookingConfirmation> {
    await wait(500)
    demoBusinessFor(slug)

    // Samme tjek som serveren skal lave: er tiden stadig ledig?
    const slot = demoSlots(booking).find((item) => item.time === booking.time)
    const employeeId = booking.employeeId ?? slot?.employeeIds[0]
    if (!slot || !employeeId || !slot.employeeIds.includes(employeeId)) {
      throw new BookingError('slot_taken', 'Tiden er desværre lige blevet taget. Vælg en anden.')
    }

    demoBookings.push({
      employeeId,
      serviceId: booking.serviceId,
      date: booking.date,
      time: booking.time,
    })

    const service = demoBusiness.services.find((item) => item.id === booking.serviceId)!
    const employee = demoBusiness.employees.find((item) => item.id === employeeId)!

    return {
      id: `demo-${crypto.randomUUID()}`,
      date: booking.date,
      time: booking.time,
      serviceName: service.name,
      employeeName: employee.name,
      durationMinutes: service.durationMinutes,
      price: service.price,
    }
  },
}

export const bookingApi = usingDemoData ? demoApi : remoteApi

export function bookingEndTime(time: string, durationMinutes: number): string {
  return addMinutesToTime(time, durationMinutes)
}
