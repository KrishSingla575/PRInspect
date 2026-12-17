import { and, eq, lt } from 'drizzle-orm'
import { getDb, schema } from '../db/index.js'
import type { Env } from '../types/env.js'

type DeliveryEntry = {
  status: 'processing' | 'completed'
  leaseId?: string
  expiresAt: number
}

const LEASE_TTL_MS = 5 * 60_000
const COMPLETED_TTL_MS = 7 * 24 * 60 * 60_000
const memoryDeliveries = new Map<string, DeliveryEntry>()

/**
 * Deduplicates signed GitHub webhook deliveries by `X-GitHub-Delivery` ID.
 * Uses PostgreSQL (`webhook_deliveries`) when `DATABASE_URL` is configured,
 * with an in-memory fallback when running without a database.
 */
export async function claimWebhookDelivery(env: Env, deliveryId: string): Promise<string | null> {
  const now = Date.now()
  const db = getDb(env?.DATABASE_URL)

  if (!db) {
    const existing = memoryDeliveries.get(deliveryId)
    if (existing && (existing.status === 'completed' || existing.expiresAt > now)) {
      return null
    }
    const leaseId = crypto.randomUUID()
    memoryDeliveries.set(deliveryId, { status: 'processing', leaseId, expiresAt: now + LEASE_TTL_MS })
    return leaseId
  }

  await db.delete(schema.webhookDeliveries).where(lt(schema.webhookDeliveries.expiresAt, new Date(now)))

  const leaseId = crypto.randomUUID()
  const inserted = await db
    .insert(schema.webhookDeliveries)
    .values({
      deliveryId,
      status: 'processing',
      leaseId,
      expiresAt: new Date(now + LEASE_TTL_MS),
    })
    .onConflictDoNothing({ target: schema.webhookDeliveries.deliveryId })
    .returning({ deliveryId: schema.webhookDeliveries.deliveryId })

  return inserted.length > 0 ? leaseId : null
}

export async function completeWebhookDelivery(env: Env, deliveryId: string, leaseId: string): Promise<boolean> {
  const db = getDb(env?.DATABASE_URL)
  if (!db) {
    const existing = memoryDeliveries.get(deliveryId)
    if (!existing || existing.status !== 'processing' || existing.leaseId !== leaseId) return false
    memoryDeliveries.set(deliveryId, { status: 'completed', expiresAt: Date.now() + COMPLETED_TTL_MS })
    return true
  }

  const updated = await db
    .update(schema.webhookDeliveries)
    .set({
      status: 'completed',
      leaseId: null,
      expiresAt: new Date(Date.now() + COMPLETED_TTL_MS),
    })
    .where(
      and(
        eq(schema.webhookDeliveries.deliveryId, deliveryId),
        eq(schema.webhookDeliveries.status, 'processing'),
        eq(schema.webhookDeliveries.leaseId, leaseId),
      ),
    )
    .returning({ deliveryId: schema.webhookDeliveries.deliveryId })

  return updated.length > 0
}

export async function releaseWebhookDelivery(env: Env, deliveryId: string, leaseId: string): Promise<void> {
  const db = getDb(env?.DATABASE_URL)
  if (!db) {
    const existing = memoryDeliveries.get(deliveryId)
    if (existing && existing.status === 'processing' && existing.leaseId === leaseId) {
      memoryDeliveries.delete(deliveryId)
    }
    return
  }

  await db
    .delete(schema.webhookDeliveries)
    .where(
      and(
        eq(schema.webhookDeliveries.deliveryId, deliveryId),
        eq(schema.webhookDeliveries.status, 'processing'),
        eq(schema.webhookDeliveries.leaseId, leaseId),
      ),
    )
}
