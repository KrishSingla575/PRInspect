import { Hono } from 'hono'
import { requireAuth } from '../middleware/auth.middleware.js'
import type { AuthContext } from '../middleware/auth.middleware.js'
import { createInstallationToken, fetchPullRequestDiff } from '../services/github-app.service.js'
import { githubRecords, stableRecordId } from '../services/github-records.service.js'
import { analyzeDiff, type FindingCategory, type FindingSeverity } from '../services/ai-review.service.js'
import { jsonError, ownedPullRequest, type PullRequestData } from './github.routes.js'

export type ReviewRecordData = {
  repositoryId: string
  pullRequestId: string
  status: 'queued' | 'running' | 'completed' | 'failed'
  summary?: string
  totalFindings: number
  criticalCount: number
  highCount: number
  mediumCount: number
  lowCount: number
  aiProvider?: string
}

export type FindingRecordData = {
  reviewId: string
  category: FindingCategory
  severity: FindingSeverity
  title: string
  description: string
  filePath: string
  lineNumber?: number | null
  suggestion?: string | null
  confidence?: number
}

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

    let diff = ''
    try {
      const body = (await c.req.json().catch(() => null)) as { diff?: string } | null
      if (body?.diff && typeof body.diff === 'string') {
        diff = body.diff
      }
    } catch {
      // Body parsing optional
    }

    if (!diff) {
      const token = await createInstallationToken(c.env, owned.connection.connection.data.installationId)
      const { owner, name } = owned.repository.data
      const prNumber = owned.pullRequest.data.number

      // Fetch pull request diff from GitHub
      diff = await fetchPullRequestDiff(token, owner, name, prNumber)
    }

    // Run AI / rule code review analysis
    const analysis = analyzeDiff(diff, {
      title: owned.pullRequest.data.title,
      description: owned.pullRequest.data.description ?? undefined,
    })

    const reviewId = await stableRecordId('rev', owned.pullRequest.recordId)

    const reviewData: ReviewRecordData = {
      repositoryId: owned.repository.recordId,
      pullRequestId: owned.pullRequest.recordId,
      status: 'completed',
      summary: analysis.summary,
      totalFindings: analysis.totalFindings,
      criticalCount: analysis.criticalCount,
      highCount: analysis.highCount,
      mediumCount: analysis.mediumCount,
      lowCount: analysis.lowCount,
      aiProvider: analysis.aiProvider,
    }

    await owned.records.put('reviews', reviewId, reviewData)

    // Persist all findings
    const findings = await Promise.all(
      analysis.findings.map(async (f, index) => {
        const findingId = await stableRecordId('fnd', reviewId, String(index))
        const findingData: FindingRecordData = {
          reviewId,
          category: f.category,
          severity: f.severity,
          title: f.title,
          description: f.description,
          filePath: f.filePath,
          lineNumber: f.lineNumber ?? null,
          suggestion: f.suggestion ?? null,
          confidence: f.confidence,
        }
        await owned.records.put('findings', findingId, findingData)
        return {
          recordId: findingId,
          createdBy: owned.userId,
          data: findingData,
        }
      })
    )

    const savedReview = await owned.records.get<ReviewRecordData>('reviews', reviewId)

    return c.json({
      review: savedReview ?? { recordId: reviewId, createdBy: owned.userId, data: reviewData },
      findings,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not generate review'
    return jsonError(c, message, 500)
  }
})

export default router
