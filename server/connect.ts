import { createHash, timingSafeEqual } from 'node:crypto'
import { Router, type Request, type Response, type NextFunction } from 'express'
import { getDb } from './db.ts'

/**
 * Machine API for MOTIVE Connect.
 * Set WOKR_CONNECT_TOKEN on Wokr and HQ_WOKR_TOKEN (+ HQ_WOKR_URL) on Connect.
 */
export const connectRouter = Router()

function tokenOk(header: string | undefined): boolean {
  const expected = (process.env.WOKR_CONNECT_TOKEN ?? '').trim()
  if (!expected) return false
  const match = /^Bearer (.+)$/.exec(header ?? '')
  if (!match) return false
  const left = createHash('sha256').update(match[1]).digest()
  const right = createHash('sha256').update(expected).digest()
  return left.length === right.length && timingSafeEqual(left, right)
}

function requireConnect(req: Request, res: Response, next: NextFunction) {
  if (!tokenOk(req.headers.authorization)) {
    res.status(401).json({ error: 'Ugyldigt Connect-token' })
    return
  }
  next()
}

connectRouter.use(requireConnect)

connectRouter.get('/appointments', async (_req, res) => {
  const db = await getDb()
  const slug = (process.env.WOKR_CONNECT_SLUG ?? '').trim()
  const rows = slug
    ? await db.query<Record<string, unknown>>(
        `select a.id, a.date, a.time, a.status, a.notes, a.staff_name,
                c.name as customer_name, c.email as customer_email, c.phone as customer_phone,
                s.name as service_name, b.slug
           from appointments a
           join businesses b on b.id = a.business_id
           left join customers c on c.id = a.customer_id
           left join services s on s.id = a.service_id
          where b.slug = $1
          order by a.date desc, a.time desc
          limit 200`,
        [slug],
      )
    : await db.query<Record<string, unknown>>(
        `select a.id, a.date, a.time, a.status, a.notes, a.staff_name,
                c.name as customer_name, c.email as customer_email, c.phone as customer_phone,
                s.name as service_name, b.slug
           from appointments a
           join businesses b on b.id = a.business_id
           left join customers c on c.id = a.customer_id
           left join services s on s.id = a.service_id
          order by a.date desc, a.time desc
          limit 200`,
      )

  res.json({
    appointments: rows.map((row) => ({
      id: String(row.id),
      date: String(row.date ?? ''),
      time: String(row.time ?? ''),
      status: String(row.status ?? ''),
      notes: row.notes ? String(row.notes) : '',
      staffName: String(row.staff_name ?? ''),
      customerName: String(row.customer_name ?? ''),
      customerEmail: String(row.customer_email ?? ''),
      customerPhone: String(row.customer_phone ?? ''),
      serviceName: String(row.service_name ?? ''),
      slug: String(row.slug ?? ''),
    })),
  })
})
