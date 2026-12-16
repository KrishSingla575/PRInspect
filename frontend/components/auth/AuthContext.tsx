import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'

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
    return raw ? (JSON.parse(raw) as AuthUser) : null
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

  const value = useMemo<AuthContextValue>(() => {
    const handleSignOut = () => {
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(TOKEN_STORAGE_KEY)
        window.localStorage.removeItem(USER_STORAGE_KEY)
      }
      setUser(null)
    }
    externalSignOut = handleSignOut

    return {
      isLoaded: true,
      isSignedIn: Boolean(user),
      user,
      signIn: (nextUser: AuthUser, token?: string) => {
        if (typeof window !== 'undefined') {
          window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(nextUser))
          if (token) window.localStorage.setItem(TOKEN_STORAGE_KEY, token)
        }
        setUser(nextUser)
      },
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
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-xl border border-white/10 bg-[#10141b] p-6 text-slate-100 shadow-2xl">
        <h2 className="text-base font-semibold">Authentication required</h2>
        <p className="mt-2 text-xs leading-5 text-slate-400">
          Connect your own auth provider (Clerk, Auth.js, Supabase Auth, or custom JWT) in{' '}
          <code className="text-indigo-300">frontend/components/auth/AuthContext.tsx</code>.
        </p>
        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-400"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
