/**
 * Standard environment variables for the PRInspect backend.
 * Supply these via `.env` or your hosting platform's environment settings.
 */
export interface Env {
  DATABASE_URL?: string
  AUTH_JWT_SECRET?: string
  GEMINI_API_KEY?: string
  GEMINI_MODEL?: string
  GITHUB_APP_ID?: string
  GITHUB_APP_CLIENT_ID?: string
  GITHUB_APP_CLIENT_SECRET?: string
  GITHUB_APP_PRIVATE_KEY?: string
  GITHUB_APP_SLUG?: string
  GITHUB_APP_WEBHOOK_SECRET?: string
}
