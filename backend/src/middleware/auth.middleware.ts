import type { MiddlewareHandler } from 'hono'
import type { Env } from '../types/env.js'

export type VerifyResult = {
  userId: string
  email?: string
  name?: string
}

export type AuthContext = {
  Bindings: Env
  Variables: { auth: VerifyResult }
}

function decodeBase64Url(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(input.length / 4) * 4, '=')
  const binary = atob(padded)
  return Uint8Array.from(binary, (c) => c.charCodeAt(0))
}

/**
 * Verifies an HS256 bearer JWT signed with `AUTH_JWT_SECRET`.
 * Replace this middleware when integrating your chosen auth provider
 * (e.g. Clerk, Auth.js, Supabase Auth, or custom session cookies).
 */
async function verifyHs256Jwt(token: string, secret: string): Promise<VerifyResult | null> {
  const parts = token.split('.')
  if (parts.length !== 3) return null
  const [headerB64, payloadB64, sigB64] = parts as [string, string, string]

  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify'],
  )
  const signature = decodeBase64Url(sigB64)
  const signatureBuffer = new ArrayBuffer(signature.byteLength)
  new Uint8Array(signatureBuffer).set(signature)

  const valid = await crypto.subtle.verify(
    'HMAC',
    key,
    signatureBuffer,
    new TextEncoder().encode(`${headerB64}.${payloadB64}`),
  )
  if (!valid) return null

  const payload = JSON.parse(new TextDecoder().decode(decodeBase64Url(payloadB64))) as {
    sub?: string
    userId?: string
    email?: string
    name?: string
    exp?: number
  }
  if (payload.exp && Date.now() >= payload.exp * 1000) return null
  const userId = payload.userId ?? payload.sub
  if (!userId) return null
  return { userId, email: payload.email, name: payload.name }
}

/** Verify the bearer JWT and expose the authenticated user identity to routes. */
export const requireAuth: MiddlewareHandler<AuthContext> = async (c, next) => {
  const envProcess = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
  const secret = c.env?.AUTH_JWT_SECRET ?? envProcess?.env?.AUTH_JWT_SECRET
  if (!secret) {
    return c.json({ error: 'Authentication is not configured (missing AUTH_JWT_SECRET)' }, 501)
  }

  const authorization = c.req.header('Authorization')
  const match = authorization?.match(/^Bearer\s+(.+)$/i)
  const token = match?.[1]?.trim()
  if (!token) return c.json({ error: 'Sign in required' }, 401)

  const result = await verifyHs256Jwt(token, secret).catch(() => null)
  if (!result?.userId) return c.json({ error: 'Sign in required' }, 401)

  c.set('auth', result)
  await next()
}
