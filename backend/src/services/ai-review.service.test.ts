import { afterEach, describe, expect, it, vi } from 'vitest'
import { analyzeDiff, analyzeDiffWithAI, parseUnifiedDiff } from './ai-review.service.js'

describe('ai-review.service', () => {
  it('parses unified git diff correctly with file and line numbers', () => {
    const sampleDiff = `diff --git a/src/index.ts b/src/index.ts
index e69de29..d95f3ad 100644
--- a/src/index.ts
+++ b/src/index.ts
@@ -1,3 +1,5 @@
 const a = 1
+const b = 2
+const c = 3
 const d = 4
`
    const files = parseUnifiedDiff(sampleDiff)
    expect(files).toHaveLength(1)
    expect(files[0].filePath).toBe('src/index.ts')
    const addedLines = files[0].lines.filter((l) => l.type === 'add')
    expect(addedLines).toHaveLength(2)
    expect(addedLines[0].content).toBe('const b = 2')
    expect(addedLines[0].newLineNumber).toBe(2)
    expect(addedLines[1].newLineNumber).toBe(3)
  })

  it('detects security issues like eval and SQL injection', () => {
    const diffWithVulnerabilities = `diff --git a/src/server.ts b/src/server.ts
--- a/src/server.ts
+++ b/src/server.ts
@@ -10,1 +10,3 @@
+const query = "SELECT * FROM users WHERE id = " + userId;
+eval(userInput);
`
    const result = analyzeDiff(diffWithVulnerabilities)
    expect(result.totalFindings).toBe(2)
    expect(result.criticalCount).toBeGreaterThanOrEqual(1)

    const evalFinding = result.findings.find((f) => f.title.includes('eval()'))
    expect(evalFinding).toBeDefined()
    expect(evalFinding?.severity).toBe('critical')
    expect(evalFinding?.category).toBe('security')
    expect(evalFinding?.filePath).toBe('src/server.ts')

    const sqlFinding = result.findings.find((f) => f.title.includes('SQL Injection'))
    expect(sqlFinding).toBeDefined()
    expect(sqlFinding?.severity).toBe('high')
  })

  it('detects NaN comparison and debugger statements', () => {
    const diff = `diff --git a/src/math.ts b/src/math.ts
--- a/src/math.ts
+++ b/src/math.ts
@@ -5,1 +5,3 @@
+if (score === NaN) {
+  debugger;
+}
`
    const result = analyzeDiff(diff)
    expect(result.findings.some((f) => f.title.includes('NaN'))).toBe(true)
    expect(result.findings.some((f) => f.title.includes('debugger'))).toBe(true)
  })

  it('returns clean summary when no issues are found', () => {
    const cleanDiff = `diff --git a/src/clean.ts b/src/clean.ts
--- a/src/clean.ts
+++ b/src/clean.ts
@@ -1,2 +1,3 @@
 export function add(a: number, b: number): number {
+  return a + b;
 }
`
    const result = analyzeDiff(cleanDiff, { title: 'Implement add helper' })
    expect(result.totalFindings).toBe(0)
    expect(result.summary).toContain('Clean Pull Request')
    expect(result.summary).toContain('Implement add helper')
  })

  describe('analyzeDiffWithAI', () => {
    afterEach(() => vi.restoreAllMocks())

    it('falls back to static rule engine when GEMINI_API_KEY is not set', async () => {
      const diff = `diff --git a/app.js b/app.js
--- a/app.js
+++ b/app.js
@@ -1,1 +1,2 @@
+eval(input);
`
      const result = await analyzeDiffWithAI(diff, { title: 'Test PR' }, {})
      expect(result.aiProvider).toBe('PRInspect Rule & AI Engine')
      expect(result.criticalCount).toBe(1)
    })

    it('merges Gemini AI findings with static rule findings when GEMINI_API_KEY is configured', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        summary: 'Gemini found a division-by-zero edge case alongside eval().',
                        findings: [
                          {
                            category: 'bug',
                            severity: 'high',
                            title: 'Unhandled division by zero',
                            description: 'Dividing without checking if denominator is zero returns Infinity.',
                            filePath: 'app.js',
                            lineNumber: 3,
                            suggestion: 'Guard against b === 0 before dividing.',
                            confidence: 0.91,
                          },
                        ],
                      }),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )

      const diff = `diff --git a/app.js b/app.js
--- a/app.js
+++ b/app.js
@@ -1,1 +1,3 @@
+eval(input);
+const ratio = a / b;
`
      const result = await analyzeDiffWithAI(
        diff,
        {
          title: 'Calc PR',
          files: [{ path: 'app.js', content: 'export function divide(a, b) {\n  return a / b;\n}' }],
        },
        { GEMINI_API_KEY: 'test-key' },
      )
      expect(result.aiProvider).toContain('Google Gemini')
      expect(result.totalFindings).toBe(2)
      expect(result.criticalCount).toBe(1)
      expect(result.highCount).toBe(1)
      expect(result.summary).toContain('division-by-zero')
      const sentBody = JSON.parse(String(fetchSpy.mock.calls[0]?.[1]?.body)) as {
        contents: Array<{ parts: Array<{ text: string }> }>
      }
      expect(sentBody.contents[0]?.parts[0]?.text).toContain('--- FILE: app.js ---')
    })
  })
})
