import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import {
  displayStaffName,
  getAppointment,
  getAppointmentsByDate,
  getCustomer,
  getPendingAppointments,
  getService,
  getTimeOffByDate,
} from '../data/selectors'
import {
  addDays,
  addMinutesToTime,
  formatCurrencyDkk,
  formatDuration,
  formatLongDateDa,
  formatShortDateDa,
  formatWeekRangeDa,
  formatWeekdayShortDa,
  getWeekDays,
  parseIsoDate,
  startOfWeek,
  timeToMinutes,
  toIsoDate,
} from '../lib/dates'
import { CustomerFields, EMPTY_CUSTOMER } from '../components/CustomerForm'
import { Modal, ModalHeader } from '../components/Modal'
import { formatHourLabel, getVisibleHourRange } from '../lib/hours'
import { MOBILE_QUERY, useMediaQuery } from '../lib/useMediaQuery'
import { firstName } from '../lib/names'
import {
  appointmentSpan,
  assignLanes,
  findConflicts,
  timeOffSpan,
  type Lane,
  type Span,
} from '../lib/schedule'
import { formatAppointmentStatus } from '../lib/status'
import { useWorkspace, type NewCustomer } from '../store/WorkspaceProvider'
import type { Appointment, OpeningHours } from '../types'

const NEW_CUSTOMER = '__new__'
const MIN_HOUR_HEIGHT = 44
const MAX_HOUR_HEIGHT = 120
const BOTTOM_GAP = 36
const MIN_ZOOM = 1
const MAX_ZOOM = 4
const ZOOM_STEP = 1.5
const ZOOM_KEY = 'wokr.calendarZoom'
/** Under denne højde vises blokken på én linje med tid og navn. */
const COMPACT_BLOCK = 34
/** Over denne højde er der plads til ydelsen under navnet. */
const ROOMY_BLOCK = 50
const MIN_BLOCK = 22

type HourRange = ReturnType<typeof getVisibleHourRange>

function clampZoom(value: number) {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value))
}

function readStoredZoom() {
  try {
    const stored = Number(window.localStorage.getItem(ZOOM_KEY))
    return Number.isFinite(stored) && stored > 0 ? clampZoom(stored) : MIN_ZOOM
  } catch {
    return MIN_ZOOM
  }
}

function blockLayout(span: Span, range: HourRange, lane: Lane | undefined, hourHeight: number) {
  const start = Math.max(span.start, range.startMinutes)
  const end = Math.min(span.end, range.endMinutes)
  const lanes = lane?.lanes ?? 1
  const index = lane?.lane ?? 0
  const height = Math.max(MIN_BLOCK, ((end - start) / 60) * hourHeight)

  return {
    height,
    style: {
      top: `${((start - range.startMinutes) / 60) * hourHeight}px`,
      height: `${height}px`,
      left: `calc(${(index / lanes) * 100}% + 4px)`,
      width: `calc(${100 / lanes}% - 8px)`,
    },
  }
}

/** Én rolig farve pr. medarbejder, så man kan se, hvem aftalen er hos. */
const STAFF_COLORS = ['#3b6fd8', '#2f9a6a', '#d9822b', '#8a5cd1', '#d14d7a', '#1f9bb0', '#a08a2c']

function staffColor(staff: { name: string }[], staffName: string): string {
  const key = firstName(staffName).toLowerCase()
  const index = staff.findIndex((member) => firstName(member.name).toLowerCase() === key)
  return STAFF_COLORS[(index < 0 ? staff.length : index) % STAFF_COLORS.length]
}

function blockSize(height: number) {
  if (height < COMPACT_BLOCK) {
    return ' appt-block--compact'
  }
  return height < ROOMY_BLOCK ? '' : ' appt-block--roomy'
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

function formatDayTitleDa(date: Date): string {
  const text = new Intl.DateTimeFormat('da-DK', { weekday: 'long', day: 'numeric', month: 'long' }).format(date)
  return text.charAt(0).toUpperCase() + text.slice(1)
}

function weekdayIndex(isoDate: string): number {
  return (parseIsoDate(isoDate).getDay() + 6) % 7
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M3.5 8.5l3 3 6-7"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function CrossIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M4.5 4.5l7 7m0-7l-7 7"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  )
}

