import { randomUUID } from 'crypto'
import { promises as fs } from 'fs'
import type { Stats } from 'fs'
import path from 'path'
import type { Collection, CollectionCopy, UndoResult } from '../shared/types'
import { deleteExportedFile, pruneEmptyExportFolders } from './library'

/** One newly created copy that can safely be removed again. */
export interface UndoEntry {
  collectionId: string
  trackPath: string
  exportedPath: string
  copiedAt: number
  size: number
  mtimeMs: number
}

export interface UndoBatch {
  createdAt: number
  entries: UndoEntry[]
}

export const UNDO_TTL_MS = 10 * 60 * 1000
const MAX_PENDING_BATCHES = 100

/**
 * Short-lived undo tokens live in memory only. The renderer receives opaque
 * IDs; it never supplies paths to delete.
 */
export class UndoStore {
  private readonly batches = new Map<string, UndoBatch>()

  register(entries: UndoEntry[], now = Date.now()): string | undefined {
    if (entries.length === 0) return undefined
    this.prune(now)
    const id = randomUUID()
    this.batches.set(id, { createdAt: now, entries })
    while (this.batches.size > MAX_PENDING_BATCHES) {
      const oldest = this.batches.keys().next().value
      if (oldest === undefined) break
      this.batches.delete(oldest)
    }
    return id
  }

  take(ids: string[], now = Date.now()): UndoBatch[] {
    this.prune(now)
    const batches: UndoBatch[] = []
    for (const id of new Set(ids)) {
      const batch = this.batches.get(id)
      if (!batch) continue
      this.batches.delete(id)
      batches.push(batch)
    }
    return batches
  }

  private prune(now: number): void {
    for (const [id, batch] of this.batches) {
      if (now - batch.createdAt > UNDO_TTL_MS) this.batches.delete(id)
    }
  }
}

/**
 * Remove copies that still match the exact history row and file identity
 * recorded at send time. Changed, moved or replaced files are left alone.
 */
export async function applyUndoBatches(
  batches: UndoBatch[],
  collections: Collection[],
  copies: CollectionCopy[]
): Promise<{ result: UndoResult; copies: CollectionCopy[]; changed: boolean }> {
  const result: UndoResult = { removed: 0, skipped: 0, error: null }
  const updated = [...copies]
  let changed = false

  for (const batch of batches) {
    for (const entry of batch.entries) {
      const collection = collections.find((item) => item.id === entry.collectionId)
      if (!collection) {
        result.skipped++
        continue
      }
      const root = path.resolve(collection.path)
      const file = path.resolve(entry.exportedPath)
      if (file === root || !file.startsWith(root + path.sep)) {
        result.skipped++
        continue
      }
      const index = updated.findIndex(
        (copy) =>
          copy.collectionId === entry.collectionId && copy.trackPath === entry.trackPath
      )
      const record = index >= 0 ? updated[index] : null
      if (
        !record ||
        record.exportedPath !== entry.exportedPath ||
        record.copiedAt !== entry.copiedAt
      ) {
        result.skipped++
        continue
      }
      let stat: Stats | null = null
      try {
        stat = await fs.lstat(file)
      } catch {
        stat = null
      }
      if (
        !stat ||
        !stat.isFile() ||
        stat.size !== entry.size ||
        Math.abs(stat.mtimeMs - entry.mtimeMs) > 1
      ) {
        result.skipped++
        continue
      }
      if (!(await deleteExportedFile(file))) {
        result.skipped++
        continue
      }
      updated.splice(index, 1)
      await pruneEmptyExportFolders(file, collection.path)
      result.removed++
      changed = true
    }
  }

  return { result, copies: updated, changed }
}
