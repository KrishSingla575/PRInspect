import { eq, lt } from 'drizzle-orm'
import { getDb, schema } from '../db/index.js'
import type { Env } from '../types/env.js'

const STATE_TTL_MS = 10 * 60_000
const memoryOAuthStates = new Map<string, { userId: string; expiresAt: number }>()

/**
 * Short-lived, single-use OAuth state storage.
 * Uses PostgreSQL (`oauth_states`) when `DATABASE_URL` is configured,
 * with an in-memory fallback when running without a database.
 */
export async function createOAuthState(env: Env, userId: string): Promise<string> {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  const state = btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')
  const expiresAt = new Date(Date.now() + STATE_TTL_MS)

  const db = getDb(env?.DATABASE_URL)
  if (!db) {
    memoryOAuthStates.set(state, { userId, expiresAt: expiresAt.getTime() })
    return state
  }

  await db.delete(schema.oauthStates).where(lt(schema.oauthStates.expiresAt, new Date()))
  await db.insert(schema.oauthStates).values({ state, userId, expiresAt })
  return state
}

export async function consumeOAuthState(env: Env, state: string): Promise<string | null> {
  if (!state) return null
  const db = getDb(env?.DATABASE_URL)
  if (!db) {
    const entry = memoryOAuthStates.get(state)
    if (!entry) return null
    memoryOAuthStates.delete(state)
    if (Date.now() > entry.expiresAt) return null
    return entry.userId
  }

  const deleted = await db
    .delete(schema.oauthStates)
    .where(eq(schema.oauthStates.state, state))
    .returning()
  const row = deleted[0]
  if (!row || row.expiresAt.getTime() < Date.now()) return null
  return row.userId
}
