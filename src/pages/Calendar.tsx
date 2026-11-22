import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import {
  displayStaffName,
  getAppointment,
  getAppointmentsByDate,
  getCustomer,
  getService,
} from '../data/selectors'
import {
  addDays,
  addMinutesToTime,
  formatCurrencyDkk,
  formatDuration,
  formatLongDateDa,
  formatWeekRangeDa,
  formatWeekdayShortDa,
  getWeekDays,
  parseIsoDate,
  startOfWeek,
  timeToMinutes,
  toIsoDate,
} from '../lib/dates'
import { formatHourLabel, getVisibleHourRange } from '../lib/hours'
import { formatAppointmentStatus } from '../lib/status'
import { useWorkspace } from '../store/WorkspaceProvider'
import type { Appointment, OpeningHours } from '../types'

const HOUR_HEIGHT = 80
const UNKNOWN_DURATION = 60

type HourRange = ReturnType<typeof getVisibleHourRange>

function blockStyle(appointment: Appointment, durationMinutes: number, range: HourRange) {
  const start = timeToMinutes(appointment.time)
  const top = ((start - range.startMinutes) / 60) * HOUR_HEIGHT
  const height = (durationMinutes / 60) * HOUR_HEIGHT
  const maxHeight = ((range.endMinutes - start) / 60) * HOUR_HEIGHT

  return {
    top: `${top}px`,
    height: `${Math.max(0, Math.min(height, maxHeight))}px`,
  }
}

function closedBands(hours: OpeningHours | undefined, range: HourRange) {
  if (!hours || hours.closed) {
    return [{ top: range.startMinutes, height: range.endMinutes - range.startMinutes }]
  }

  const open = timeToMinutes(hours.open)
  const close = timeToMinutes(hours.close)
  const bands: { top: number; height: number }[] = []

  if (open > range.startMinutes) {
    bands.push({ top: range.startMinutes, height: open - range.startMinutes })
  }

  if (close < range.endMinutes) {
    bands.push({ top: close, height: range.endMinutes - close })
  }

  return bands
}

