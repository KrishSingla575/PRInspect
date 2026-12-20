import 'dotenv/config'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import customRoutes from './src/routes/index.js'
import type { Env } from './src/types/env.js'

const app = new Hono<{ Bindings: Env }>()

app.use('/api/*', cors())

app.get('/api/health', (c) => {
  return c.json({
    ok: true,
    service: 'prinspect-api',
    timestamp: new Date().toISOString(),
  })
})

app.route('/', customRoutes)

// Serve built frontend assets when running in production (after `npm run build`).
const distDir = join(process.cwd(), 'dist')
if (process.env.NODE_ENV === 'production' && existsSync(distDir)) {
  app.use('/*', serveStatic({ root: './dist' }))
  app.get('*', (c) => {
    const spaFile = existsSync(join(distDir, '_spa.html'))
      ? join(distDir, '_spa.html')
      : join(distDir, 'index.html')
    return c.html(readFileSync(spaFile, 'utf8'))
  })
}

function loadEnv(): Env {
  return {
    DATABASE_URL: process.env.DATABASE_URL,
    AUTH_JWT_SECRET: process.env.AUTH_JWT_SECRET,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    GEMINI_MODEL: process.env.GEMINI_MODEL,
    GITHUB_APP_ID: process.env.GITHUB_APP_ID,
    GITHUB_APP_CLIENT_ID: process.env.GITHUB_APP_CLIENT_ID,
    GITHUB_APP_CLIENT_SECRET: process.env.GITHUB_APP_CLIENT_SECRET,
    GITHUB_APP_PRIVATE_KEY: process.env.GITHUB_APP_PRIVATE_KEY?.replace(/\\n/g, '\n'),
    GITHUB_APP_SLUG: process.env.GITHUB_APP_SLUG,
    GITHUB_APP_WEBHOOK_SECRET: process.env.GITHUB_APP_WEBHOOK_SECRET,
  }
}

const port = Number(process.env.PORT ?? 3001)

serve(
  {
    fetch: (request) => app.fetch(request, loadEnv()),
    port,
  },
  (info) => {
    console.log(`[prinspect] API server listening on http://localhost:${info.port}`)
  },
)

export default app
