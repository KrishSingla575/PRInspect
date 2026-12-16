export const APP_NAME = 'PRInspect'

export const ROLES = ['viewer', 'member', 'admin'] as const
export type Role = (typeof ROLES)[number]

export const ROLE_CONFIG: Record<Role, { label: string }> = {
  viewer: { label: 'Viewer' },
  member: { label: 'Member' },
  admin: { label: 'Admin' },
}
