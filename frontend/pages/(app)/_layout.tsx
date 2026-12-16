import { Suspense, type ReactNode } from 'react'
import { Outlet } from 'react-router-dom'
import { AuthProvider, useAuthStatus } from '../../components/auth/AuthContext'
import WorkspaceLayout from '../../components/layout/AppLayout'
import { APP_NAME } from '../../constants'

export default function AppLayout() {
  return (
    <AuthProvider>
      <title>{APP_NAME}</title>
      <AuthBoot>
        <WorkspaceLayout>
          <Suspense fallback={<div className="flex min-h-[50vh] items-center justify-center text-sm text-slate-500">Loading workspace...</div>}>
            <Outlet />
          </Suspense>
        </WorkspaceLayout>
      </AuthBoot>
    </AuthProvider>
  )
}

function AuthBoot({ children }: { children: ReactNode }) {
  const { isLoaded } = useAuthStatus()

  if (!isLoaded) {
    return <div aria-busy="true" className="fixed inset-0 bg-background" />
  }

  return <>{children}</>
}
