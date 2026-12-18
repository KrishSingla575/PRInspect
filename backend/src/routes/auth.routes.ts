import { Hono } from 'hono'
import { eq } from 'drizzle-orm'
import { getDb, schema } from '../db/index.js'
import { requireAuth, type AuthContext } from '../middleware/auth.middleware.js'
import type { Env } from '../types/env.js'

type StoredUser = {
  id: string
  email: string
  name: string
  passwordHash: string
}

const memoryUsers = new Map<string, StoredUser>()

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')
}

function getJwtSecret(env?: Env): string | undefined {
  const envProcess = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
  return env?.AUTH_JWT_SECRET?.trim() || envProcess?.env?.AUTH_JWT_SECRET?.trim() || undefined
}

async function hashPassword(password: string, existingSalt?: Uint8Array): Promise<string> {
  const salt = existingSalt ?? crypto.getRandomValues(new Uint8Array(16))
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  const saltBuffer = new ArrayBuffer(salt.byteLength)
  new Uint8Array(saltBuffer).set(salt)
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBuffer, iterations: 100_000, hash: 'SHA-256' },
    keyMaterial,
    256,
  )
  return `${toBase64Url(salt)}.${toBase64Url(new Uint8Array(bits))}`
}

async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const [saltB64] = storedHash.split('.')
  if (!saltB64) return false
  const padded = saltB64.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(saltB64.length / 4) * 4, '=')
  const binary = atob(padded)
  const salt = Uint8Array.from(binary, (c) => c.charCodeAt(0))
  const computed = await hashPassword(password, salt)
  if (computed.length !== storedHash.length) return false
  let diff = 0
  for (let i = 0; i < computed.length; i++) {
    diff |= computed.charCodeAt(i) ^ storedHash.charCodeAt(i)
  }
  return diff === 0
}

async function signHs256Jwt(payload: { sub: string; email: string; name: string }, secret: string): Promise<string> {
  const header = toBase64Url(new TextEncoder().encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })))
  const exp = Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60
  const body = toBase64Url(new TextEncoder().encode(JSON.stringify({ ...payload, exp })))
  const message = `${header}.${body}`
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message)))
  return `${message}.${toBase64Url(sig)}`
}

async function findUserByEmail(env: Env, email: string): Promise<StoredUser | null> {
  const db = getDb(env?.DATABASE_URL)
  if (!db) {
    return memoryUsers.get(email) ?? null
  }
  const rows = await db.select().from(schema.users).where(eq(schema.users.email, email)).limit(1)
  return rows[0] ?? null
}

async function createUser(env: Env, user: StoredUser): Promise<void> {
  const db = getDb(env?.DATABASE_URL)
  if (!db) {
    memoryUsers.set(user.email, user)
    return
  }
  await db.insert(schema.users).values(user)
}

const router = new Hono<AuthContext>()

router.post('/register', async (c) => {
  const secret = getJwtSecret(c.env)
  if (!secret) {
    return c.json({ error: 'Authentication is not configured (set AUTH_JWT_SECRET in .env)' }, 501)
  }

  const body = (await c.req.json().catch(() => null)) as { name?: unknown; email?: unknown; password?: unknown } | null
  const name = typeof body?.name === 'string' ? body.name.trim() : ''
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = typeof body?.password === 'string' ? body.password : ''

  if (!name) return c.json({ error: 'Name is required' }, 400)
  if (!email || !email.includes('@')) return c.json({ error: 'Valid email is required' }, 400)
  if (password.length < 6) return c.json({ error: 'Password must be at least 6 characters' }, 400)

  const existing = await findUserByEmail(c.env, email)
  if (existing) return c.json({ error: 'An account with this email already exists' }, 409)

  const id = `usr_${crypto.randomUUID().replace(/-/g, '')}`
  const passwordHash = await hashPassword(password)
  await createUser(c.env, { id, email, name, passwordHash })

  const token = await signHs256Jwt({ sub: id, email, name }, secret)
  return c.json({ token, user: { userId: id, email, name } }, 201)
})

router.post('/login', async (c) => {
  const secret = getJwtSecret(c.env)
  if (!secret) {
    return c.json({ error: 'Authentication is not configured (set AUTH_JWT_SECRET in .env)' }, 501)
  }

  const body = (await c.req.json().catch(() => null)) as { email?: unknown; password?: unknown } | null
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = typeof body?.password === 'string' ? body.password : ''

  if (!email || !password) return c.json({ error: 'Email and password are required' }, 400)

  const user = await findUserByEmail(c.env, email)
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    return c.json({ error: 'Invalid email or password' }, 401)
  }

  const token = await signHs256Jwt({ sub: user.id, email: user.email, name: user.name }, secret)
  return c.json({ token, user: { userId: user.id, email: user.email, name: user.name } })
})

router.get('/me', requireAuth, (c) => {
  return c.json({ user: c.get('auth') })
})

export default router
