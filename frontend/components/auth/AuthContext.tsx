import { createContext, useContext, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

export interface AuthUser {
  userId: string
  name?: string
  email?: string
  role?: string
  imageUrl?: string | null
}

interface AuthContextValue {
  isLoaded: boolean
  isSignedIn: boolean
  user: AuthUser | null
  signIn: (user: AuthUser, token?: string) => void
  signOut: () => void
}

const TOKEN_STORAGE_KEY = 'prinspect:auth_token'
const USER_STORAGE_KEY = 'prinspect:auth_user'

const AuthContext = createContext<AuthContextValue | null>(null)

function readStoredUser(): AuthUser | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(USER_STORAGE_KEY)
    const token = window.localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!raw || !token) return null
    return JSON.parse(raw) as AuthUser
  } catch {
    return null
  }
}

export async function getAuthToken(): Promise<string | null> {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY)
  } catch {
    return null
  }
}

let externalSignIn: ((user: AuthUser, token?: string) => void) | null = null
let externalSignOut: (() => void) | null = null

export function signOut(): void {
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY)
    window.localStorage.removeItem(USER_STORAGE_KEY)
  }
  externalSignOut?.()
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => readStoredUser())

  useEffect(() => {
    const token = typeof window !== 'undefined' ? window.localStorage.getItem(TOKEN_STORAGE_KEY) : null
    if (!token) return
    let active = true
    fetch('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } })
      .then(async (res) => {
        if (!active) return
        if (res.status === 401) {
          signOut()
          return
        }
        if (res.ok) {
          const data = (await res.json()) as { user?: AuthUser }
          if (data.user) setUser(data.user)
        }
      })
      .catch(() => {
        // Ignore network errors during initial session check.
      })
    return () => {
      active = false
    }
  }, [])

  const value = useMemo<AuthContextValue>(() => {
    const handleSignIn = (nextUser: AuthUser, token?: string) => {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(nextUser))
        if (token) window.localStorage.setItem(TOKEN_STORAGE_KEY, token)
      }
      setUser(nextUser)
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('prinspect:refresh-sidebar'))
      }
    }

    const handleSignOut = () => {
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(TOKEN_STORAGE_KEY)
        window.localStorage.removeItem(USER_STORAGE_KEY)
      }
      setUser(null)
    }

    externalSignIn = handleSignIn
    externalSignOut = handleSignOut

    return {
      isLoaded: true,
      isSignedIn: Boolean(user),
      user,
      signIn: handleSignIn,
      signOut: handleSignOut,
    }
  }, [user])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuthStatus() {
  const ctx = useContext(AuthContext)
  return {
    isLoaded: ctx?.isLoaded ?? true,
    isSignedIn: ctx?.isSignedIn ?? false,
  }
}

export function useUser() {
  const ctx = useContext(AuthContext)
  return {
    user: ctx?.user ?? null,
    isLoaded: ctx?.isLoaded ?? true,
  }
}

export function useAuthProfileReady(_options?: { requireUser?: boolean }) {
  const ctx = useContext(AuthContext)
  return {
    isLoaded: ctx?.isLoaded ?? true,
    isSignedIn: ctx?.isSignedIn ?? false,
    user: ctx?.user ?? null,
    userLoading: false,
  }
}

export function AuthGate({ children, fallback }: { children: ReactNode; fallback?: ReactNode }) {
  const { isLoaded, isSignedIn } = useAuthStatus()
  if (!isLoaded) return null
  if (!isSignedIn) return <>{fallback ?? null}</>
  return <>{children}</>
}

export function AuthOverlay({
  onClose,
}: {
  providers?: string[]
  onClose: () => void
}) {
  const ctx = useContext(AuthContext)
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register'
      const payload = mode === 'login' ? { email, password } : { name, email, password }
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = (await response.json().catch(() => null)) as {
        token?: string
        user?: AuthUser
        error?: string
      } | null
      if (!response.ok || !data?.token || !data?.user) {
        throw new Error(data?.error ?? 'Authentication failed')
      }
      if (ctx) {
        ctx.signIn(data.user, data.token)
      } else {
        externalSignIn?.(data.user, data.token)
      }
      onClose()
      window.location.reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed')
    } finally {
      setLoading(false)
    }
  }

  const modal = (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-xl border border-white/10 bg-[#10141b] p-6 text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">
            {mode === 'login' ? 'Sign in to PRInspect' : 'Create PRInspect account'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md px-2 py-1 text-xs text-slate-400 hover:bg-white/[0.06] hover:text-white"
          >
            ✕
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3">
          {mode === 'register' && (
            <div>
              <label className="block text-xs font-medium text-slate-300">Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Krish Singla"
                className="mt-1 w-full rounded-lg border border-white/10 bg-[#090b0f] px-3 py-2 text-xs text-white outline-none focus:border-indigo-400"
              />
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-300">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1 w-full rounded-lg border border-white/10 bg-[#090b0f] px-3 py-2 text-xs text-white outline-none focus:border-indigo-400"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-300">Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1 w-full rounded-lg border border-white/10 bg-[#090b0f] px-3 py-2 text-xs text-white outline-none focus:border-indigo-400"
            />
          </div>

          {error && (
            <p role="alert" className="rounded-lg border border-rose-400/20 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-indigo-500 px-3 py-2 text-xs font-semibold text-white transition hover:bg-indigo-400 disabled:opacity-50"
          >
            {loading ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
          </button>
        </form>

        <div className="mt-4 border-t border-white/[0.07] pt-3 text-center text-xs text-slate-400">
          {mode === 'login' ? (
            <>
              Don&apos;t have an account?{' '}
              <button
                type="button"
                onClick={() => { setMode('register'); setError(null) }}
                className="font-medium text-indigo-300 hover:underline"
              >
                Sign up
              </button>
            </>
          ) : (
            <>
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => { setMode('login'); setError(null) }}
                className="font-medium text-indigo-300 hover:underline"
              >
                Sign in
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal
}
