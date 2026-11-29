import { parseIsoDate, timeToMinutes } from '../lib/dates'
import type { BookingBusiness, BookingOpeningDay, BookingSlot } from './types'

export type BusyBlock = {
  employeeId: string
  start: number // minutter efter midnat
  end: number
}

function minutesToTime(total: number): string {
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

/** 0 = mandag … 6 = søndag */
export function isoWeekday(isoDate: string): number {
  return (parseIsoDate(isoDate).getDay() + 6) % 7
}

export function openingForDate(
  openingHours: BookingOpeningDay[],
  isoDate: string,
): BookingOpeningDay | undefined {
  const day = openingHours.find((item) => item.dayOfWeek === isoWeekday(isoDate))
  return day?.isOpen ? day : undefined
}

/**
 * Finder ledige starttider for en ydelse på en dato.
 * En tid er ledig, hvis mindst én (valgt) medarbejder har plads i hele ydelsens varighed
 * inden for åbningstiden.
 */
export function computeSlots(options: {
  business: BookingBusiness
  date: string
  durationMinutes: number
  employeeIds: string[]
  busy: BusyBlock[]
  /** Tidligste tilladte start i minutter (bruges for i dag) */
  earliestStart?: number
}): BookingSlot[] {
  const { business, date, durationMinutes, employeeIds, busy, earliestStart = 0 } = options
  const opening = openingForDate(business.openingHours, date)
  if (!opening) {
    return []
  }

  const step = business.bookingIntervalMinutes
  const open = timeToMinutes(opening.open)
  const close = timeToMinutes(opening.close)
  const slots: BookingSlot[] = []

  for (let start = open; start + durationMinutes <= close; start += step) {
    if (start < earliestStart) {
      continue
    }

    const end = start + durationMinutes
    const free = employeeIds.filter(
      (employeeId) =>
        !busy.some(
          (block) => block.employeeId === employeeId && block.start < end && start < block.end,
        ),
    )

    if (free.length > 0) {
      slots.push({ time: minutesToTime(start), employeeIds: free })
    }
  }

  return slots
}
