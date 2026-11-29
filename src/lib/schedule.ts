import { getCustomer, getService } from '../data/selectors'
import type { Appointment, TimeOff, WorkspaceData } from '../types'
import { timeToMinutes } from './dates'
import { firstName } from './names'
import { isActiveAppointment } from './status'

export const UNKNOWN_DURATION = 60

export type Span = { start: number; end: number }

export function appointmentSpan(data: WorkspaceData, appointment: Appointment): Span {
  const start = timeToMinutes(appointment.time)
  const duration = getService(data, appointment.serviceId)?.durationMinutes ?? UNKNOWN_DURATION
  return { start, end: start + duration }
}

export function timeOffSpan(item: TimeOff): Span {
  return { start: timeToMinutes(item.start), end: timeToMinutes(item.end) }
}

function overlaps(a: Span, b: Span): boolean {
  return a.start < b.end && b.start < a.end
}

function sameStaff(a: string | null, b: string | null): boolean {
  if (a === null || b === null) {
    return true
  }

  return firstName(a) === firstName(b)
}

/** Beskriver hvad en aftale ville støde sammen med for samme medarbejder. */
export function findConflicts(
  data: WorkspaceData,
  candidate: Pick<Appointment, 'id' | 'date' | 'time' | 'serviceId' | 'staffName'>,
): string[] {
  const span = appointmentSpan(data, candidate as Appointment)
  const conflicts: string[] = []

  for (const other of data.appointments) {
    if (
      other.id === candidate.id ||
      other.date !== candidate.date ||
      !isActiveAppointment(other.status) ||
      !sameStaff(other.staffName, candidate.staffName)
    ) {
      continue
    }

    if (overlaps(span, appointmentSpan(data, other))) {
      const name = getCustomer(data, other.customerId)?.name ?? 'en anden kunde'
      conflicts.push(`${name} kl. ${other.time}`)
    }
  }

  for (const item of data.timeOff) {
    if (item.date !== candidate.date || !sameStaff(item.staffName, candidate.staffName)) {
      continue
    }

    if (overlaps(span, timeOffSpan(item))) {
      conflicts.push(`fri ${item.start}–${item.end}${item.note ? ` (${item.note})` : ''}`)
    }
  }

  return conflicts
}

export type Lane = { lane: number; lanes: number }

/** Lægger overlappende blokke side om side, så ingen skjuler hinanden. */
export function assignLanes<T extends { key: string; span: Span }>(items: T[]): Map<string, Lane> {
  const sorted = [...items].sort((a, b) => a.span.start - b.span.start || b.span.end - a.span.end)
  const result = new Map<string, Lane>()
  let cluster: { key: string; lane: number }[] = []
  let laneEnds: number[] = []
  let clusterEnd = -Infinity

  const flush = () => {
    const lanes = laneEnds.length
    for (const entry of cluster) {
      result.set(entry.key, { lane: entry.lane, lanes })
    }
    cluster = []
    laneEnds = []
  }

  for (const item of sorted) {
    if (item.span.start >= clusterEnd) {
      flush()
    }

    let lane = laneEnds.findIndex((end) => end <= item.span.start)
    if (lane === -1) {
      lane = laneEnds.length
      laneEnds.push(item.span.end)
    } else {
      laneEnds[lane] = item.span.end
    }

    cluster.push({ key: item.key, lane })
    clusterEnd = Math.max(clusterEnd, item.span.end)
  }

  flush()
  return result
}
