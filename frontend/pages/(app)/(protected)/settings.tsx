import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { signOut, useUser } from '../../../components/auth/AuthContext'
import { Bell, GitBranch, KeyRound, LogOut, Unplug, UserRound } from 'lucide-react'
import { apiRequest } from '../../../services/api'

type GitHubConnectionStatus = {
  connected: boolean
  account?: {
    accountLogin: string
    accountType?: string
  } | null
}

export default function SettingsPage() {
  const { user } = useUser()
  const [githubStatus, setGithubStatus] = useState<GitHubConnectionStatus | null>(null)
  const [disconnecting, setDisconnecting] = useState(false)

  useEffect(() => {
    let active = true
    apiRequest<GitHubConnectionStatus>('/api/github/connection')
      .then((res) => {
        if (active) setGithubStatus(res)
      })
      .catch(() => {
        if (active) setGithubStatus({ connected: false })
      })
    return () => {
      active = false
    }
  }, [])

  async function disconnectGitHub() {
    setDisconnecting(true)
    try {
      await apiRequest('/api/github/connection', { method: 'DELETE' })
      setGithubStatus({ connected: false, account: null })
      window.dispatchEvent(new Event('prinspect:refresh-sidebar'))
    } finally {
      setDisconnecting(false)
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-7">
      <section>
        <p className="mb-2 text-xs font-medium text-indigo-300">Workspace preferences</p>
        <h2 className="text-2xl font-semibold tracking-tight text-white sm:text-[28px]">Settings</h2>
        <p className="mt-2 text-sm text-slate-400">Manage your account and review workspace preferences.</p>
      </section>

      <section className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#10141b]">
        <div className="flex items-center gap-3 border-b border-white/[0.06] px-5 py-4">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-400/10 text-indigo-300"><UserRound size={17} /></span>
          <div><h3 className="text-sm font-semibold text-slate-100">Account</h3><p className="mt-1 text-xs text-slate-500">Your account sign-in profile.</p></div>
        </div>
        <dl className="grid gap-5 p-5 sm:grid-cols-2">
          <div><dt className="text-[11px] font-medium uppercase tracking-wide text-slate-600">Name</dt><dd className="mt-2 text-sm text-slate-200">{user?.name ?? 'Not set'}</dd></div>
          <div><dt className="text-[11px] font-medium uppercase tracking-wide text-slate-600">Email</dt><dd className="mt-2 text-sm text-slate-200">{user?.email ?? 'Not set'}</dd></div>
        </dl>
        <div className="border-t border-white/[0.06] px-5 py-4">
          <button type="button" onClick={() => signOut()} className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/[0.09] px-3 text-xs font-medium text-slate-300 transition hover:border-rose-400/30 hover:bg-rose-400/[0.06] hover:text-rose-200">
            <LogOut size={14} /> Sign out
          </button>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#10141b]">
        <div className="flex items-center gap-3 border-b border-white/[0.06] px-5 py-4">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-400/10 text-sky-300"><Bell size={16} /></span>
          <div><h3 className="text-sm font-semibold text-slate-100">Integrations &amp; preferences</h3><p className="mt-1 text-xs text-slate-500">GitHub App connection and review controls.</p></div>
        </div>
        <div className="divide-y divide-white/[0.05]">
          <div className="flex flex-wrap items-center gap-3 px-5 py-4">
            <span className="mt-0.5 text-slate-500"><KeyRound size={15} /></span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-slate-300">GitHub App access</p>
              <p className="mt-1 text-[11px] leading-5 text-slate-500">
                {githubStatus === null
                  ? 'Checking connection status…'
                  : githubStatus.connected && githubStatus.account?.accountLogin
                    ? `Connected as @${githubStatus.account.accountLogin}.`
                    : 'Not connected. Authorize the PRInspect GitHub App on the Repositories page.'}
              </p>
            </div>
            {githubStatus?.connected ? (
              <button
                type="button"
                onClick={() => void disconnectGitHub()}
                disabled={disconnecting}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.09] px-3 text-xs font-medium text-slate-300 transition hover:border-rose-400/30 hover:bg-rose-400/[0.06] hover:text-rose-200 disabled:opacity-50"
              >
                <Unplug size={13} /> {disconnecting ? 'Disconnecting…' : 'Disconnect'}
              </button>
            ) : (
              <Link
                to="/repositories"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-indigo-400/25 bg-indigo-500/10 px-3 text-xs font-medium text-indigo-200 transition hover:bg-indigo-500/20"
              >
                <GitBranch size={13} /> Connect GitHub
              </Link>
            )}
          </div>
          <Preference icon={<Bell size={15} />} title="Review notifications" detail="Notification preferences will be available after email/webhook alerts are added." />
        </div>
      </section>
    </div>
  )
}

function Preference({ icon, title, detail }: { icon: ReactNode; title: string; detail: string }) {
  return <div className="flex items-start gap-3 px-5 py-4"><span className="mt-0.5 text-slate-500">{icon}</span><div><p className="text-xs font-medium text-slate-300">{title}</p><p className="mt-1 text-[11px] leading-5 text-slate-500">{detail}</p></div><span className="ml-auto rounded-md border border-white/[0.07] px-2 py-1 text-[9px] uppercase tracking-wide text-slate-600">Soon</span></div>
}
