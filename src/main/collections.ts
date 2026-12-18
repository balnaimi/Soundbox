import type {
  Collection,
  CollectionCopy,
  CollectionError,
  CollectionSummary,
  SendResult,
  Track
} from '../shared/types'
import { resolveExportTarget, type CopyOutcome } from './library'

export const MAX_COLLECTION_NAME = 80

export function cleanCollectionName(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
}

export interface CollectionValidationInput {
  name: string
  path: string
  baseDir: string
  otherPaths: string[]
  otherNames: string[]
}

/**
 * Validate a new or edited collection. Path existence is checked by the caller
 * before this runs, so this only deals with the things that can be compared
 * between settings and the collection list.
 */
export function validateCollection(input: CollectionValidationInput): CollectionError | null {
  if (!input.name || input.name.length > MAX_COLLECTION_NAME || /[\r\n\t]/.test(input.name)) {
    return 'invalid-name'
  }
  if (!input.path) return 'invalid-path'
  const name = input.name.toLocaleLowerCase()
  if (input.otherNames.some((n) => n.toLocaleLowerCase() === name)) return 'duplicate-name'
  if (input.baseDir && input.path === input.baseDir) return 'path-is-base'
  if (input.otherPaths.some((p) => p === input.path)) return 'path-duplicate'
  return null
}

export function summarizeCollections(
  collections: Collection[],
  copies: CollectionCopy[]
): CollectionSummary[] {
  const stats = new Map<string, { count: number; lastCopiedAt: number | null }>()
  for (const copy of copies) {
    const current = stats.get(copy.collectionId) ?? { count: 0, lastCopiedAt: null }
    current.count++
    if (current.lastCopiedAt == null || copy.copiedAt > current.lastCopiedAt) {
      current.lastCopiedAt = copy.copiedAt
    }
    stats.set(copy.collectionId, current)
  }
  return collections.map((collection) => {
    const stat = stats.get(collection.id)
    return {
      ...collection,
      count: stat?.count ?? 0,
      lastCopiedAt: stat?.lastCopiedAt ?? null
    }
  })
}

export interface SendTracksOptions {
  copy: (track: Track, dir: string, allowOverwrite: boolean) => Promise<CopyOutcome>
  onProgress?: (done: number, total: number) => void
  now?: () => number
}

export interface CreatedSendCopy {
  collectionId: string
  trackPath: string
  exportedPath: string
  copiedAt: number
  /** An older history row existed even though the file itself was missing. */
  hadPrevious: boolean
}

export interface SendTracksOutcome {
  result: SendResult
  copies: CollectionCopy[]
  created: CreatedSendCopy[]
  /** Existing app-owned files that were refreshed from a changed source. */
  overwritten: number
}

/**
 * Copy tracks into one collection, updating its history. The caller persists
 * the returned copy list once at the end, so a long batch only writes once.
 */
export async function sendTracksToCollection(
  collection: Collection,
  tracks: Track[],
  existingCopies: CollectionCopy[],
  options: SendTracksOptions
): Promise<SendTracksOutcome> {
  const result: SendResult = {
    collectionId: collection.id,
    copied: 0,
    alreadyThere: 0,
    conflicts: 0,
    failed: 0,
    missingSource: 0,
    destinationMissing: false,
    error: null
  }
  const copies = [...existingCopies]
  const created: CreatedSendCopy[] = []
  let overwritten = 0
  const now = options.now ?? Date.now

  for (let i = 0; i < tracks.length; i++) {
    const track = tracks[i]
    const target = resolveExportTarget(track, collection.path)
    const previous = copies.find(
      (copy) => copy.collectionId === collection.id && copy.trackPath === track.path
    )
    const allowOverwrite =
      previous != null && target != null && previous.exportedPath === target

    let outcome: CopyOutcome
    try {
      outcome = await options.copy(track, collection.path, allowOverwrite)
    } catch (err) {
      outcome = { status: 'failed', path: null, error: String(err) }
    }

    if (outcome.status === 'copied') result.copied++
    else if (outcome.status === 'already') result.alreadyThere++
    else if (outcome.status === 'conflict') result.conflicts++
    else if (outcome.status === 'missing-source') result.missingSource++
    else result.failed++

    if ((outcome.status === 'copied' || outcome.status === 'already') && outcome.path) {
      const copiedAt = now()
      const record: CollectionCopy = {
        collectionId: collection.id,
        trackPath: track.path,
        exportedPath: outcome.path,
        relativePath: track.relativePath,
        name: track.name,
        fileName: track.fileName,
        folderName: track.folderName,
        copiedAt
      }
      const index = copies.findIndex(
        (copy) => copy.collectionId === collection.id && copy.trackPath === track.path
      )
      if (index >= 0) copies[index] = record
      else copies.push(record)
      if (outcome.status === 'copied') {
        if (outcome.created) {
          created.push({
            collectionId: collection.id,
            trackPath: track.path,
            exportedPath: outcome.path,
            copiedAt,
            hadPrevious: previous != null
          })
        } else {
          overwritten++
        }
      }
    }

    options.onProgress?.(i + 1, tracks.length)
  }

  return { result, copies, created, overwritten }
}

export function collectionCopyKey(copy: CollectionCopy): string {
  return `${copy.collectionId}\u0000${copy.trackPath}`
}
