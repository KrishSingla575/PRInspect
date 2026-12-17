import { and, eq } from 'drizzle-orm'
import { getDb, schema } from '../db/index.js'
import type { Env } from '../types/env.js'

export type RecordEnvelope<T extends Record<string, unknown> = Record<string, unknown>> = {
  recordId: string
  createdBy: string
  data: T
}

const TABLES = {
  github_connections: schema.githubConnections,
  repositories: schema.repositories,
  pull_requests: schema.pullRequests,
  reviews: schema.reviews,
  findings: schema.findings,
} as const

type CollectionName = keyof typeof TABLES

// In-memory fallback used only when DATABASE_URL is not configured (e.g. unit tests).
const memoryStore = new Map<string, Map<string, RecordEnvelope<Record<string, unknown>>>>()

function getMemoryCollection(collection: string) {
  let table = memoryStore.get(collection)
  if (!table) {
    table = new Map()
    memoryStore.set(collection, table)
  }
  return table
}

function getTable(collection: string) {
  if (!(collection in TABLES)) {
    throw new Error(`Unknown collection: ${collection}`)
  }
  return TABLES[collection as CollectionName]
}

function toEnvelope<T extends Record<string, unknown>>(row: Record<string, unknown>): RecordEnvelope<T> {
  const { recordId, createdBy, ...rest } = row
  return {
    recordId: String(recordId),
    createdBy: String(createdBy),
    data: rest as T,
  }
}

export function githubRecords(env: Env, userId: string, _signal?: AbortSignal) {
  const db = getDb(env?.DATABASE_URL)

  async function get<T extends Record<string, unknown>>(collection: string, recordId: string): Promise<RecordEnvelope<T> | null> {
    if (!db) {
      const record = getMemoryCollection(collection).get(recordId)
      if (!record || record.createdBy !== userId) return null
      return record as RecordEnvelope<T>
    }

    const table = getTable(collection)
    const rows = await db
      .select()
      .from(table)
      .where(and(eq(table.recordId, recordId), eq(table.createdBy, userId)))
      .limit(1)
    return rows[0] ? toEnvelope<T>(rows[0] as unknown as Record<string, unknown>) : null
  }

  async function query<T extends Record<string, unknown>>(collection: string, where: Record<string, unknown> = {}): Promise<Array<RecordEnvelope<T>>> {
    if (!db) {
      const entries = Array.from(getMemoryCollection(collection).values())
      return entries.filter((record) => {
        if (record.createdBy !== userId) return false
        return Object.entries(where).every(([key, value]) => record.data[key] === value)
      }) as Array<RecordEnvelope<T>>
    }

    const table = getTable(collection)
    const rows = await db.select().from(table).where(eq(table.createdBy, userId))
    return rows
      .map((row) => toEnvelope<T>(row as unknown as Record<string, unknown>))
      .filter((record) => Object.entries(where).every(([key, value]) => record.data[key] === value))
  }

  async function put<T extends Record<string, unknown>>(collection: string, recordId: string, data: T): Promise<void> {
    if (!db) {
      getMemoryCollection(collection).set(recordId, {
        recordId,
        createdBy: userId,
        data: { ...data },
      })
      return
    }

    const table = getTable(collection)
    const values = { ...data, recordId, createdBy: userId }
    await db
      .insert(table)
      .values(values as never)
      .onConflictDoUpdate({
        target: table.recordId,
        set: data as never,
      })
  }

  async function patch<T extends Record<string, unknown>>(collection: string, recordId: string, data: Partial<T>): Promise<void> {
    if (!db) {
      const table = getMemoryCollection(collection)
      const existing = table.get(recordId)
      if (!existing || existing.createdBy !== userId) {
        throw new Error('Record not found')
      }
      table.set(recordId, {
        ...existing,
        data: { ...existing.data, ...data },
      })
      return
    }

    const table = getTable(collection)
    const updated = await db
      .update(table)
      .set(data as never)
      .where(and(eq(table.recordId, recordId), eq(table.createdBy, userId)))
      .returning({ recordId: table.recordId })
    if (updated.length === 0) {
      throw new Error('Record not found')
    }
  }

  async function remove(collection: string, recordId: string): Promise<void> {
    if (!db) {
      const table = getMemoryCollection(collection)
      const existing = table.get(recordId)
      if (existing && existing.createdBy === userId) {
        table.delete(recordId)
      }
      return
    }

    const table = getTable(collection)
    await db
      .delete(table)
      .where(and(eq(table.recordId, recordId), eq(table.createdBy, userId)))
  }

  return { get, query, put, patch, remove }
}

/** Used by incoming GitHub webhooks to locate connections across users by installationId. */
export async function findRecordsByField<T extends Record<string, unknown>>(
  collection: string,
  field: string,
  value: unknown,
  env?: Env,
): Promise<Array<RecordEnvelope<T>>> {
  const db = getDb(env?.DATABASE_URL)
  if (!db) {
    const entries = Array.from(getMemoryCollection(collection).values())
    return entries.filter((record) => record.data[field] === value) as Array<RecordEnvelope<T>>
  }

  const table = getTable(collection)
  const rows = await db.select().from(table)
  return rows
    .map((row) => toEnvelope<T>(row as unknown as Record<string, unknown>))
    .filter((record) => record.data[field] === value)
}

export async function stableRecordId(prefix: string, ...parts: string[]): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(parts.join('\0')))
  const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${prefix}_${hex}`
}
