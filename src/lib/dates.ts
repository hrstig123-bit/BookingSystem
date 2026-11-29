export function toIsoDate(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function parseIsoDate(isoDate: string): Date {
  return new Date(`${isoDate}T12:00:00`)
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

export function startOfWeek(date: Date): Date {
  const start = new Date(date)
  const weekday = (start.getDay() + 6) % 7
  start.setDate(start.getDate() - weekday)
  start.setHours(12, 0, 0, 0)
  return start
}

export function getWeekDays(weekStart: Date): Date[] {
  return Array.from({ length: 7 }, (_, index) => addDays(weekStart, index))
}

export function timeToMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

export function addMinutesToTime(time: string, minutesToAdd: number): string {
  const total = timeToMinutes(time) + minutesToAdd
  const hours = Math.floor(total / 60)
  const minutes = total % 60
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}

export function formatLongDateDa(date: Date): string {
  const formatted = new Intl.DateTimeFormat('da-DK', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date)

  return formatted.charAt(0).toUpperCase() + formatted.slice(1)
}

export function formatShortDateDa(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    return '—'
  }

  return new Intl.DateTimeFormat('da-DK', {
    day: 'numeric',
    month: 'short',
  }).format(parseIsoDate(isoDate))
}

export function formatWeekdayShortDa(date: Date): string {
  return new Intl.DateTimeFormat('da-DK', { weekday: 'short' }).format(date)
}

export function formatWeekRangeDa(weekStart: Date): string {
  const weekEnd = addDays(weekStart, 6)
  const sameMonth = weekStart.getMonth() === weekEnd.getMonth()

  const startDay = weekStart.getDate()
  const endDay = weekEnd.getDate()
  const endMonth = new Intl.DateTimeFormat('da-DK', { month: 'long' }).format(weekEnd)
  const year = weekEnd.getFullYear()

  if (sameMonth) {
    return `${startDay}.–${endDay}. ${endMonth} ${year}`
  }

  const startMonth = new Intl.DateTimeFormat('da-DK', { month: 'long' }).format(weekStart)
  return `${startDay}. ${startMonth} – ${endDay}. ${endMonth} ${year}`
}

export function formatCurrencyDkk(amount: number): string {
  return new Intl.NumberFormat('da-DK', {
    style: 'currency',
    currency: 'DKK',
    maximumFractionDigits: 0,
  }).format(amount)
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) {
    return `${minutes} min.`
  }

  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60

  if (rest === 0) {
    return hours === 1 ? '1 time' : `${hours} timer`
  }

  return `${hours} t. ${rest} min.`
}
