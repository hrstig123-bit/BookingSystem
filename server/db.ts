import { readFile, mkdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

type Row = Record<string, unknown>

export type Db = {
  query<T extends Row = Row>(sql: string, params?: unknown[]): Promise<T[]>
  exec(sql: string): Promise<void>
}

const here = path.dirname(fileURLToPath(import.meta.url))

async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL

  // På Railway: rigtig Postgres via DATABASE_URL.
  if (url) {
    const { default: pg } = await import('pg')
    const pool = new pg.Pool({
      connectionString: url,
      ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
    })

    return {
      async query(sql, params = []) {
        const result = await pool.query(sql, params)
        return result.rows
      },
      async exec(sql) {
        await pool.query(sql)
      },
    }
  }

  // Lokalt uden DATABASE_URL: en indbygget Postgres i mappen .data/
  const dataDir = path.resolve(here, '..', '.data', 'pglite')
  await mkdir(dataDir, { recursive: true })
  const { PGlite } = await import('@electric-sql/pglite')
  const lite = new PGlite(dataDir)

  return {
    async query(sql, params = []) {
      const result = await lite.query(sql, params)
      return result.rows as never
    },
    async exec(sql) {
      await lite.exec(sql)
    },
  }
}

let dbPromise: Promise<Db> | null = null

export function getDb(): Promise<Db> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await connect()
      const schema = await readFile(path.join(here, 'schema.sql'), 'utf8')
      await db.exec(schema)
      return db
    })()
  }

  return dbPromise
}
