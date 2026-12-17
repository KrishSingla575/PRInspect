import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import * as schema from './schema.js'

export type Database = NodePgDatabase<typeof schema>

let cachedUrl: string | null = null
let cachedDb: Database | null = null

export function resolveDatabaseUrl(envDatabaseUrl?: string): string | undefined {
  const url = envDatabaseUrl ?? process.env.DATABASE_URL
  return url?.trim() || undefined
}

/**
 * Returns a shared Drizzle PostgreSQL client when `DATABASE_URL` is configured,
 * or `null` when running without a database (e.g. unit tests).
 */
export function getDb(envDatabaseUrl?: string): Database | null {
  const url = resolveDatabaseUrl(envDatabaseUrl)
  if (!url) return null
  if (cachedDb && cachedUrl === url) return cachedDb

  const pool = new Pool({
    connectionString: url,
    max: 10,
  })
  cachedUrl = url
  cachedDb = drizzle(pool, { schema })
  return cachedDb
}

export { schema }
