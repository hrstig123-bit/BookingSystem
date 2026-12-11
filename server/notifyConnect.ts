/** Fire-and-forget notify so MOTIVE Connect can ingest booking events. */

export type ConnectAppointmentNotify = {
  id: string
  date: string
  time: string
  status: string
  customerName?: string
  customerEmail?: string
  customerPhone?: string
  serviceName?: string
  staffName?: string
  notes?: string | null
  event?: 'created' | 'updated'
}

export async function notifyConnect(appointment: ConnectAppointmentNotify): Promise<void> {
  // Off by default: Wokr is a MOTIVE product for other businesses.
  // Connect runs MOTIVE the company — not each salon's appointment stream.
  // Opt in later with WOKR_NOTIFY_CONNECT=1 for support/ops experiments only.
  if ((process.env.WOKR_NOTIFY_CONNECT ?? '').trim() !== '1') return

  const url = (process.env.CONNECT_OPS_URL ?? '').trim()
  if (!url) return

  const token = (process.env.CONNECT_OPS_TOKEN ?? '').trim()
  const status = appointment.status || 'unknown'
  const high = status === 'cancelled' || status === 'declined'
  const customerName = appointment.customerName?.trim() || ''
  const serviceName = appointment.serviceName?.trim() || ''
  const title = serviceName
    ? `${serviceName}${customerName ? ` — ${customerName}` : ''}`
    : customerName || 'Booking'
  const summary = `${appointment.date} ${appointment.time} · ${status}`
  const fromAddress =
    appointment.customerEmail?.trim() || appointment.customerPhone?.trim() || ''

  const body = {
    source: 'booking' as const,
    channel: 'wokr' as const,
    externalId: appointment.id,
    title,
    summary,
    fromName: customerName,
    fromAddress,
    priority: high ? ('high' as const) : ('normal' as const),
    payload: {
      id: appointment.id,
      date: appointment.date,
      time: appointment.time,
      status,
      customerName,
      customerEmail: appointment.customerEmail?.trim() || '',
      customerPhone: appointment.customerPhone?.trim() || '',
      serviceName,
      staffName: appointment.staffName?.trim() || '',
      notes: appointment.notes ?? '',
      event: appointment.event ?? 'updated',
    },
  }

  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 5000)
    try {
      await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      })
    } finally {
      clearTimeout(timer)
    }
  } catch (error) {
    console.error('[notifyConnect]', error)
  }
}
