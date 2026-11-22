import type { OpeningHours } from '../types'
import { timeToMinutes } from './dates'

export function formatOpeningHours(item: OpeningHours): string {
  if (item.closed) {
    return 'Lukket'
  }

  return `${item.open}–${item.close}`
}

export function formatHourLabel(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`
}

export function getVisibleHourRange(openingHours: OpeningHours[]) {
  const openDays = openingHours.filter((item) => !item.closed)
  const startHour = openDays.length
    ? Math.min(...openDays.map((item) => Math.floor(timeToMinutes(item.open) / 60)))
    : 9
  const endHour = openDays.length
    ? Math.max(...openDays.map((item) => Math.ceil(timeToMinutes(item.close) / 60)))
    : 18

  const hours: number[] = []
  for (let hour = startHour; hour < endHour; hour += 1) {
    hours.push(hour)
  }

  return {
    startHour,
    endHour,
    hours,
    startMinutes: startHour * 60,
    endMinutes: endHour * 60,
  }
}
