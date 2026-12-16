import type { Env } from '../types/env.js'

const STATE_TTL_MS = 10 * 60_000
const oauthStates = new Map<string, { userId: string; expiresAt: number }>()

/**
 * Short-lived, single-use OAuth state storage.
 * For multi-instance production deployments, back this with Redis or your database.
 */
export async function createOAuthState(_env: Env, userId: string): Promise<string> {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  const state = btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')
  oauthStates.set(state, { userId, expiresAt: Date.now() + STATE_TTL_MS })
  return state
}

export async function consumeOAuthState(_env: Env, state: string): Promise<string | null> {
  const entry = oauthStates.get(state)
  if (!entry) return null
  oauthStates.delete(state)
  if (Date.now() > entry.expiresAt) return null
  return entry.userId
}
