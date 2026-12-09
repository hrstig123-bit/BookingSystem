// Booking-sidens eneste forbindelse til omverdenen.
//
// Siden taler med serveren (server/public.ts) via disse endpoints:
//   GET  {API}/public/businesses/:slug                      -> BookingBusiness
//   GET  {API}/public/businesses/:slug/slots?serviceId&employeeId&date -> BookingSlot[]
//   POST {API}/public/businesses/:slug/bookings  (BookingRequest)       -> BookingConfirmation
//        409 = tiden er taget, 404 = ukendt virksomhed, 400 = ugyldige data,
//        428 = første booking: kunden skal acceptere privatlivspolitikken

import { addMinutesToTime } from '../lib/dates'
import {
  BookingError,
  type BookingBusiness,
  type BookingConfirmation,
  type BookingRequest,
  type BookingSlot,
  type SlotQuery,
} from './types'

// Bookingsiden kører på samme server som brugersiden, så kaldene går til /api.
// VITE_API_URL kan pege på en anden server, hvis det en dag bliver nødvendigt.
const API_URL = import.meta.env.VITE_API_URL?.trim().replace(/\/$/, '') || '/api'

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
  if (response.status === 428) {
    throw new BookingError('privacy_required', body.message ?? 'Accepter privatlivspolitikken for at booke.')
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

export const bookingApi = remoteApi

export function bookingEndTime(time: string, durationMinutes: number): string {
  return addMinutesToTime(time, durationMinutes)
}
