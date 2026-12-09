// Data som den offentlige booking-side må se og sende.
// Formen matcher det API, booking-siden skal tale med på Railway (se api.ts).

export type BookingOpeningDay = {
  /** 0 = mandag … 6 = søndag (samme som business_hours.day_of_week i databasen) */
  dayOfWeek: number
  isOpen: boolean
  open: string // 'HH:MM'
  close: string // 'HH:MM'
}

export type BookingService = {
  id: string
  name: string
  description?: string
  durationMinutes: number
  price: number
}

export type BookingEmployee = {
  id: string
  name: string
  role?: string
}

export type BookingBusiness = {
  slug: string
  name: string
  address: string
  phone: string
  email: string
  bookingIntervalMinutes: number
  openingHours: BookingOpeningDay[]
  services: BookingService[]
  employees: BookingEmployee[]
}

export type BookingSlot = {
  time: string // 'HH:MM'
  /** Medarbejdere der er ledige på dette tidspunkt */
  employeeIds: string[]
}

export type SlotQuery = {
  serviceId: string
  /** null = første ledige medarbejder */
  employeeId: string | null
  date: string // 'YYYY-MM-DD'
}

export type BookingRequest = SlotQuery & {
  time: string
  firstName: string
  lastName: string
  phone: string
  email: string
  notes: string
  /** Kunden har sat flueben ved privatlivspolitikken. */
  acceptedPrivacy: boolean
}

export type BookingConfirmation = {
  id: string
  date: string
  time: string
  serviceName: string
  employeeName: string
  durationMinutes: number
  price: number
}

export class BookingError extends Error {
  code: 'not_found' | 'slot_taken' | 'invalid' | 'network' | 'privacy_required'

  constructor(code: BookingError['code'], message: string) {
    super(message)
    this.code = code
  }
}
