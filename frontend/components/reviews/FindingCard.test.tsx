import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import FindingCard, { type Finding } from './FindingCard.js'

describe('FindingCard', () => {
  const sampleFinding: Finding = {
    id: 'f-1',
    title: 'Hardcoded API Credential',
    description: 'Plaintext secret found in source code.',
    severity: 'critical',
    category: 'security',
    file: 'src/api.ts',
    line: 42,
    suggestion: 'Extract into environment variable.',
  }

  it('renders title, description, and severity badge', () => {
    const html = renderToStaticMarkup(<FindingCard finding={sampleFinding} />)
    expect(html).toContain('Hardcoded API Credential')
    expect(html).toContain('Plaintext secret found in source code.')
    expect(html).toContain('critical')
  })

  it('renders category badge and suggestion', () => {
    const html = renderToStaticMarkup(<FindingCard finding={sampleFinding} />)
    expect(html).toContain('Security')
    expect(html).toContain('Suggested fix')
    expect(html).toContain('Extract into environment variable.')
  })

  it('renders file path and line number', () => {
    const html = renderToStaticMarkup(<FindingCard finding={sampleFinding} />)
    expect(html).toContain('src/api.ts')
    expect(html).toContain(':42')
  })

  it('renders as button when onSelect is provided and article when not', () => {
    const articleHtml = renderToStaticMarkup(<FindingCard finding={sampleFinding} />)
    expect(articleHtml).toMatch(/^<article/)

    const buttonHtml = renderToStaticMarkup(<FindingCard finding={sampleFinding} onSelect={() => {}} />)
    expect(buttonHtml).toMatch(/^<button/)
  })
})
