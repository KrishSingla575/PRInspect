import type { Env } from '../types/env.js'

type DeliveryEntry = {
  status: 'processing' | 'completed'
  leaseId?: string
  expiresAt: number
}

const LEASE_TTL_MS = 5 * 60_000
const deliveries = new Map<string, DeliveryEntry>()

/**
 * Deduplicates signed GitHub webhook deliveries by `X-GitHub-Delivery` ID.
 * For multi-instance production deployments, back this with Redis or a unique table index.
 */
export async function claimWebhookDelivery(_env: Env, deliveryId: string): Promise<string | null> {
  const now = Date.now()
  const existing = deliveries.get(deliveryId)
  if (existing && (existing.status === 'completed' || existing.expiresAt > now)) {
    return null
  }
  const leaseId = crypto.randomUUID()
  deliveries.set(deliveryId, { status: 'processing', leaseId, expiresAt: now + LEASE_TTL_MS })
  return leaseId
}

export async function completeWebhookDelivery(_env: Env, deliveryId: string, leaseId: string): Promise<boolean> {
  const existing = deliveries.get(deliveryId)
  if (!existing || existing.status !== 'processing' || existing.leaseId !== leaseId) return false
  deliveries.set(deliveryId, { status: 'completed', expiresAt: Number.MAX_SAFE_INTEGER })
  return true
}

export async function releaseWebhookDelivery(_env: Env, deliveryId: string, leaseId: string): Promise<void> {
  const existing = deliveries.get(deliveryId)
  if (existing && existing.status === 'processing' && existing.leaseId === leaseId) {
    deliveries.delete(deliveryId)
  }
}
