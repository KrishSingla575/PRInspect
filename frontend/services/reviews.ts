import { apiRequest } from './api'
import type { Finding } from '../components/reviews/FindingCard'

export type ReviewRecord = {
  recordId: string
  createdBy: string
  data: {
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
}

export type FindingRecord = {
  recordId: string
  createdBy: string
  data: {
    reviewId: string
    category: 'bug' | 'security' | 'performance' | 'quality' | 'maintainability'
    severity: 'critical' | 'high' | 'medium' | 'low'
    title: string
    description: string
    filePath: string
    lineNumber?: number | null
    suggestion?: string | null
    confidence?: number
  }
}

export type ReviewResponse = {
  review: ReviewRecord | null
  findings: FindingRecord[]
}

export function mapFindingRecordToFinding(record: FindingRecord): Finding {
  return {
    id: record.recordId,
    title: record.data.title,
    description: record.data.description,
    severity: record.data.severity,
    file: record.data.filePath,
    line: record.data.lineNumber ?? undefined,
    category: record.data.category,
    suggestion: record.data.suggestion ?? undefined,
  }
}

export async function fetchReviewForPullRequest(pullRequestId: string): Promise<ReviewResponse> {
  return apiRequest<ReviewResponse>(`/api/reviews/pull-request/${encodeURIComponent(pullRequestId)}`)
}

export async function triggerPullRequestReview(pullRequestId: string, diff?: string): Promise<ReviewResponse> {
  return apiRequest<ReviewResponse>(`/api/reviews/pull-request/${encodeURIComponent(pullRequestId)}`, {
    method: 'POST',
    body: diff ? JSON.stringify({ diff }) : undefined,
  })
}

export async function listAllReviews(): Promise<{ reviews: ReviewRecord[] }> {
  return apiRequest<{ reviews: ReviewRecord[] }>('/api/reviews')
}
