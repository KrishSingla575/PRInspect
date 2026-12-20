import type { Env } from '../types/env.js'

export type FindingCategory = 'bug' | 'security' | 'performance' | 'quality' | 'maintainability'
export type FindingSeverity = 'critical' | 'high' | 'medium' | 'low'

export type AnalyzedFinding = {
  category: FindingCategory
  severity: FindingSeverity
  title: string
  description: string
  filePath: string
  lineNumber?: number
  suggestion?: string
  confidence: number
}

export type ReviewResult = {
  summary: string
  findings: AnalyzedFinding[]
  totalFindings: number
  criticalCount: number
  highCount: number
  mediumCount: number
  lowCount: number
  aiProvider: string
}

type ParsedHunkLine = {
  type: 'add' | 'del' | 'normal'
  content: string
  newLineNumber?: number
}

type ParsedFileDiff = {
  filePath: string
  lines: ParsedHunkLine[]
}

export function parseUnifiedDiff(diff: string): ParsedFileDiff[] {
  const files: ParsedFileDiff[] = []
  const rawLines = diff.split('\n')
  let currentFile: ParsedFileDiff | null = null
  let currentNewLine = 0

  for (const line of rawLines) {
    if (line.startsWith('diff --git')) {
      const match = line.match(/diff --git a\/(.+) b\/(.+)/)
      const filePath = match ? match[2] : 'unknown'
      currentFile = { filePath, lines: [] }
      files.push(currentFile)
      continue
    }

    if (line.startsWith('+++ b/')) {
      const filePath = line.substring(6).trim()
      if (currentFile) {
        currentFile.filePath = filePath
      } else {
        currentFile = { filePath, lines: [] }
        files.push(currentFile)
      }
      continue
    }

    if (line.startsWith('@@')) {
      // @@ -1,5 +10,6 @@
      const hunkMatch = line.match(/@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/)
      if (hunkMatch) {
        currentNewLine = parseInt(hunkMatch[1], 10)
      }
      continue
    }

    if (!currentFile) continue

    if (line.startsWith('+') && !line.startsWith('+++')) {
      currentFile.lines.push({
        type: 'add',
        content: line.slice(1),
        newLineNumber: currentNewLine,
      })
      currentNewLine++
    } else if (line.startsWith('-') && !line.startsWith('---')) {
      currentFile.lines.push({
        type: 'del',
        content: line.slice(1),
      })
    } else if (!line.startsWith('\\')) {
      currentFile.lines.push({
        type: 'normal',
        content: line.startsWith(' ') ? line.slice(1) : line,
        newLineNumber: currentNewLine,
      })
      currentNewLine++
    }
  }

  return files
}

interface Rule {
  id: string
  category: FindingCategory
  severity: FindingSeverity
  title: string
  pattern: RegExp
  filePattern?: RegExp
  description: (match: RegExpMatchArray, line: string) => string
  suggestion: string
  confidence: number
}

