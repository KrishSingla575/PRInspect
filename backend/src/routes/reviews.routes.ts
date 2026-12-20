import { Hono } from 'hono'
import { requireAuth } from '../middleware/auth.middleware.js'
import type { AuthContext } from '../middleware/auth.middleware.js'
import { githubRecords, stableRecordId } from '../services/github-records.service.js'
import {
  runAndPersistPullRequestReview,
  type FindingRecordData,
  type ReviewRecordData,
} from '../services/review-runner.service.js'
import { jsonError, ownedPullRequest, type PullRequestData } from './github.routes.js'

export type { FindingRecordData, ReviewRecordData }

const router = new Hono<AuthContext>()

// List all reviews for the current user
router.get('/', requireAuth, async (c) => {
  try {
    const userId = c.get('auth').userId
    const records = githubRecords(c.env, userId, c.req.raw.signal)
    const reviews = await records.query<ReviewRecordData>('reviews')
    return c.json({ reviews })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not list reviews'
    return jsonError(c, message, 500)
  }
})

// Get review and findings for a specific pull request
router.get('/pull-request/:recordId', requireAuth, async (c) => {
  try {
    const userId = c.get('auth').userId
    const recordId = c.req.param('recordId')
    const records = githubRecords(c.env, userId, c.req.raw.signal)

    const pullRequest = await records.get<PullRequestData>('pull_requests', recordId)
    if (!pullRequest || pullRequest.createdBy !== userId) {
      return jsonError(c, 'Pull request not found', 404)
    }

    const reviewId = await stableRecordId('rev', recordId)
    const review = await records.get<ReviewRecordData>('reviews', reviewId)

    if (!review) {
      return c.json({ review: null, findings: [] })
    }

    const findings = await records.query<FindingRecordData>('findings', { reviewId })
    return c.json({ review, findings })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not load review'
    return jsonError(c, message, 500)
  }
})

// Trigger a new AI code review for a pull request
router.post('/pull-request/:recordId', requireAuth, async (c) => {
  try {
    const owned = await ownedPullRequest(c)
    if (!owned) {
      return jsonError(c, 'Pull request not found or not connected', 404)
    }

    let diffOverride = ''
    try {
      const body = (await c.req.json().catch(() => null)) as { diff?: string } | null
      if (body?.diff && typeof body.diff === 'string') {
        diffOverride = body.diff
      }
    } catch {
      // Body parsing optional
    }

    const result = await runAndPersistPullRequestReview({
      env: c.env,
      userId: owned.userId,
      signal: c.req.raw.signal,
      installationId: owned.connection.connection.data.installationId,
      repositoryRecordId: owned.repository.recordId,
      owner: owned.repository.data.owner,
      repo: owned.repository.data.name,
      pullRequestRecordId: owned.pullRequest.recordId,
      prNumber: owned.pullRequest.data.number,
      title: owned.pullRequest.data.title,
      description: owned.pullRequest.data.description,
      headRef: owned.pullRequest.data.sourceBranch,
      diffOverride: diffOverride || undefined,
    })

    return c.json(result)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not generate review'
    return jsonError(c, message, 500)
  }
})

export default router
