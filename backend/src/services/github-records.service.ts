import type { Env } from '../types/env.js'

export type RecordEnvelope<T extends Record<string, unknown> = Record<string, unknown>> = {
  recordId: string
  createdBy: string
  data: T
}

/**
 * In-memory store backing `githubRecords` until you connect PostgreSQL or MongoDB.
 * Data stored here lives only for the lifetime of the server process.
 * Replace the methods below with your ORM / DB client (Prisma, Drizzle, Mongoose, etc.).
 */
const memoryStore = new Map<string, Map<string, RecordEnvelope<Record<string, unknown>>>>()

function getCollection(collection: string) {
  let table = memoryStore.get(collection)
  if (!table) {
    table = new Map()
    memoryStore.set(collection, table)
  }
  return table
}

export function githubRecords(_env: Env, userId: string, _signal?: AbortSignal) {
  async function get<T extends Record<string, unknown>>(collection: string, recordId: string): Promise<RecordEnvelope<T> | null> {
    const record = getCollection(collection).get(recordId)
    if (!record || record.createdBy !== userId) return null
    return record as RecordEnvelope<T>
  }

  async function query<T extends Record<string, unknown>>(collection: string, where: Record<string, unknown> = {}): Promise<Array<RecordEnvelope<T>>> {
    const entries = Array.from(getCollection(collection).values())
    return entries.filter((record) => {
      if (record.createdBy !== userId) return false
      return Object.entries(where).every(([key, value]) => record.data[key] === value)
    }) as Array<RecordEnvelope<T>>
  }

  async function put<T extends Record<string, unknown>>(collection: string, recordId: string, data: T): Promise<void> {
    getCollection(collection).set(recordId, {
      recordId,
      createdBy: userId,
      data: { ...data },
    })
  }

  async function patch<T extends Record<string, unknown>>(collection: string, recordId: string, data: Partial<T>): Promise<void> {
    const table = getCollection(collection)
    const existing = table.get(recordId)
    if (!existing || existing.createdBy !== userId) {
      throw new Error('Record not found')
    }
    table.set(recordId, {
      ...existing,
      data: { ...existing.data, ...data },
    })
  }

  async function remove(collection: string, recordId: string): Promise<void> {
    const table = getCollection(collection)
    const existing = table.get(recordId)
    if (existing && existing.createdBy === userId) {
      table.delete(recordId)
    }
  }

  return { get, query, put, patch, remove }
}

/** Used by incoming GitHub webhooks to locate connections across users by installationId. */
export async function findRecordsByField<T extends Record<string, unknown>>(
  collection: string,
  field: string,
  value: unknown,
): Promise<Array<RecordEnvelope<T>>> {
  const entries = Array.from(getCollection(collection).values())
  return entries.filter((record) => record.data[field] === value) as Array<RecordEnvelope<T>>
}

export async function stableRecordId(prefix: string, ...parts: string[]): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(parts.join('\0')))
  const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${prefix}_${hex}`
}