const REVIEW_RULES: Rule[] = [
  // Security: Secrets & Credentials
  {
    id: 'sec-hardcoded-secret',
    category: 'security',
    severity: 'critical',
    title: 'Potential Hardcoded Secret or API Key',
    pattern: /(?:(?:api_?key|jwt_?secret|private_?key|auth_?token|client_?secret|password|access_?token)\s*[:=]\s*["'][A-Za-z0-9_\-./+=]{16,}["']|ghp_[A-Za-z0-9]{36}|sk_live_[A-Za-z0-9]{24})/i,
    description: () => 'Detected what appears to be a plaintext credential or token in code changes.',
    suggestion: 'Store secrets in environment variables or a secure key manager instead of source code.',
    confidence: 0.95,
  },
  {
    id: 'sec-private-key-pem',
    category: 'security',
    severity: 'critical',
    title: 'Private Key Block in Source Code',
    pattern: /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/,
    description: () => 'A private cryptographic key is committed in the source diff.',
    suggestion: 'Immediately remove the private key, revoke it, and inject it as a secure secret binding.',
    confidence: 0.99,
  },
  // Security: Injection & Execution
  {
    id: 'sec-sql-injection',
    category: 'security',
    severity: 'high',
    title: 'Potential SQL Injection Risk',
    pattern: /(?:SELECT|INSERT|UPDATE|DELETE|DROP|FROM)\b[^;\n]*(?:\$\{.*\}|["']\s*\+\s*[a-zA-Z0-9_$]+|\+\s*["'][^"']*["'])/i,
    description: () => 'String interpolation or manual concatenation detected inside a SQL query statement.',
    suggestion: 'Use parameterized queries or prepared statements ($1, ?) to safely bind parameters.',
    confidence: 0.88,
  },
  {
    id: 'sec-eval-usage',
    category: 'security',
    severity: 'critical',
    title: 'Arbitrary Code Execution via eval()',
    pattern: /\beval\s*\(/,
    description: () => 'Usage of `eval()` enables execution of arbitrary code strings.',
    suggestion: 'Avoid `eval()` completely. Use structured data formats like JSON or safe lookup maps.',
    confidence: 0.98,
  },
  {
    id: 'sec-xss-inner-html',
    category: 'security',
    severity: 'high',
    title: 'Potential Cross-Site Scripting (XSS)',
    pattern: /(?:innerHTML|dangerouslySetInnerHTML)\s*[:=]/,
    description: () => 'Direct HTML insertion can introduce Cross-Site Scripting vulnerabilities if values are untrusted.',
    suggestion: 'Sanitize HTML input using DOMPurify or prefer textContent and safe React JSX children.',
    confidence: 0.85,
  },
  {
    id: 'sec-insecure-random',
    category: 'security',
    severity: 'medium',
    title: 'Insecure Randomness for Security Tokens',
    pattern: /Math\.random\(\).*token|token.*Math\.random\(\)|id.*Math\.random\(\)/i,
    description: () => '`Math.random()` is not cryptographically secure and predictable for sensitive IDs or tokens.',
    suggestion: 'Use `crypto.getRandomValues()` or `crypto.randomUUID()` for secure random generation.',
    confidence: 0.85,
  },
  // Bugs & Correctness
  {
    id: 'bug-nan-comparison',
    category: 'bug',
    severity: 'high',
    title: 'Invalid NaN Comparison',
    pattern: /===?\s*NaN\b|NaN\s*===?/,
    description: () => 'Comparing directly with `NaN` (`=== NaN`) will always evaluate to false in JavaScript.',
    suggestion: 'Use `Number.isNaN(value)` to check for NaN values.',
    confidence: 0.98,
  },
  {
    id: 'bug-assign-in-cond',
    category: 'bug',
    severity: 'high',
    title: 'Assignment in Conditional Expression',
    pattern: /if\s*\(\s*[a-zA-Z0-9_$.]+\s*=\s*[^=]/,
    description: () => 'Detected an assignment operator `=` inside an `if` condition; likely intended `===`.',
    suggestion: 'Replace `=` with `===` or `==`, or move the assignment outside the condition.',
    confidence: 0.9,
  },
  {
    id: 'bug-empty-catch',
    category: 'bug',
    severity: 'medium',
    title: 'Swallowed Error in Empty Catch Block',
    pattern: /catch\s*(?:\([^)]*\))?\s*\{\s*\}/,
    description: () => 'An empty catch block silently suppresses errors, making failures difficult to diagnose.',
    suggestion: 'Log the error or handle it explicitly so unexpected failures are not lost.',
    confidence: 0.92,
  },
  // Performance
  {
    id: 'perf-sync-io',
    category: 'performance',
    severity: 'high',
    title: 'Synchronous I/O in Async Environment',
    pattern: /fs\.(?:readFileSync|writeFileSync|existsSync|readdirSync)\s*\(/,
    description: () => 'Synchronous file system operations block the single-threaded event loop.',
    suggestion: 'Switch to async `fs.promises` equivalents (`readFile`, `writeFile`) to prevent event-loop blocking.',
    confidence: 0.92,
  },
  {
    id: 'perf-regex-in-loop',
    category: 'performance',
    severity: 'medium',
    title: 'RegExp Instantiation Inside Loop',
    pattern: /for\s*\(.*\)\s*\{[^}]*new RegExp\(/,
    description: () => 'Creating new RegExp instances inside a loop incurs repetitive compilation overhead.',
    suggestion: 'Compile the RegExp once outside the loop and reuse it.',
    confidence: 0.8,
  },
  // Code Quality & Maintainability
  {
    id: 'quality-debugger-left',
    category: 'quality',
    severity: 'medium',
    title: 'debugger Statement Left in Code',
    pattern: /\bdebugger;?/,
    description: () => 'A `debugger` statement was left in the code and will pause execution if devtools are open.',
    suggestion: 'Remove debuggers before committing code to production.',
    confidence: 0.99,
  },
  {
    id: 'quality-console-log',
    category: 'quality',
    severity: 'low',
    title: 'Console Log Left in Pull Request',
    pattern: /\bconsole\.log\s*\(/,
    description: () => '`console.log` statements pollute runtime logs in production environments.',
    suggestion: 'Remove debug log calls or use a dedicated logging utility with configurable log levels.',
    confidence: 0.88,
  },
  {
    id: 'quality-any-type',
    category: 'maintainability',
    severity: 'low',
    title: 'Use of any Type in TypeScript',
    pattern: /:\s*any\b|as\s+any\b/,
    filePattern: /\.(?:ts|tsx)$/,
    description: () => 'Using `any` disables TypeScript type checking and safety guarantees.',
    suggestion: 'Use a specific type, `unknown`, or generic parameter instead of `any`.',
    confidence: 0.82,
  },
  {
    id: 'quality-todo-marker',
    category: 'maintainability',
    severity: 'low',
    title: 'Unresolved TODO or FIXME Comment',
    pattern: /\/\/\s*(?:TODO|FIXME|HACK|XXX):?/i,
    description: () => 'Unresolved task marker left in pull request changes.',
    suggestion: 'Address the TODO or track it in your issue management system before merging.',
    confidence: 0.85,
  },
]

export function analyzeDiff(diff: string, context?: { title?: string; description?: string }): ReviewResult {
  const parsedFiles = parseUnifiedDiff(diff)
  const findings: AnalyzedFinding[] = []

  for (const file of parsedFiles) {
    for (const line of file.lines) {
      if (line.type !== 'add') continue

      for (const rule of REVIEW_RULES) {
        if (rule.filePattern && !rule.filePattern.test(file.filePath)) continue

        const match = line.content.match(rule.pattern)
        if (match) {
          findings.push({
            category: rule.category,
            severity: rule.severity,
            title: rule.title,
            description: rule.description(match, line.content),
            filePath: file.filePath,
            lineNumber: line.newLineNumber,
            suggestion: rule.suggestion,
            confidence: rule.confidence,
          })
        }
      }
    }
  }

  // Calculate severity counts
  let criticalCount = 0
  let highCount = 0
  let mediumCount = 0
  let lowCount = 0

  for (const finding of findings) {
    if (finding.severity === 'critical') criticalCount++
    else if (finding.severity === 'high') highCount++
    else if (finding.severity === 'medium') mediumCount++
    else if (finding.severity === 'low') lowCount++
  }

  // Summary generation
  let summary = ''
  if (findings.length === 0) {
    summary = `Clean Pull Request: Analyzed ${parsedFiles.length} file(s) across the diff. No critical bugs, security vulnerabilities, or anti-patterns were detected.`
  } else {
    summary = `Review Completed: Found ${findings.length} issue(s) (${criticalCount} critical, ${highCount} high, ${mediumCount} medium, ${lowCount} low) across ${parsedFiles.length} changed file(s). Review findings below before merging.`
  }

  if (context?.title) {
    summary = `PR "${context.title}": ${summary}`
  }

  return {
    summary,
    findings,
    totalFindings: findings.length,
    criticalCount,
    highCount,
    mediumCount,
    lowCount,
    aiProvider: 'PRInspect Rule & AI Engine',
  }
}

const VALID_CATEGORIES = new Set<FindingCategory>(['bug', 'security', 'performance', 'quality', 'maintainability'])
const VALID_SEVERITIES = new Set<FindingSeverity>(['critical', 'high', 'medium', 'low'])
const MAX_DIFF_CHARS = 40_000

type GeminiResponse = {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>
    }
  }>
}

type GeminiReviewPayload = {
  summary?: string
  findings?: Array<{
    category?: string
    severity?: string
    title?: string
    description?: string
    filePath?: string
    lineNumber?: number | null
    suggestion?: string | null
    confidence?: number
  }>
}

function summarizeSeverityCounts(findings: AnalyzedFinding[]) {
  let criticalCount = 0
  let highCount = 0
  let mediumCount = 0
  let lowCount = 0
  for (const finding of findings) {
    if (finding.severity === 'critical') criticalCount++
    else if (finding.severity === 'high') highCount++
    else if (finding.severity === 'medium') mediumCount++
    else lowCount++
  }
  return { criticalCount, highCount, mediumCount, lowCount }
}

export type CodebaseContextFile = {
  path: string
  content: string
}

/**
 * Runs the built-in static rule engine and, when `GEMINI_API_KEY` is configured,
 * enriches findings and summary using Google Gemini with full codebase context.
 * Gracefully falls back to static rules if the API key is absent or the upstream request fails.
 */
export async function analyzeDiffWithAI(
  diff: string,
  context?: { title?: string; description?: string; files?: CodebaseContextFile[] },
  env?: Env,
): Promise<ReviewResult> {
  const baseline = analyzeDiff(diff, context)
  const envProcess = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
  const apiKey = env?.GEMINI_API_KEY?.trim() || envProcess?.env?.GEMINI_API_KEY?.trim()
  if (!apiKey || !diff.trim()) {
    return baseline
  }

  const model = env?.GEMINI_MODEL?.trim() || envProcess?.env?.GEMINI_MODEL?.trim() || 'gemini-2.5-flash'
  const truncatedDiff = diff.length > MAX_DIFF_CHARS ? `${diff.slice(0, MAX_DIFF_CHARS)}\n... [diff truncated]` : diff
  const contextSection = context?.files?.length
    ? [
        '',
        'Surrounding Codebase Context (full/head file contents for changed files — use this to verify imports, callers, types, and blast radius):',
        ...context.files.map((file) => `--- FILE: ${file.path} ---\n${file.content}`),
      ].join('\n')
    : ''

  const prompt = [
    'You are a senior staff engineer performing a thorough, context-aware Pull Request code review (similar to CodeRabbit).',
    'Analyze both the Unified Diff and the Surrounding Codebase Context below for:',
    '1. Real bugs, edge cases, null/undefined handling, and race conditions',
    '2. Security vulnerabilities (injection, auth bypass, XSS, secret exposure, unsafe execution)',
    '3. Performance bottlenecks and resource leaks',
    '4. Maintainability issues and missing test coverage / test scenarios for new behavior',
    'Do not invent line numbers or file paths that are not in the diff.',
    context?.title ? `PR Title: ${context.title}` : '',
    context?.description ? `PR Description: ${context.description}` : '',
    'Return strict JSON with this exact shape:',
    '{"summary":"concise 2-3 sentence architectural & risk summary","findings":[{"category":"bug|security|performance|quality|maintainability","severity":"critical|high|medium|low","title":"short title","description":"clear explanation referencing surrounding code if relevant","filePath":"path/from/diff","lineNumber":123,"suggestion":"actionable fix or test scenario","confidence":0.9}]}',
    '',
    'Unified Diff:',
    truncatedDiff,
    contextSection,
  ]
    .filter(Boolean)
    .join('\n')

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json',
        },
      }),
    })

    if (!response.ok) {
      console.warn(`[ai-review] Gemini returned HTTP ${response.status}; falling back to static rules`)
      return baseline
    }

    const raw = (await response.json()) as GeminiResponse
    const rawText = raw.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim()
    if (!rawText) return baseline

    const parsed = JSON.parse(rawText) as GeminiReviewPayload
    const aiFindings: AnalyzedFinding[] = []
    for (const item of parsed.findings ?? []) {
      if (!item.title || !item.description || !item.filePath) continue
      const category = VALID_CATEGORIES.has(item.category as FindingCategory)
        ? (item.category as FindingCategory)
        : 'quality'
      const severity = VALID_SEVERITIES.has(item.severity as FindingSeverity)
        ? (item.severity as FindingSeverity)
        : 'medium'
      aiFindings.push({
        category,
        severity,
        title: item.title.slice(0, 480),
        description: item.description,
        filePath: item.filePath,
        lineNumber: typeof item.lineNumber === 'number' && Number.isFinite(item.lineNumber) ? item.lineNumber : undefined,
        suggestion: item.suggestion ?? undefined,
        confidence: typeof item.confidence === 'number' ? Math.max(0, Math.min(1, item.confidence)) : 0.85,
      })
    }

    // Merge static rule findings with Gemini findings without duplicates.
    const merged: AnalyzedFinding[] = [...baseline.findings]
    const seen = new Set(
      merged.map((f) => `${f.filePath}:${f.lineNumber ?? ''}:${f.title.toLowerCase()}`),
    )
    for (const item of aiFindings) {
      const key = `${item.filePath}:${item.lineNumber ?? ''}:${item.title.toLowerCase()}`
      if (!seen.has(key)) {
        seen.add(key)
        merged.push(item)
      }
    }

    const counts = summarizeSeverityCounts(merged)
    return {
      summary: parsed.summary?.trim() || baseline.summary,
      findings: merged,
      totalFindings: merged.length,
      ...counts,
      aiProvider: `Google Gemini (${model}) + Rule Engine`,
    }
  } catch (error) {
    console.warn('[ai-review] Gemini request failed; falling back to static rules:', error instanceof Error ? error.message : String(error))
    return baseline
  }
}
