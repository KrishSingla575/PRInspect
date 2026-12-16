import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Env } from '../types/env.js'
import githubRoutes from './github.routes.js'

async function signature(secret: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const digest = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body)))
  return `sha256=${Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('')}`
}

const deliveryIds = [
  '81d8c70f-7796-42e6-ae22-93f18d9188a0',
  '81d8c70f-7796-42e6-ae22-93f18d9188a1',
  '81d8c70f-7796-42e6-ae22-93f18d9188a2',
]

describe('GitHub webhook delivery integration', () => {
  afterEach(() => vi.useRealTimers())

  function environment(): Env {
    return { GITHUB_APP_WEBHOOK_SECRET: 'integration-secret' }
  }

  async function send(env: Env, deliveryId: string, signatureHeader: string) {
    const body = JSON.stringify({ action: 'ping' })
    return githubRoutes.request('/webhook', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-GitHub-Event': 'ping',
        'X-GitHub-Delivery': deliveryId,
        'X-Hub-Signature-256': signatureHeader,
      },
      body,
    }, env)
  }

  it('does not claim a delivery ID until its signature is valid', async () => {
    const env = environment()
    const deliveryId = deliveryIds[0]!
    const invalid = await send(env, deliveryId, 'sha256=' + '0'.repeat(64))
    expect(invalid.status).toBe(401)

    const valid = await send(env, deliveryId, await signature('integration-secret', JSON.stringify({ action: 'ping' })))
    expect(valid.status).toBe(200)
    expect(await valid.json()).toEqual({ received: true })
  })

  it('acknowledges repeated signed deliveries without processing twice', async () => {
    const env = environment()
    const deliveryId = deliveryIds[1]!
    const signed = await signature('integration-secret', JSON.stringify({ action: 'ping' }))
    expect((await send(env, deliveryId, signed)).status).toBe(200)
    const duplicate = await send(env, deliveryId, signed)
    expect(duplicate.status).toBe(202)
    expect(await duplicate.json()).toEqual({ received: true, duplicate: true })
  })

  it('allows only one concurrent signed request to claim a delivery', async () => {
    const env = environment()
    const deliveryId = deliveryIds[2]!
    const signed = await signature('integration-secret', JSON.stringify({ action: 'ping' }))
    const responses = await Promise.all([send(env, deliveryId, signed), send(env, deliveryId, signed)])
    expect(responses.map((response) => response.status).sort()).toEqual([200, 202])
    const bodies = await Promise.all(responses.map((response) => response.json())) as Array<{ duplicate?: boolean }>
    expect(bodies.filter((body) => body.duplicate)).toHaveLength(1)
  })
})
