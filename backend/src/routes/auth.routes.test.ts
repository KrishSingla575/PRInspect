import { describe, expect, it } from 'vitest'
import type { Env } from '../types/env.js'
import routes from './index.js'

const testEnv: Env = {
  AUTH_JWT_SECRET: 'test-jwt-secret-for-unit-tests',
}

describe('Auth routes', () => {
  it('registers a user, logs in, and returns profile on /api/auth/me', async () => {
    const email = `krish-${Date.now()}@example.com`

    const registerRes = await routes.request(
      '/api/auth/register',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Krish', email, password: 'password123' }),
      },
      testEnv,
    )
    expect(registerRes.status).toBe(201)
    const registerData = (await registerRes.json()) as { token: string; user: { email: string; name: string } }
    expect(registerData.token).toBeTruthy()
    expect(registerData.user.email).toBe(email)

    const loginRes = await routes.request(
      '/api/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: 'password123' }),
      },
      testEnv,
    )
    expect(loginRes.status).toBe(200)
    const loginData = (await loginRes.json()) as { token: string }
    expect(loginData.token).toBeTruthy()

    const meRes = await routes.request(
      '/api/auth/me',
      {
        headers: { Authorization: `Bearer ${loginData.token}` },
      },
      testEnv,
    )
    expect(meRes.status).toBe(200)
    const meData = (await meRes.json()) as { user: { email: string; name: string } }
    expect(meData.user.email).toBe(email)
    expect(meData.user.name).toBe('Krish')
  })

  it('rejects invalid credentials on /api/auth/login', async () => {
    const res = await routes.request(
      '/api/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'missing@example.com', password: 'wrongpassword' }),
      },
      testEnv,
    )
    expect(res.status).toBe(401)
  })
})
