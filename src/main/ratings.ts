import type { ToggleResult, Track } from '../shared/types'
import { isTrackRelativePathSafe } from './library'
import { log } from './logger'

export type RatingKind = 'like' | 'dislike'

export interface RatingContext {
  liked: Track[]
  disliked: Track[]
  likeDir: string
  dislikeDir: string
}

/** The side effects a rating needs; injected so the logic stays testable. */
export interface RatingIo {
  copy: (track: Track, dir: string, allowOverwrite?: boolean) => Promise<string | null>
  remove: (file: string) => Promise<boolean>
  /** The exact copy this app made for `existing`, or null when none is safe. */
  resolveDeleteTarget: (
    track: Track,
    existing: Track,
    destinationDir: string
  ) => Promise<string | null>
  /** Remove folders the export left empty, never leaving the destination. */
  pruneEmptyFolders?: (file: string, stopAt: string) => Promise<void>
  save: (kind: RatingKind, tracks: Track[]) => Promise<void>
}

export function otherKind(kind: RatingKind): RatingKind {
  return kind === 'like' ? 'dislike' : 'like'
}

function listOf(ctx: RatingContext, kind: RatingKind): Track[] {
  return kind === 'like' ? ctx.liked : ctx.disliked
}

function dirOf(ctx: RatingContext, kind: RatingKind): string {
  return kind === 'like' ? ctx.likeDir : ctx.dislikeDir
}

const invalid = (error: string): ToggleResult => {
  // "invalid track" is a rejected caller, not something worth a log line.
  if (error !== 'invalid track') log.error('rating', error)
  return { active: false, copied: false, destinationMissing: false, error }
}

/**
 * Apply (or undo) a like or dislike.
 *
 * Undoing removes the track from the list and deletes the copy this app made
 * for it. The original source file is never a valid target. A track can only
 * sit in one list: rating it on one side removes it from the other and deletes
 * that side's copy. That happens before the new copy is written.
 */
export async function rate(
  kind: RatingKind,
  ctx: RatingContext,
  track: Track,
  io: RatingIo
): Promise<ToggleResult> {
  if (!track || typeof track.path !== 'string' || !track.path) return invalid('invalid track')
  if (!isTrackRelativePathSafe(track.relativePath)) return invalid('invalid track')

  const list = listOf(ctx, kind)
  const destDir = dirOf(ctx, kind)
  const existing = list.find((t) => t.path === track.path)

  if (existing) {
    await io.save(
      kind,
      list.filter((t) => t.path !== track.path)
    )
    if (existing.moved) {
      return {
        active: false,
        copied: false,
        destinationMissing: false,
        error: null,
        deleted: false,
        keptInPlace: true
      }
    }
    const exportDir = existing.exportedDir || destDir
    const target = await io.resolveDeleteTarget(track, existing, destDir)
    let deleted = false
    if (target) {
      deleted = await io.remove(target)
      if (deleted && io.pruneEmptyFolders) await io.pruneEmptyFolders(target, exportDir)
    }
    return { active: false, copied: false, destinationMissing: false, error: null, deleted }
  }

  if (!destDir) {
    return { active: false, copied: false, destinationMissing: true, error: null }
  }

  const opposite = otherKind(kind)
  const otherList = listOf(ctx, opposite)
  const otherExisting = otherList.find((t) => t.path === track.path)
  if (otherExisting) {
    await io.save(
      opposite,
      otherList.filter((t) => t.path !== track.path)
    )
    const otherDir = dirOf(ctx, opposite)
    const otherTarget = await io.resolveDeleteTarget(track, otherExisting, otherDir)
    if (otherTarget) {
      const removed = await io.remove(otherTarget)
      if (removed && io.pruneEmptyFolders) {
        await io.pruneEmptyFolders(otherTarget, otherExisting.exportedDir || otherDir)
      }
    }
  }

  let copiedTo: string | null = null
  try {
    copiedTo = await io.copy(track, destDir, false)
  } catch (err) {
    return invalid(String(err))
  }

  const entry: Track = copiedTo
    ? { ...track, exportedDir: destDir, exportedPath: copiedTo }
    : { ...track }
  await io.save(kind, [...list, entry])
  return { active: true, copied: copiedTo !== null, destinationMissing: false, error: null }
}

export function toggleLike(
  ctx: RatingContext,
  track: Track,
  io: RatingIo
): Promise<ToggleResult> {
  return rate('like', ctx, track, io)
}

export function toggleDislike(
  ctx: RatingContext,
  track: Track,
  io: RatingIo
): Promise<ToggleResult> {
  return rate('dislike', ctx, track, io)
}
