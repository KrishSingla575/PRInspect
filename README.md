# PRInspect

**Automated GitHub Pull Request Code Review Platform**

PRInspect connects to your GitHub repositories through a GitHub App, lets you browse Pull Requests and inspect unified diffs, and generates structured code review findings categorized by severity (`critical`, `high`, `medium`, `low`) and type (`security`, `bug`, `performance`, `quality`, `maintainability`).

---

## Features

- **GitHub App Integration:** OAuth authorization + installation verification, installation access token minting (RS256 App JWT), and HMAC-SHA256 signed webhook handling (`installation`, `installation_repositories`).
- **Repository Management:** Browse repositories accessible to your GitHub App installation and select which ones to track in your workspace.
- **Pull Request Browser & Diff Viewer:** Sync open/closed/merged Pull Requests from GitHub and inspect file-by-file diffs.
- **Automated Code Review Engine:** Parses unified diffs and flags hardcoded secrets, private keys, SQL injection risks, unsafe execution patterns, quality issues, and more with line numbers and suggested fixes.
- **Workspace Dashboard:** Overview of connected repositories, tracked pull requests, completed reviews, critical findings, and recent activity.
- **PostgreSQL Persistence:** Relational schema managed with Drizzle ORM (`pg`), supporting Neon, Supabase, Railway, or local PostgreSQL.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, React Router v7, Lucide Icons
- **Backend:** Node.js, Hono, `@hono/node-server`
- **Database:** PostgreSQL (`pg` + Drizzle ORM / Drizzle Kit)
- **GitHub Integration:** GitHub App REST API & Webhooks (Web Crypto RS256 JWT + HMAC-SHA256 verification)
- **Testing & Quality:** Vitest, TypeScript (`tsc --noEmit`), ESLint

---

## Project Structure

```text
PRInspect/
├── backend/
│   ├── server.ts                  # Node.js + Hono HTTP server entrypoint
│   └── src/
│       ├── db/
│       │   ├── index.ts           # PostgreSQL pool & Drizzle client
│       │   └── schema.ts          # Drizzle PostgreSQL tables
│       ├── middleware/
│       │   └── auth.middleware.ts # HS256 Bearer JWT verification
│       ├── routes/
│       │   ├── index.ts           # Route aggregator (/api/me, /api/github, /api/reviews)
│       │   ├── github.routes.ts   # GitHub App OAuth, repos, PRs, diffs, webhooks
│       │   └── reviews.routes.ts  # Trigger & query PR code reviews and findings
│       ├── services/
│       │   ├── ai-review.service.ts
│       │   ├── github-app.service.ts
│       │   ├── github-oauth-state.service.ts
│       │   ├── github-records.service.ts
│       │   └── github-webhook-delivery.service.ts
│       └── types/
│           └── env.ts             # Environment bindings type
├── frontend/
│   ├── components/                # UI primitives, layout, auth context, review & repo cards
│   ├── pages/                     # Overview, Repositories, Reviews, Settings
│   ├── services/                  # API client & review helpers
│   └── types/                     # Shared frontend TypeScript types
├── src/                           # Vite client entry, Generouted router & global styles
├── drizzle.config.ts              # Drizzle Kit configuration
├── vite.config.ts                 # Vite configuration (with /api proxy to :3001)
└── vitest.config.ts               # Vitest unit test configuration
```

---

## Getting Started

### Prerequisites

- **Node.js** `>= 22.15` (v22, v24, or v26)
- **PostgreSQL** database (e.g., [Neon](https://neon.tech), [Supabase](https://supabase.com), Railway, or local Postgres)
- A **GitHub App** configured with:
  - Repository permissions: `Metadata: Read-only`, `Pull requests: Read-only`
  - Callback URL: `http://localhost:5173/api/github/installations/callback` (or your production domain)
  - Webhook URL (optional): `https://<your-domain>/api/github/webhook`

### 1. Install Dependencies

```sh
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and fill in your values:

```sh
cp .env.example .env
```

| Variable | Description |
| --- | --- |
| `PORT` | Backend API port (default: `3001`) |
| `SITE_ORIGIN` | Frontend origin used for prerendering/canonicals (default: `http://localhost:5173`) |
| `DATABASE_URL` | PostgreSQL connection string (`postgresql://...`) |
| `AUTH_JWT_SECRET` | Secret used to verify HS256 Bearer JWTs |
| `GITHUB_APP_ID` | GitHub App ID |
| `GITHUB_APP_CLIENT_ID` | GitHub App OAuth Client ID |
| `GITHUB_APP_CLIENT_SECRET` | GitHub App OAuth Client Secret |
| `GITHUB_APP_PRIVATE_KEY` | PKCS#8 PEM private key (`-----BEGIN PRIVATE KEY-----...`) |
| `GITHUB_APP_SLUG` | GitHub App URL slug |
| `GITHUB_APP_WEBHOOK_SECRET` | Webhook secret for `X-Hub-Signature-256` verification |

### 3. Push Database Schema

```sh
npm run db:push
```

This creates the 7 PostgreSQL tables defined in `backend/src/db/schema.ts`:
`github_connections`, `repositories`, `pull_requests`, `reviews`, `findings`, `oauth_states`, and `webhook_deliveries`.

### 4. Run Locally

Start the backend API server and the Vite frontend dev server in two terminals:

```sh
# Terminal 1 — Backend API (http://localhost:3001)
npm run dev:server

# Terminal 2 — Frontend (http://localhost:5173, proxies /api/* to :3001)
npm run dev
```

### 5. Production Build & Start

```sh
npm run build
npm start
```

When `NODE_ENV=production` is set (`npm start`), `backend/server.ts` serves both the `/api/*` endpoints and the built `dist/` frontend assets from a single server.

---

## Available Scripts

| Script | Description |
| --- | --- |
| `npm run dev` | Start Vite frontend dev server |
| `npm run dev:server` | Start Node/Hono backend in watch mode (`tsx watch`) |
| `npm run build` | Build production frontend into `dist/` |
| `npm start` | Start production Node server |
| `npm run validate` | Run TypeScript typecheck (`tsc --noEmit`) and Vitest unit tests |
| `npm run lint` | Run ESLint |
| `npm run db:push` | Push Drizzle schema to PostgreSQL |
| `npm run db:generate` | Generate SQL migration files with Drizzle Kit |
| `npm run db:studio` | Open Drizzle Studio to inspect database tables |

---

## API Endpoints

- `GET /api/health` — Service health check
- `GET /api/me` — Authenticated user ID from Bearer JWT
- `POST /api/github/installations/start` — Start GitHub App install or OAuth authorize flow
- `GET /api/github/installations/callback` — GitHub OAuth callback handler
- `GET /api/github/connection` / `DELETE /api/github/connection` — Check or disconnect GitHub App
- `GET /api/github/repositories/available` — List repositories accessible to the GitHub App
- `GET / POST / DELETE /api/github/repositories` — List, select, or remove tracked repositories
- `GET /api/github/repositories/:recordId/pull-requests` — Sync and list PRs for a repository
- `GET /api/github/pull-requests/:recordId/files` & `/diff` — Fetch changed files and unified diff
- `POST /api/github/webhook` — Signed GitHub App webhook receiver
- `GET /api/reviews` — List all reviews for the user
- `GET / POST /api/reviews/pull-request/:recordId` — Fetch or trigger a code review for a PR

---

## Author

**Krish Singla**

- GitHub: [KrishSingla575](https://github.com/KrishSingla575)
- LinkedIn: [Krish Singla](https://linkedin.com/in/krish-singla575/)