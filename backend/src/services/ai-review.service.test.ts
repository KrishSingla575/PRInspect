import { describe, expect, it } from 'vitest'
import { analyzeDiff, parseUnifiedDiff } from './ai-review.service.js'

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
})
