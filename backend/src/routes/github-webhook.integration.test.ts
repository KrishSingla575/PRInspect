import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Env } from '../types/env.js'
import { githubRecords, stableRecordId } from '../services/github-records.service.js'
import * as reviewRunner from '../services/review-runner.service.js'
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
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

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

  it('auto-triggers PR sync and code review on pull_request opened webhooks', async () => {
    const env = environment()
    const userId = 'usr_webhook_test'
    const records = githubRecords(env, userId)
    await records.put('github_connections', await stableRecordId('ghc', userId), {
      installationId: '9911',
      accountLogin: 'krish',
      accountType: 'User',
      status: 'connected',
      connectedAt: new Date().toISOString(),
    })
    const repoRecordId = await stableRecordId('ghr', userId, '777')
    await records.put('repositories', repoRecordId, {
      githubRepositoryId: '777',
      owner: 'krish',
      name: 'Simple_Calculator',
      fullName: 'krish/Simple_Calculator',
      htmlUrl: 'https://github.com/krish/Simple_Calculator',
      defaultBranch: 'main',
      selected: true,
    })

    const runnerSpy = vi.spyOn(reviewRunner, 'runAndPersistPullRequestReview').mockResolvedValue({
      review: {
        recordId: 'rev_mock',
        createdBy: userId,
        data: {
          repositoryId: repoRecordId,
          pullRequestId: 'pr_mock',
          status: 'completed',
          summary: 'Auto review complete',
          totalFindings: 0,
          criticalCount: 0,
          highCount: 0,
          mediumCount: 0,
          lowCount: 0,
        },
      },
      findings: [],
    })

    const body = JSON.stringify({
      action: 'opened',
      installation: { id: 9911 },
      repository: { id: 777, name: 'Simple_Calculator', owner: { login: 'krish' } },
      pull_request: {
        id: 5001,
        number: 12,
        title: 'Auto review PR',
        body: 'Testing webhook trigger',
        state: 'open',
        merged_at: null,
        html_url: 'https://github.com/krish/Simple_Calculator/pull/12',
        updated_at: new Date().toISOString(),
        user: { login: 'krish' },
        head: { ref: 'feature/auto', sha: 'abc123' },
        base: { ref: 'main' },
      },
    })
    const deliveryId = '81d8c70f-7796-42e6-ae22-93f18d9188a9'
    const res = await githubRoutes.request(
      '/webhook',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-GitHub-Event': 'pull_request',
          'X-GitHub-Delivery': deliveryId,
          'X-Hub-Signature-256': await signature('integration-secret', body),
        },
        body,
      },
      env,
    )

    expect(res.status).toBe(200)
    expect(runnerSpy).toHaveBeenCalledTimes(1)
    expect(runnerSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        userId,
        prNumber: 12,
        headRef: 'abc123',
        owner: 'krish',
        repo: 'Simple_Calculator',
      }),
    )
  })
})