function DecisionButtons({
  appointment,
  labeled,
  onDecided,
}: {
  appointment: Appointment
  labeled?: boolean
  onDecided?: () => void
}) {
  const { data, approveAppointment, declineAppointment } = useWorkspace()
  const name = getCustomer(data, appointment.customerId)?.name ?? 'kunden'

  return (
    <div className={`decision${labeled ? ' decision--labeled' : ''}`}>
      <button
        type="button"
        className="decision__button decision__button--approve"
        title="Godkend"
        aria-label={`Godkend booking fra ${name}`}
        onClick={(event) => {
          event.preventDefault()
          event.stopPropagation()
          approveAppointment(appointment.id)
          onDecided?.()
        }}
      >
        <CheckIcon />
        {labeled ? <span>Godkend</span> : null}
      </button>
      <button
        type="button"
        className="decision__button decision__button--decline"
        title="Afvis"
        aria-label={`Afvis booking fra ${name}`}
        onClick={(event) => {
          event.preventDefault()
          event.stopPropagation()
          declineAppointment(appointment.id)
          onDecided?.()
        }}
      >
        <CrossIcon />
        {labeled ? <span>Afvis</span> : null}
      </button>
    </div>
  )
}

export function CalendarPage() {
  const { appointmentId } = useParams()
  const { data, deleteTimeOff } = useWorkspace()
  const isMobile = useMediaQuery(MOBILE_QUERY)
  const selected = appointmentId ? getAppointment(data, appointmentId) : undefined
  // Den dag, kalenderen står på. På computeren vises hele ugen omkring den, på telefonen kun dagen.
  const [focusDate, setFocusDate] = useState(() =>
    selected ? parseIsoDate(selected.date) : new Date(),
  )
  const pending = getPendingAppointments(data)
  const [showTimeOffForm, setShowTimeOffForm] = useState(false)
  const [newAppointment, setNewAppointment] = useState<{ date: string; time: string } | null>(null)
  const [fitHeight, setFitHeight] = useState(64)
  const [scrollMaxHeight, setScrollMaxHeight] = useState<number | undefined>(undefined)
  const [zoom, setZoom] = useState(readStoredZoom)
  const scrollRef = useRef<HTMLDivElement>(null)
  // Det klokkeslæt (i timer fra kalenderens start), der skal blive stående under musen ved zoom.
  const zoomAnchor = useRef<{ hours: number; viewportY: number } | null>(null)
  const hourCount = getVisibleHourRange(data.openingHours).hours.length
  const hourHeight = Math.round(fitHeight * zoom)

  // Kalenderen fylder præcis resten af skærmen, så man ikke skal scrolle op og ned.
  useLayoutEffect(() => {
    const element = scrollRef.current
    if (!element) {
      return
    }

    function measure() {
      if (!element) {
        return
      }

      const top = element.getBoundingClientRect().top + window.scrollY
      const head = element.querySelector<HTMLElement>('.week-day-head')?.offsetHeight ?? 56
      const scrollbar = element.offsetHeight - element.clientHeight
      // Menulinjen nederst på telefonen dækker bunden af skærmen.
      const nav = document.querySelector<HTMLElement>('.bottom-nav')
      const navHeight = nav && getComputedStyle(nav).display !== 'none' ? nav.offsetHeight : 0
      const bottom = BOTTOM_GAP + navHeight
      const available = window.innerHeight - top - head - scrollbar - bottom
      const next = Math.floor(available / Math.max(hourCount, 1))
      setFitHeight(Math.min(MAX_HOUR_HEIGHT, Math.max(MIN_HOUR_HEIGHT, next)))
      setScrollMaxHeight(Math.max(320, window.innerHeight - top - bottom))
    }

    measure()
    const observer = new ResizeObserver(measure)
    if (element.parentElement?.parentElement) {
      observer.observe(element.parentElement.parentElement)
    }
    window.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [hourCount])

  const changeZoom = useCallback(
    (next: (current: number) => number, viewportY?: number) => {
      const element = scrollRef.current
      setZoom((current) => {
        const value = clampZoom(next(current))
        if (element && value !== current) {
          const head = element.querySelector<HTMLElement>('.week-day-head')?.offsetHeight ?? 0
          const y = viewportY ?? (element.clientHeight + head) / 2
          zoomAnchor.current = {
            hours: (element.scrollTop + y - head) / (fitHeight * current),
            viewportY: y,
          }
        }
        return value
      })
    },
    [fitHeight],
  )

  // Hold det samme klokkeslæt på plads, når der zoomes.
  useLayoutEffect(() => {
    const element = scrollRef.current
    const anchor = zoomAnchor.current
    zoomAnchor.current = null
    if (!element || !anchor) {
      return
    }
    const head = element.querySelector<HTMLElement>('.week-day-head')?.offsetHeight ?? 0
    element.scrollTop = anchor.hours * hourHeight + head - anchor.viewportY
  }, [hourHeight])

  useEffect(() => {
    try {
      window.localStorage.setItem(ZOOM_KEY, String(zoom))
    } catch {
      // Privat browsing o.l. — zoom huskes bare ikke.
    }
  }, [zoom])

  // Ctrl/⌘ + scroll og knib på touchpad zoomer i kalenderen i stedet for hele siden.
  useEffect(() => {
    const element = scrollRef.current
    if (!element) {
      return
    }

    function onWheel(event: WheelEvent) {
      if (!event.ctrlKey && !event.metaKey) {
        return
      }
      event.preventDefault()
      const rect = element!.getBoundingClientRect()
      // Knib på touchpad giver små udsving, musehjul store hak: begræns hvert hak.
      const delta = Math.max(-40, Math.min(40, event.deltaY))
      const factor = Math.exp(-delta * 0.006)
      changeZoom((current) => current * factor, event.clientY - rect.top)
    }

    element.addEventListener('wheel', onWheel, { passive: false })
    return () => element.removeEventListener('wheel', onWheel)
  }, [changeZoom])

  // Telefon: knib med to fingre for at zoome, swipe til siden for at skifte dag.
  const zoomRef = useRef(zoom)
  useEffect(() => {
    zoomRef.current = zoom
  }, [zoom])
  useEffect(() => {
    const element = scrollRef.current
    if (!element) {
      return
    }

    let pinch: { distance: number; zoom: number } | null = null
    let swipe: { x: number; y: number; time: number } | null = null

    const distance = (touches: TouchList) =>
      Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY)

    function onStart(event: TouchEvent) {
      if (event.touches.length === 2) {
        swipe = null
        pinch = { distance: distance(event.touches), zoom: zoomRef.current }
      } else if (event.touches.length === 1) {
        swipe = { x: event.touches[0].clientX, y: event.touches[0].clientY, time: Date.now() }
      }
    }

    function onMove(event: TouchEvent) {
      if (!pinch || event.touches.length !== 2) {
        return
      }
      event.preventDefault()
      const rect = element!.getBoundingClientRect()
      const midY = (event.touches[0].clientY + event.touches[1].clientY) / 2 - rect.top
      const target = pinch.zoom * (distance(event.touches) / pinch.distance)
      changeZoom(() => target, midY)
    }

    function onEnd(event: TouchEvent) {
      if (event.touches.length < 2) {
        pinch = null
      }
      if (!swipe || event.changedTouches.length !== 1) {
        return
      }
      const dx = event.changedTouches[0].clientX - swipe.x
      const dy = event.changedTouches[0].clientY - swipe.y
      const quick = Date.now() - swipe.time < 600
      swipe = null
      // Kun tydelige, hurtige vandrette swipes – ellers er det bare scroll.
      if (quick && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 2 && element!.scrollWidth <= element!.clientWidth) {
        if (window.matchMedia(MOBILE_QUERY).matches) {
          setFocusDate((current) => addDays(current, dx < 0 ? 1 : -1))
        }
      }
    }

    element.addEventListener('touchstart', onStart, { passive: true })
    element.addEventListener('touchmove', onMove, { passive: false })
    element.addEventListener('touchend', onEnd, { passive: true })
    return () => {
      element.removeEventListener('touchstart', onStart)
      element.removeEventListener('touchmove', onMove)
      element.removeEventListener('touchend', onEnd)
    }
  }, [changeZoom])

  const range = useMemo(() => getVisibleHourRange(data.openingHours), [data.openingHours])

  const weekStart = useMemo(() => startOfWeek(focusDate), [focusDate])
  const goTo = useCallback((isoDate: string) => setFocusDate(parseIsoDate(isoDate)), [])

  const selectedDate = selected?.date

  useEffect(() => {
    if (selectedDate) {
      goTo(selectedDate)
    }
  }, [appointmentId, selectedDate, goTo])

  const days = useMemo(() => getWeekDays(weekStart), [weekStart])
  const today = toIsoDate(new Date())
  const focusIso = toIsoDate(focusDate)
  const weekFirst = toIsoDate(days[0])
  const weekLast = toIsoDate(days[6])
  const visibleDays = isMobile ? [focusDate] : days
  const defaultDate = isMobile ? focusIso : today >= weekFirst && today <= weekLast ? today : weekFirst
  const step = isMobile ? 1 : 7

  if (appointmentId && !selected) {
    return <Navigate to="/kalender" replace />
  }

  return (
    <div className="stack stack--wide calendar-page">
      <header className="page-header page-header--split">
        <div>
          <p className="eyebrow">Kalender</p>
          <h1>{isMobile ? formatDayTitleDa(focusDate) : formatWeekRangeDa(weekStart)}</h1>
        </div>
        <div className="week-nav">
          <button
            type="button"
            className="ghost-button"
            aria-label={isMobile ? 'Forrige dag' : 'Forrige uge'}
            title={isMobile ? 'Forrige dag' : 'Forrige uge'}
            onClick={() => setFocusDate((current) => addDays(current, -step))}
          >
            ‹
          </button>
          <button
            type="button"
            className="ghost-button"
            onClick={() => setFocusDate(new Date())}
          >
            I dag
          </button>
          <button
            type="button"
            className="ghost-button"
            aria-label={isMobile ? 'Næste dag' : 'Næste uge'}
            title={isMobile ? 'Næste dag' : 'Næste uge'}
            onClick={() => setFocusDate((current) => addDays(current, step))}
          >
            ›
          </button>
          <div className="zoom-control" role="group" aria-label="Zoom i kalenderen">
            <button
              type="button"
              className="zoom-control__button"
              title="Zoom ud"
              aria-label="Zoom ud"
              disabled={zoom <= MIN_ZOOM}
              onClick={() => changeZoom((current) => current / ZOOM_STEP)}
            >
              −
            </button>
            <button
              type="button"
              className="zoom-control__value"
              title="Tilpas til skærmen"
              onClick={() => changeZoom(() => MIN_ZOOM)}
            >
              {zoom <= MIN_ZOOM ? 'Hele dagen' : `${Math.round(zoom * 100)}%`}
            </button>
            <button
              type="button"
              className="zoom-control__button"
              title="Zoom ind"
              aria-label="Zoom ind"
              disabled={zoom >= MAX_ZOOM}
              onClick={() => changeZoom((current) => current * ZOOM_STEP)}
            >
              +
            </button>
          </div>
          <button type="button" className="ghost-button" onClick={() => setShowTimeOffForm(true)}>
            Tilføj fri
          </button>
          <button
            type="button"
            className="primary-button"
            onClick={() =>
              setNewAppointment({
                date: defaultDate,
                time: '10:00',
              })
            }
          >
            Ny aftale
          </button>
        </div>
      </header>

      {showTimeOffForm ? (
        <TimeOffForm
          defaultDate={defaultDate}
          onDone={(date) => {
            setShowTimeOffForm(false)
            if (date) {
              goTo(date)
            }
          }}
        />
      ) : null}

      {newAppointment ? (
        <NewAppointmentModal
          defaultDate={newAppointment.date}
          defaultTime={newAppointment.time}
          onDone={(date) => {
            setNewAppointment(null)
            if (date) {
              goTo(date)
            }
          }}
        />
      ) : null}

      {data.staff.length > 1 ? (
        <ul className="staff-legend" aria-label="Medarbejdere">
          {data.staff.map((member) => (
            <li key={member.id}>
              <span className="staff-legend__dot" style={{ background: staffColor(data.staff, member.name) }} />
              {member.name}
            </li>
          ))}
        </ul>
      ) : null}

      {pending.length > 0 ? <PendingStrip pending={pending} /> : null}

      {isMobile ? (
        <nav className="day-strip" aria-label="Vælg dag">
          {days.map((day) => {
            const iso = toIsoDate(day)
            const count = getAppointmentsByDate(data, iso).length
            return (
              <button
                key={iso}
                type="button"
                className={`day-strip__day${iso === focusIso ? ' day-strip__day--active' : ''}${
                  iso === today ? ' day-strip__day--today' : ''
                }`}
                aria-current={iso === focusIso ? 'date' : undefined}
                aria-label={formatLongDateDa(day)}
                onClick={() => setFocusDate(day)}
              >
                <span className="day-strip__name">{formatWeekdayShortDa(day).slice(0, 2)}</span>
                <span className="day-strip__date">{day.getDate()}</span>
                <span className={`day-strip__dot${count > 0 ? ' day-strip__dot--on' : ''}`} />
              </button>
            )
          })}
        </nav>
      ) : null}

      <section className="panel panel--flush">
        <div className="week-scroll" ref={scrollRef} style={{ maxHeight: scrollMaxHeight }}>
          <div
            className="week-grid"
            style={{
              ['--hour-height' as string]: `${hourHeight}px`,
              ['--hour-count' as string]: String(range.hours.length),
              ['--day-count' as string]: String(visibleDays.length),
            }}
          >
            <div className="week-grid__gutter" />
            {visibleDays.map((day) => {
              const iso = toIsoDate(day)
              const isToday = iso === today
              const hours = data.openingHours[weekdayIndex(iso)]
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

            {visibleDays.map((day) => {
              const iso = toIsoDate(day)
              const hours = data.openingHours[weekdayIndex(iso)]
              const isClosed = hours?.closed ?? false
              const dayAppointments = getAppointmentsByDate(data, iso)
              const dayTimeOff = getTimeOffByDate(data, iso)
              const lanes = assignLanes([
                ...dayAppointments.map((item) => ({
                  key: item.id,
                  span: appointmentSpan(data, item),
                })),
                ...dayTimeOff.map((item) => ({ key: item.id, span: timeOffSpan(item) })),
              ])

              return (
                <div
                  key={iso}
                  className={`week-day${isClosed ? ' week-day--closed' : ''}`}
                  title="Klik for at booke en tid"
                  onClick={(event) => {
                    const target = event.target as HTMLElement
                    if (target.closest('.appt-block, .off-block')) {
                      return
                    }
                    const offset = event.clientY - event.currentTarget.getBoundingClientRect().top
                    const interval = data.business.bookingIntervalMinutes || 15
                    const minutes =
                      range.startMinutes +
                      Math.floor(((offset / hourHeight) * 60) / interval) * interval
                    setNewAppointment({ date: iso, time: addMinutesToTime('00:00', minutes) })
                  }}
                >
                  {range.hours.map((hour) => (
                    <div key={hour} className="week-day__line" />
                  ))}
                  {closedBands(hours, range).map((band) => (
                    <div
                      key={`${iso}-${band.top}`}
                      className="week-day__off"
                      style={{
                        top: `${((band.top - range.startMinutes) / 60) * hourHeight}px`,
                        height: `${(band.height / 60) * hourHeight}px`,
                      }}
                    />
                  ))}
                  {dayTimeOff.map((item) => {
                    const block = blockLayout(
                      timeOffSpan(item),
                      range,
                      lanes.get(item.id),
                      hourHeight,
                    )
                    const compact = block.height < COMPACT_BLOCK

                    return (
                    <div
                      key={item.id}
                      className={`off-block${compact ? ' off-block--compact' : ''}`}
                      style={block.style}
                      title={`${item.start}–${item.end} · ${item.note || 'Fri'}${
                        item.staffName ? ` · ${item.staffName}` : ''
                      }`}
                    >
                      {compact ? (
                        <span className="appt-block__line">
                          <span className="appt-block__title">{item.note || 'Fri'}</span>{' '}
                          <span className="appt-block__time">{item.start}</span>
                        </span>
                      ) : (
                        <>
                          <span className="appt-block__time">
                            {item.start}–{item.end}
                          </span>
                          <span className="appt-block__title">{item.note || 'Fri'}</span>
                          {item.staffName ? (
                            <span className="appt-block__meta">{item.staffName}</span>
                          ) : null}
                        </>
                      )}
                      <button
                        type="button"
                        className="off-block__remove"
                        title="Fjern fri"
                        aria-label={`Fjern fri ${item.start}–${item.end}`}
                        onClick={() => deleteTimeOff(item.id)}
                      >
                        <CrossIcon />
                      </button>
                    </div>
                    )
                  })}
                  {dayAppointments.map((appointment) => {
                    const customer = getCustomer(data, appointment.customerId)
                    const service = getService(data, appointment.serviceId)
                    const isSelected = appointment.id === selected?.id
                    const isPending = appointment.status === 'pending'
                    const span = appointmentSpan(data, appointment)
                    const block = blockLayout(span, range, lanes.get(appointment.id), hourHeight)
                    const name = customer?.name ?? 'Ukendt kunde'
                    const endTime = addMinutesToTime('00:00', span.end)

                    return (
                      <div
                        key={appointment.id}
                        className={`appt-block${blockSize(block.height)}${
                          isSelected ? ' appt-block--selected' : ''
                        }${isPending ? ' appt-block--pending' : ''}`}
                        style={{
                          ...block.style,
                          ['--staff-color' as string]: staffColor(data.staff, appointment.staffName),
                        }}
                      >
                        <Link
                          to={`/kalender/${appointment.id}`}
                          className="appt-block__link"
                          title={`${appointment.time}–${endTime} · ${name} · ${service?.name ?? ''}${
                            isPending ? ' · Afventer godkendelse' : ''
                          }`}
                        >
                          {block.height < COMPACT_BLOCK ? (
                            <span className="appt-block__line">
                              <span className="appt-block__title">{name}</span>{' '}
                              <span className="appt-block__time">{appointment.time}</span>
                            </span>
                          ) : (
                            <>
                              <span className="appt-block__title">{name}</span>
                              <span className="appt-block__time">
                                {appointment.time}–{endTime}
                                {block.height < ROOMY_BLOCK && service ? ` · ${service.name}` : ''}
                              </span>
                              {block.height >= ROOMY_BLOCK && service ? (
                                <span className="appt-block__meta">{service.name}</span>
                              ) : null}
                            </>
                          )}
                        </Link>
                      </div>
                    )
                  })}
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {selected ? <AppointmentModal key={selected.id} appointment={selected} /> : null}
    </div>
  )
}

function PendingStrip({ pending }: { pending: Appointment[] }) {
  const { data } = useWorkspace()

  return (
    <section className="pending-strip" aria-label="Nye bookinger">
      <p className="pending-strip__label">
        Nye bookinger
        <span className="pending-strip__count">{pending.length}</span>
      </p>
      <ul className="pending-strip__list">
        {pending.map((appointment) => {
          const customer = getCustomer(data, appointment.customerId)
          const service = getService(data, appointment.serviceId)
          const hasConflict = findConflicts(data, appointment).length > 0

          return (
            <li key={appointment.id} className="pending-card">
              <Link to={`/kalender/${appointment.id}`} className="pending-card__body">
                <span className="pending-card__name">{customer?.name}</span>
                <span className="pending-card__meta">
                  {formatShortDateDa(appointment.date)} {appointment.time} ·{' '}
                  {service?.name ?? 'Ydelse'}
                </span>
                {hasConflict ? <span className="pending-card__warn">Overlapper</span> : null}
              </Link>
              <DecisionButtons appointment={appointment} />
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function AppointmentModal({ appointment }: { appointment: Appointment }) {
  const { data, cancelAppointment } = useWorkspace()
  const navigate = useNavigate()
  const [editing, setEditing] = useState(false)
  const close = useCallback(() => navigate('/kalender'), [navigate])

  const customer = getCustomer(data, appointment.customerId)
  const service = getService(data, appointment.serviceId)
  const endTime = service
    ? addMinutesToTime(appointment.time, service.durationMinutes)
    : appointment.time
  const isPending = appointment.status === 'pending'
  const canEdit = isPending || appointment.status === 'confirmed'

  return (
    <Modal label={isPending ? 'Ny booking' : 'Aftale'} onClose={close}>
        <div className="panel__header">
          <h2>
            {isPending ? 'Ny booking' : 'Aftale'}
            {isPending ? <span className="pending-tag">Afventer godkendelse</span> : null}
          </h2>
          <button type="button" className="text-link text-button" onClick={close}>
            Luk
          </button>
        </div>

        {editing ? (
          <AppointmentEditForm appointment={appointment} onDone={() => setEditing(false)} />
        ) : (
          <>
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
                  <Link
                    to={`/kunder/${appointment.customerId}`}
                    className="text-link text-link--ink"
                  >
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
              <div>
                <dt>Note fra kunden</dt>
                <dd className={appointment.notes ? undefined : 'muted'}>
                  {appointment.notes || 'Ingen note'}
                </dd>
              </div>
            </dl>
            {canEdit ? (
              <div className="detail-actions">
                {isPending ? (
                  <DecisionButtons appointment={appointment} labeled onDecided={close} />
                ) : null}
                <button type="button" className="ghost-button" onClick={() => setEditing(true)}>
                  Rediger
                </button>
                {appointment.status === 'confirmed' ? (
                  <button
                    type="button"
                    className="ghost-button ghost-button--danger"
                    onClick={() => {
                      if (window.confirm(`Aflys aftalen med ${customer?.name ?? 'kunden'}?`)) {
                        cancelAppointment(appointment.id)
                        close()
                      }
                    }}
                  >
                    Aflys aftale
                  </button>
                ) : null}
              </div>
            ) : null}
          </>
        )}
    </Modal>
  )
}

function AppointmentEditForm({
  appointment,
  onDone,
}: {
  appointment: Appointment
  onDone: () => void
}) {
  const { data, updateAppointment } = useWorkspace()
  const [date, setDate] = useState(appointment.date)
  const [time, setTime] = useState(appointment.time)
  const [serviceId, setServiceId] = useState(appointment.serviceId)
  const [staffName, setStaffName] = useState(
    firstName(displayStaffName(data, appointment.staffName)),
  )
  const [notes, setNotes] = useState(appointment.notes ?? '')

  const conflicts =
    date && time ? findConflicts(data, { id: appointment.id, date, time, serviceId, staffName }) : []
  const step = data.business.bookingIntervalMinutes * 60

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!date || !time) {
      return
    }

    updateAppointment(appointment.id, {
      date,
      time,
      serviceId,
      staffName,
      notes: notes.trim() || undefined,
    })
    onDone()
  }

  return (
    <form className="edit-form" onSubmit={handleSubmit}>
      <div className="field-row">
        <label className="field">
          Dato
          <input
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            required
          />
        </label>
        <label className="field">
          Tidspunkt
          <input
            type="time"
            value={time}
            step={step}
            onChange={(event) => setTime(event.target.value)}
            required
          />
        </label>
      </div>
      <div className="field-row">
        <label className="field">
          Ydelse
          <select value={serviceId} onChange={(event) => setServiceId(event.target.value)}>
            {data.services.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} · {formatDuration(item.durationMinutes)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Medarbejder
          <select value={staffName} onChange={(event) => setStaffName(event.target.value)}>
            {data.staff.map((member) => (
              <option key={member.id} value={firstName(member.name)}>
                {member.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="field">
        Note
        <textarea rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} />
      </label>
      {conflicts.length > 0 ? (
        <p className="conflict-note">Overlapper med {conflicts.join(', ')}</p>
      ) : null}
      <div className="form-actions">
        <button type="button" className="ghost-button" onClick={onDone}>
          Annuller
        </button>
        <button type="submit" className="primary-button">
          Gem ændringer
        </button>
      </div>
    </form>
  )
}

function NewAppointmentModal({
  defaultDate,
  defaultTime,
  onDone,
}: {
  defaultDate: string
  defaultTime: string
  onDone: (date?: string) => void
}) {
  const { data, addCustomer, addAppointment } = useWorkspace()
  const customers = useMemo(
    () => [...data.customers].sort((a, b) => a.name.localeCompare(b.name, 'da')),
    [data.customers],
  )
  const [customerId, setCustomerId] = useState(customers.length > 0 ? '' : NEW_CUSTOMER)
  const [newCustomer, setNewCustomer] = useState<NewCustomer>(EMPTY_CUSTOMER)
  const [serviceId, setServiceId] = useState(data.services[0]?.id ?? '')
  const [staffName, setStaffName] = useState(data.staff[0] ? firstName(data.staff[0].name) : '')
  const [date, setDate] = useState(defaultDate)
  const [time, setTime] = useState(defaultTime)
  const [notes, setNotes] = useState('')
  const close = useCallback(() => onDone(), [onDone])

  if (data.services.length === 0 || data.staff.length === 0) {
    return (
      <Modal label="Ny aftale" onClose={close}>
        <ModalHeader title="Ny aftale" onClose={close} />
        <div className="edit-form">
          <p>
            Før du kan booke, skal du tilføje{' '}
            {data.services.length === 0 ? 'mindst én ydelse' : 'mindst én medarbejder'} under
            Indstillinger.
          </p>
          <div className="form-actions">
            <Link to="/indstillinger" className="primary-button button-link">
              Gå til indstillinger
            </Link>
          </div>
        </div>
      </Modal>
    )
  }

  const isNew = customerId === NEW_CUSTOMER
  const ready =
    (isNew ? newCustomer.name.trim() !== '' : customerId !== '') && serviceId && staffName && date && time
  const conflicts =
    date && time ? findConflicts(data, { id: '', date, time, serviceId, staffName }) : []
  const step = data.business.bookingIntervalMinutes * 60

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!ready) {
      return
    }

    const id = isNew ? addCustomer(newCustomer) : customerId
    addAppointment({ customerId: id, serviceId, staffName, date, time, notes })
    onDone(date)
  }

  return (
    <Modal label="Ny aftale" onClose={close}>
      <ModalHeader title="Ny aftale" onClose={close} />
      <form className="edit-form" onSubmit={handleSubmit}>
        <label className="field">
          Kunde
          <select value={customerId} onChange={(event) => setCustomerId(event.target.value)} required>
            {customers.length > 0 ? (
              <option value="" disabled>
                Vælg kunde
              </option>
            ) : null}
            <option value={NEW_CUSTOMER}>+ Ny kunde</option>
            {customers.map((customer) => (
              <option key={customer.id} value={customer.id}>
                {customer.name}
                {customer.phone ? ` · ${customer.phone}` : ''}
              </option>
            ))}
          </select>
        </label>
        {isNew ? (
          <div className="nested-fields">
            <CustomerFields value={newCustomer} onChange={setNewCustomer} />
          </div>
        ) : null}
        <div className="field-row">
          <label className="field">
            Ydelse
            <select value={serviceId} onChange={(event) => setServiceId(event.target.value)}>
              {data.services.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} · {formatDuration(item.durationMinutes)}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Medarbejder
            <select value={staffName} onChange={(event) => setStaffName(event.target.value)}>
              {data.staff.map((member) => (
                <option key={member.id} value={firstName(member.name)}>
                  {member.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="field-row">
          <label className="field">
            Dato
            <input type="date" value={date} onChange={(event) => setDate(event.target.value)} required />
          </label>
          <label className="field">
            Tidspunkt
            <input
              type="time"
              value={time}
              step={step}
              onChange={(event) => setTime(event.target.value)}
              required
            />
          </label>
        </div>
        <label className="field">
          Note til aftalen (valgfri)
          <textarea rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} />
        </label>
        {conflicts.length > 0 ? (
          <p className="conflict-note">Overlapper med {conflicts.join(', ')}</p>
        ) : null}
        <div className="form-actions">
          <button type="button" className="ghost-button" onClick={close}>
            Annuller
          </button>
          <button type="submit" className="primary-button" disabled={!ready}>
            Book aftale
          </button>
        </div>
      </form>
    </Modal>
  )
}

function TimeOffForm({
  defaultDate,
  onDone,
}: {
  defaultDate: string
  onDone: (date?: string) => void
}) {
  const { data, addTimeOff } = useWorkspace()
  const [date, setDate] = useState(defaultDate)
  const [allDay, setAllDay] = useState(false)
  const [start, setStart] = useState('12:00')
  const [end, setEnd] = useState('13:00')
  const [staffName, setStaffName] = useState('')
  const [note, setNote] = useState('')
  const step = data.business.bookingIntervalMinutes * 60
  const invalid = !allDay && (!start || !end || timeToMinutes(end) <= timeToMinutes(start))

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!date || invalid) {
      return
    }

    const range = getVisibleHourRange(data.openingHours)
    const dayHours = data.openingHours[weekdayIndex(date)]
    const dayOpen = dayHours && !dayHours.closed
    addTimeOff({
      date,
      start: allDay ? (dayOpen ? dayHours.open : formatHourLabel(range.startHour)) : start,
      end: allDay ? (dayOpen ? dayHours.close : formatHourLabel(range.endHour)) : end,
      staffName: staffName || null,
      note: note.trim() || (allDay ? 'Fri hele dagen' : 'Fri'),
    })
    onDone(date)
  }

  return (
    <Modal label="Tilføj fri" onClose={() => onDone()}>
      <div className="panel__header">
        <h2>Tilføj fri</h2>
        <button type="button" className="text-link text-button" onClick={() => onDone()}>
          Luk
        </button>
      </div>
      <form className="edit-form" onSubmit={handleSubmit}>
        <div className="field-row">
          <label className="field">
            Dato
            <input
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              required
            />
          </label>
          <label className="field">
            Gælder for
            <select value={staffName} onChange={(event) => setStaffName(event.target.value)}>
              <option value="">Alle medarbejdere</option>
              {data.staff.map((member) => (
                <option key={member.id} value={firstName(member.name)}>
                  {member.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="checkbox-field">
          <input
            type="checkbox"
            checked={allDay}
            onChange={(event) => setAllDay(event.target.checked)}
          />
          Hele dagen
        </label>
        {allDay ? null : (
          <div className="field-row">
            <label className="field">
              Fra
              <input
                type="time"
                value={start}
                step={step}
                onChange={(event) => setStart(event.target.value)}
                required
              />
            </label>
            <label className="field">
              Til
              <input
                type="time"
                value={end}
                step={step}
                onChange={(event) => setEnd(event.target.value)}
                required
              />
            </label>
          </div>
        )}
        <label className="field">
          Note (valgfri)
          <input
            type="text"
            value={note}
            placeholder="Fx frokost, ferie, lægetid"
            onChange={(event) => setNote(event.target.value)}
          />
        </label>
        {invalid ? <p className="conflict-note">Sluttid skal være efter starttid.</p> : null}
        <div className="form-actions">
          <button type="button" className="ghost-button" onClick={() => onDone()}>
            Annuller
          </button>
          <button type="submit" className="primary-button" disabled={invalid}>
            Gem fri
          </button>
        </div>
      </form>
    </Modal>
  )
}
