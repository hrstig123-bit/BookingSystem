import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import type { NextFunction, Request, Response } from 'express'
import { getDb } from './db.ts'

const scrypt = promisify(scryptCallback) as (
  password: string,
  salt: Buffer,
  keylen: number,
) => Promise<Buffer>

export const SESSION_COOKIE = 'wokr_session'
const SESSION_DAYS = 30

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const key = await scrypt(password, salt, 64)
  return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, saltHex, keyHex] = stored.split('$')
  if (scheme !== 'scrypt' || !saltHex || !keyHex) {
    return false
  }

  const expected = Buffer.from(keyHex, 'hex')
  const actual = await scrypt(password, Buffer.from(saltHex, 'hex'), expected.length)
  return timingSafeEqual(actual, expected)
}

export async function createSession(userId: string): Promise<{ token: string; expires: Date }> {
  const db = await getDb()
  const token = randomBytes(32).toString('hex')
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000)
  await db.query('insert into sessions (token, user_id, expires_at) values ($1, $2, $3)', [
    token,
    userId,
    expires.toISOString(),
  ])
  return { token, expires }
}

export function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie
  if (!header) {
    return undefined
  }

  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=')
    if (key === name) {
      return decodeURIComponent(rest.join('='))
    }
  }

  return undefined
}

export type AuthContext = { userId: string; email: string; name: string; businessId: string }

declare module 'express-serve-static-core' {
  interface Request {
    auth?: AuthContext
  }
}

export async function loadAuth(req: Request): Promise<AuthContext | null> {
  const token = readCookie(req, SESSION_COOKIE)
  if (!token) {
    return null
  }

  const db = await getDb()
  const rows = await db.query<{ user_id: string; email: string; name: string; business_id: string }>(
    `select u.id as user_id, u.email, u.name, m.business_id
       from sessions s
       join users u on u.id = s.user_id
       join business_members m on m.user_id = u.id
      where s.token = $1 and s.expires_at > now()
      limit 1`,
    [token],
  )

  const row = rows[0]
  return row
    ? { userId: row.user_id, email: row.email, name: row.name, businessId: row.business_id }
    : null
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const auth = await loadAuth(req)
  if (!auth) {
    res.status(401).json({ error: 'Ikke logget ind' })
    return
  }

  req.auth = auth
  next()
}

// Simpel beskyttelse mod at gætte adgangskoder: 5 forkerte forsøg låser e-mailen i 15 minutter.
const failures = new Map<string, { count: number; until: number }>()

export function isLocked(email: string): boolean {
  const entry = failures.get(email)
  return Boolean(entry && entry.count >= 5 && entry.until > Date.now())
}

export function recordFailure(email: string) {
  const entry = failures.get(email)
  const fresh = !entry || entry.until < Date.now()
  failures.set(email, {
    count: fresh ? 1 : entry.count + 1,
    until: Date.now() + 15 * 60 * 1000,
  })
}

export function clearFailures(email: string) {
  failures.delete(email)
}