export function CalendarPage() {
  const { appointmentId } = useParams()
  const { data } = useWorkspace()
  const selected = appointmentId ? getAppointment(data, appointmentId) : undefined
  const range = useMemo(
    () => getVisibleHourRange(data.openingHours),
    [data.openingHours],
  )

  const [weekStart, setWeekStart] = useState(() =>
    startOfWeek(selected ? parseIsoDate(selected.date) : new Date()),
  )

  useEffect(() => {
    if (!appointmentId) {
      return
    }

    const appointment = getAppointment(data, appointmentId)
    if (appointment) {
      setWeekStart(startOfWeek(parseIsoDate(appointment.date)))
    }
  }, [appointmentId, data])

  const days = useMemo(() => getWeekDays(weekStart), [weekStart])
  const today = toIsoDate(new Date())

  if (appointmentId && !selected) {
    return <Navigate to="/kalender" replace />
  }

  return (
    <div className="stack stack--wide">
      <header className="page-header page-header--split">
        <div>
          <p className="eyebrow">Kalender</p>
          <h1>{formatWeekRangeDa(weekStart)}</h1>
        </div>
        <div className="week-nav">
          <button
            type="button"
            className="ghost-button"
            onClick={() => setWeekStart((current) => addDays(current, -7))}
          >
            Forrige uge
          </button>
          <button
            type="button"
            className="ghost-button"
            onClick={() => setWeekStart(startOfWeek(new Date()))}
          >
            I dag
          </button>
          <button
            type="button"
            className="ghost-button"
            onClick={() => setWeekStart((current) => addDays(current, 7))}
          >
            Næste uge
          </button>
        </div>
      </header>

      <section className="panel panel--flush">
        <div className="week-scroll">
          <div
            className="week-grid"
            style={{
              ['--hour-height' as string]: `${HOUR_HEIGHT}px`,
              ['--hour-count' as string]: String(range.hours.length),
            }}
          >
            <div className="week-grid__gutter" />
            {days.map((day) => {
              const iso = toIsoDate(day)
              const isToday = iso === today
              const weekday = (day.getDay() + 6) % 7
              const hours = data.openingHours[weekday]
              const isClosed = hours?.closed ?? false

              return (
                <div
                  key={iso}
                  className={`week-day-head${isToday ? ' week-day-head--today' : ''}`}
                >
                  <span className="week-day-head__name">{formatWeekdayShortDa(day)}</span>
                  <span className="week-day-head__date">{day.getDate()}.</span>
                  {isClosed ? <span className="week-day-head__note">Lukket</span> : null}
                </div>
              )
            })}

            <div className="week-hours">
              {range.hours.map((hour) => (
                <div key={hour} className="week-hours__slot">
                  <span>{formatHourLabel(hour)}</span>
                </div>
              ))}
              <div className="week-hours__end">
                <span>{formatHourLabel(range.endHour)}</span>
              </div>
            </div>

            {days.map((day) => {
              const iso = toIsoDate(day)
              const weekday = (day.getDay() + 6) % 7
              const hours = data.openingHours[weekday]
              const isClosed = hours?.closed ?? false
              const dayAppointments = getAppointmentsByDate(data, iso)

              return (
                <div
                  key={iso}
                  className={`week-day${isClosed ? ' week-day--closed' : ''}`}
                >
                  {range.hours.map((hour) => (
                    <div key={hour} className="week-day__line" />
                  ))}
                  {closedBands(hours, range).map((band) => (
                    <div
                      key={`${iso}-${band.top}`}
                      className="week-day__off"
                      style={{
                        top: `${((band.top - range.startMinutes) / 60) * HOUR_HEIGHT}px`,
                        height: `${(band.height / 60) * HOUR_HEIGHT}px`,
                      }}
                    />
                  ))}
                  {dayAppointments.map((appointment) => {
                    const customer = getCustomer(data, appointment.customerId)
                    const service = getService(data, appointment.serviceId)
                    const duration = service?.durationMinutes ?? UNKNOWN_DURATION
                    const isSelected = appointment.id === selected?.id

                    return (
                      <Link
                        key={appointment.id}
                        to={`/kalender/${appointment.id}`}
                        className={`appt-block${isSelected ? ' appt-block--selected' : ''}`}
                        style={blockStyle(appointment, duration, range)}
                      >
                        <span className="appt-block__time">{appointment.time}</span>
                        <span className="appt-block__title">{customer?.name}</span>
                        <span className="appt-block__meta">{service?.name ?? 'Ydelse'}</span>
                      </Link>
                    )
                  })}
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {selected ? <AppointmentDetails appointment={selected} /> : null}
    </div>
  )
}

function AppointmentDetails({ appointment }: { appointment: Appointment }) {
  const { data } = useWorkspace()
  const customer = getCustomer(data, appointment.customerId)
  const service = getService(data, appointment.serviceId)
  const endTime = service
    ? addMinutesToTime(appointment.time, service.durationMinutes)
    : appointment.time

  return (
    <section className="panel">
      <div className="panel__header">
        <h2>Aftale</h2>
        <Link to="/kalender" className="text-link">
          Luk
        </Link>
      </div>
      <dl className="details">
        <div>
          <dt>Dato</dt>
          <dd>{formatLongDateDa(parseIsoDate(appointment.date))}</dd>
        </div>
        <div>
          <dt>Tid</dt>
          <dd>
            {appointment.time}–{endTime}
          </dd>
        </div>
        <div>
          <dt>Kunde</dt>
          <dd>
            <Link to={`/kunder/${appointment.customerId}`} className="text-link text-link--ink">
              {customer?.name}
            </Link>
          </dd>
        </div>
        <div>
          <dt>Ydelse</dt>
          <dd>{service?.name ?? 'Ydelse slettet'}</dd>
        </div>
        <div>
          <dt>Varighed</dt>
          <dd>{service ? formatDuration(service.durationMinutes) : '—'}</dd>
        </div>
        <div>
          <dt>Pris</dt>
          <dd>{service ? formatCurrencyDkk(service.priceDkk) : '—'}</dd>
        </div>
        <div>
          <dt>Medarbejder</dt>
          <dd>{displayStaffName(data, appointment.staffName)}</dd>
        </div>
        <div>
          <dt>Status</dt>
          <dd>{formatAppointmentStatus(appointment.status)}</dd>
        </div>
        {appointment.notes ? (
          <div>
            <dt>Note</dt>
            <dd>{appointment.notes}</dd>
          </div>
        ) : null}
      </dl>
    </section>
  )
}
