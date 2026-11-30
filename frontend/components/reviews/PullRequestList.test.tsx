import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import PullRequestList, { type PullRequest } from './PullRequestList.js'

describe('PullRequestList', () => {
  const samplePRs: PullRequest[] = [
    {
      id: 'pr-1',
      title: 'Fix authentication token expiry',
      number: 142,
      repository: 'owner/repo',
      author: 'octocat',
      branch: 'fix/token → main',
      updatedAt: '2026-11-30',
      state: 'open',
    },
  ]

  it('renders pull request title, number, author, and branch', () => {
    const html = renderToStaticMarkup(<PullRequestList pullRequests={samplePRs} />)
    expect(html).toContain('Fix authentication token expiry')
    expect(html).toContain('#142')
    expect(html).toContain('octocat')
    expect(html).toContain('fix/token → main')
    expect(html).toContain('open')
  })

  it('renders loading placeholder skeleton when loading is true', () => {
    const html = renderToStaticMarkup(<PullRequestList pullRequests={[]} loading />)
    expect(html).toContain('Loading pull requests')
    expect(html).toContain('animate-pulse')
  })

  it('renders empty state when no pull requests exist', () => {
    const html = renderToStaticMarkup(<PullRequestList pullRequests={[]} />)
    expect(html).toContain('No pull requests to show')
  })

  it('renders error message when error is provided', () => {
    const html = renderToStaticMarkup(<PullRequestList pullRequests={[]} error="API rate limit exceeded" />)
    expect(html).toContain('Pull requests could not be loaded')
    expect(html).toContain('API rate limit exceeded')
  })
})
