import { analyzeDiffWithAI, parseUnifiedDiff, type FindingCategory, type FindingSeverity } from './ai-review.service.js'
import { createInstallationToken, fetchCodebaseContext, fetchPullRequestDiff } from './github-app.service.js'
import { githubRecords, stableRecordId, type RecordEnvelope } from './github-records.service.js'
import type { Env } from '../types/env.js'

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

export interface RunPullRequestReviewInput {
  env: Env
  userId: string
  signal?: AbortSignal
  installationId: string
  repositoryRecordId: string
  owner: string
  repo: string
  pullRequestRecordId: string
  prNumber: number
  title: string
  description?: string | null
  headRef: string
  diffOverride?: string
}

/**
 * Shared review execution pipeline used by both the manual `/api/reviews`
 * endpoint and automatic GitHub `pull_request` webhook triggers.
 */
export async function runAndPersistPullRequestReview(input: RunPullRequestReviewInput): Promise<{
  review: RecordEnvelope<ReviewRecordData>
  findings: Array<RecordEnvelope<FindingRecordData>>
}> {
  const records = githubRecords(input.env, input.userId, input.signal)
  let diff = input.diffOverride ?? ''
  let codebaseFiles: Array<{ path: string; content: string }> = []

  if (!diff) {
    const token = await createInstallationToken(input.env, input.installationId)
    diff = await fetchPullRequestDiff(token, input.owner, input.repo, input.prNumber)

    const changedPaths = Array.from(
      new Set(parseUnifiedDiff(diff).map((file) => file.filePath).filter((path) => path && path !== 'unknown')),
    )
    if (changedPaths.length > 0 && input.headRef) {
      codebaseFiles = await fetchCodebaseContext(token, input.owner, input.repo, input.headRef, changedPaths)
    }
  }

  const analysis = await analyzeDiffWithAI(
    diff,
    {
      title: input.title,
      description: input.description ?? undefined,
      files: codebaseFiles,
    },
    input.env,
  )

  const reviewId = await stableRecordId('rev', input.pullRequestRecordId)
  const reviewData: ReviewRecordData = {
    repositoryId: input.repositoryRecordId,
    pullRequestId: input.pullRequestRecordId,
    status: 'completed',
    summary: analysis.summary,
    totalFindings: analysis.totalFindings,
    criticalCount: analysis.criticalCount,
    highCount: analysis.highCount,
    mediumCount: analysis.mediumCount,
    lowCount: analysis.lowCount,
    aiProvider: analysis.aiProvider,
  }

  await records.put('reviews', reviewId, reviewData)

  // Remove stale findings from previous review runs on this PR before persisting new ones.
  const previousFindings = await records.query<FindingRecordData>('findings', { reviewId })
  await Promise.all(previousFindings.map((item) => records.remove('findings', item.recordId)))

  const findings = await Promise.all(
    analysis.findings.map(async (finding, index) => {
      const findingId = await stableRecordId('fnd', reviewId, String(index))
      const findingData: FindingRecordData = {
        reviewId,
        category: finding.category,
        severity: finding.severity,
        title: finding.title,
        description: finding.description,
        filePath: finding.filePath,
        lineNumber: finding.lineNumber ?? null,
        suggestion: finding.suggestion ?? null,
        confidence: finding.confidence,
      }
      await records.put('findings', findingId, findingData)
      return {
        recordId: findingId,
        createdBy: input.userId,
        data: findingData,
      }
    }),
  )

  const savedReview = await records.get<ReviewRecordData>('reviews', reviewId)
  return {
    review: savedReview ?? { recordId: reviewId, createdBy: input.userId, data: reviewData },
    findings,
  }
}
