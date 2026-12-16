import { promises as fs, type Stats } from 'fs'
import path from 'path'
import { parseFile } from 'music-metadata'
import type { Track } from '../shared/types'

export const AUDIO_EXTENSIONS = new Set([
  '.mp3',
  '.flac',
  '.wav',
  '.ogg',
  '.oga',
  '.opus',
  '.m4a',
  '.aac'
])

export function isAudioFile(fileName: string): boolean {
  return AUDIO_EXTENSIONS.has(path.extname(fileName).toLowerCase())
}

/** A file's duration as measured before, keyed by its size and mtime. */
export interface DurationCacheEntry {
  size: number
  mtime: number
  duration: number
}

export interface DurationCache {
  entries: Record<string, DurationCacheEntry>
  /** Set when the cache gained or lost an entry and should be written back. */
  dirty: boolean
}

export function createDurationCache(
  entries: Record<string, DurationCacheEntry> = {}
): DurationCache {
  return { entries, dirty: false }
}

export function buildRelativePath(baseDir: string, filePath: string): string {
  return path.relative(baseDir, filePath)
}

export interface ScanOptions {
  /** Directories to skip (the destinations, when they live inside the tree). */
  exclude?: string[]
  /**
   * Durations measured by an earlier scan. A file whose size and mtime still
   * match is not parsed again, which is what makes a rescan cheap.
   */
  cache?: DurationCache
}

async function statOrNull(filePath: string): Promise<Stats | null> {
  try {
    return await fs.stat(filePath)
  } catch {
    return null
  }
}

async function realpathOrNull(filePath: string): Promise<string | null> {
  try {
    return await fs.realpath(filePath)
  } catch {
    return null
  }
}

/**
 * Recursively scan a directory and collect every supported audio file.
 * Symlinks are skipped to avoid cycles. Resulting tracks are sorted by path.
 */
export async function scanDirectory(baseDir: string, options: ScanOptions = {}): Promise<Track[]> {
  const tracks: Track[] = []
  const root = path.resolve(baseDir)
  const excluded = new Set(
    (options.exclude ?? [])
      .filter((d) => typeof d === 'string' && d)
      .map((d) => path.resolve(d))
  )

  async function walk(dir: string): Promise<void> {
    let entries
    try {
      entries = await fs.readdir(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name)
      if (entry.isSymbolicLink()) continue
      if (entry.isDirectory()) {
        if (excluded.has(path.resolve(full))) continue
        await walk(full)
      } else if (entry.isFile() && isAudioFile(entry.name)) {
        let size = 0
        let mtime = 0
        try {
          const st = await fs.stat(full)
          size = st.size
          mtime = st.mtimeMs
        } catch {
          // keep 0 if the file cannot be stat'ed
        }
        const rel = buildRelativePath(root, full)
        const relDir = path.dirname(rel)
        tracks.push({
          id: full,
          path: full,
          name: path.basename(entry.name, path.extname(entry.name)),
          fileName: entry.name,
          relativePath: rel,
          folderName: relDir === '.' ? path.basename(root) : relDir,
          baseDir: root,
          ext: path.extname(entry.name).toLowerCase(),
          size,
          duration: 0,
          mtime
        })
      }
    }
  }

  await walk(root)
  tracks.sort((a, b) => a.relativePath.localeCompare(b.relativePath))
  await fillDurations(tracks, options.cache)
  if (options.cache) pruneCache(options.cache, root, tracks)
  return tracks
}

/** Drop cache entries for files under `root` that the scan no longer found. */
function pruneCache(cache: DurationCache, root: string, tracks: Track[]): void {
  const seen = new Set(tracks.map((t) => t.path))
  for (const key of Object.keys(cache.entries)) {
    if (!key.startsWith(root + path.sep)) continue
    if (seen.has(key)) continue
    delete cache.entries[key]
    cache.dirty = true
  }
}

async function withConcurrency<T>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<void>
): Promise<void> {
  let next = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++
      await fn(items[i])
    }
  })
  await Promise.all(workers)
}

async function fillDurations(tracks: Track[], cache?: DurationCache): Promise<void> {
  await withConcurrency(tracks, 8, async (track) => {
    const cached = cache?.entries[track.path]
    if (cached && cached.size === track.size && cached.mtime === track.mtime) {
      track.duration = cached.duration
      return
    }
    let duration = 0
    try {
      const meta = await parseFile(track.path)
      const d = meta.format.duration
      if (typeof d === 'number' && Number.isFinite(d)) duration = d
    } catch {
      duration = 0
    }
    track.duration = duration
    if (cache) {
      cache.entries[track.path] = { size: track.size, mtime: track.mtime, duration }
      cache.dirty = true
    }
  })
}

/**
 * A base-relative track path must stay a plain relative path: no absolute
 * prefix, no drive letter, and no `..` segment. Liked/disliked lists live in a
 * user-writable JSON file, so this is checked before anything is written or
 * deleted.
 */
export function isTrackRelativePathSafe(relativePath: string): boolean {
  if (typeof relativePath !== 'string' || !relativePath) return false
  if (relativePath.startsWith('/')) return false
  if (/^[a-zA-Z]:/.test(relativePath)) return false
  return !relativePath.split(/[\\/]/).includes('..')
}

/**
 * Resolve the path at which an export of `track` lives inside `destinationDir`,
 * recreating its base-relative folder layout. The file name always comes from
 * the source file itself, so no caller can point this at another file.
 *
 * Returns `null` when the destination is empty, the target would escape it, or
 * the target is the original file.
 */
export function resolveExportTarget(track: Track, destinationDir: string): string | null {
  if (!destinationDir) return null
  if (!isTrackRelativePathSafe(track.relativePath)) return null
  const base = path.resolve(destinationDir)
  const dest = path.resolve(base, path.dirname(track.relativePath), path.basename(track.path))
  if (dest !== base && !dest.startsWith(base + path.sep)) return null
  if (dest === path.resolve(track.path)) return null
  return dest
}

/** Size of a regular file, or null when it is missing or not a file. */
export async function fileSizeOrNull(filePath: string): Promise<number | null> {
  const st = await statOrNull(filePath)
  return st && st.isFile() ? Number(st.size) : null
}

/** True when both paths name the same file on disk, following symlinks. */
export async function isSameFileOnDisk(a: string, b: string): Promise<boolean> {
  const [sa, sb] = await Promise.all([statOrNull(a), statOrNull(b)])
  if (!sa || !sb) return false
  return sa.dev === sb.dev && sa.ino === sb.ino
}

/**
 * True when writing to `dest` would land on `track`'s own file, directly,
 * through a symlinked folder, or through a case-insensitive filesystem.
 */
export async function reachesSourceFile(track: Track, dest: string): Promise<boolean> {
  if (await isSameFileOnDisk(dest, track.path)) return true
  const [destDir, srcDir] = await Promise.all([
    realpathOrNull(path.dirname(dest)),
    realpathOrNull(path.dirname(track.path))
  ])
  if (!destDir || !srcDir) return false
  return destDir === srcDir && path.basename(dest) === path.basename(track.path)
}

/** Byte-for-byte comparison, streamed in chunks so large files stay cheap. */
export async function filesHaveSameContent(a: string, b: string): Promise<boolean> {
  const [sa, sb] = await Promise.all([statOrNull(a), statOrNull(b)])
  if (!sa || !sb || !sa.isFile() || !sb.isFile() || sa.size !== sb.size) return false
  const size = Number(sa.size)
  if (size === 0) return true
  const [fa, fb] = await Promise.all([fs.open(a, 'r'), fs.open(b, 'r')])
  try {
    const chunk = 64 * 1024
    const bufA = Buffer.allocUnsafe(chunk)
    const bufB = Buffer.allocUnsafe(chunk)
    let pos = 0
    while (pos < size) {
      const len = Math.min(chunk, size - pos)
      const [ra, rb] = await Promise.all([fa.read(bufA, 0, len, pos), fb.read(bufB, 0, len, pos)])
      if (ra.bytesRead !== rb.bytesRead || ra.bytesRead === 0) return false
      if (!bufA.subarray(0, ra.bytesRead).equals(bufB.subarray(0, rb.bytesRead))) return false
      pos += ra.bytesRead
    }
    return true
  } finally {
    await Promise.all([fa.close(), fb.close()])
  }
}

/**
 * Copy a track to the destination folder, recreating its relative folder
 * layout so files sharing a name never overwrite each other.
 *
 * A file that already sits at the target is only replaced when this app put it
 * there (`allowOverwrite`) or when it is already an identical copy; anything
 * else is reported as a conflict rather than destroyed.
 *
 * Resolves to the export path, or `null` when the destination is the source.
 */
export async function copyTrackToDestination(
  track: Track,
  destinationDir: string,
  allowOverwrite = false
): Promise<string | null> {
  const dest = resolveExportTarget(track, destinationDir)
  if (!dest) return null
  await fs.mkdir(path.dirname(dest), { recursive: true })
  if (await reachesSourceFile(track, dest)) return null
  const existing = await statOrNull(dest)
  if (existing) {
    if (!existing.isFile()) {
      throw new Error(`destination path is not a file: ${dest}`)
    }
    if (allowOverwrite) {
      await fs.copyFile(track.path, dest)
      return dest
    }
    if (await filesHaveSameContent(dest, track.path)) return dest
    throw new Error(`destination already contains another file: ${dest}`)
  }
  await fs.copyFile(track.path, dest)
  return dest
}

export type CopyStatus = 'copied' | 'already' | 'conflict' | 'missing-source' | 'invalid' | 'failed'

export interface CopyOutcome {
  status: CopyStatus
  path: string | null
  error?: string
}

/**
 * Copy a track into a collection and classify the outcome instead of throwing.
 * `allowOverwrite` is only true when this app already copied that exact target
 * for that collection.
 */
export async function copyTrackToCollection(
  track: Track,
  destinationDir: string,
  allowOverwrite: boolean
): Promise<CopyOutcome> {
  const dest = resolveExportTarget(track, destinationDir)
  if (!dest) return { status: 'invalid', path: null }
  if ((await fileSizeOrNull(track.path)) == null) return { status: 'missing-source', path: null }
  if (await reachesSourceFile(track, dest)) return { status: 'invalid', path: null }
  try {
    const existing = await statOrNull(dest)
    if (existing) {
      if (!existing.isFile()) {
        return { status: 'failed', path: null, error: `destination path is not a file: ${dest}` }
      }
      if (await filesHaveSameContent(dest, track.path)) {
        return { status: 'already', path: dest }
      }
      if (!allowOverwrite) {
        return {
          status: 'conflict',
          path: dest,
          error: `destination already contains another file: ${dest}`
        }
      }
      await fs.mkdir(path.dirname(dest), { recursive: true })
      await fs.copyFile(track.path, dest)
      return { status: 'copied', path: dest }
    }
    await copyTrackToDestination(track, destinationDir, false)
    return { status: 'copied', path: dest }
  } catch (err) {
    return { status: 'failed', path: null, error: String(err) }
  }
}

/**
 * Check that `exportPath` is a trustworthy copy of `track`, so removing the
 * source cannot lose anything. Returns the reason when it is not.
 */
export async function verifyExportedCopy(
  track: Track,
  exportPath: string
): Promise<string | null> {
  if (await reachesSourceFile(track, exportPath)) return 'the copy resolves to the source file'
  const [copySize, sourceSize] = await Promise.all([
    fileSizeOrNull(exportPath),
    fileSizeOrNull(track.path)
  ])
  if (copySize == null) return 'the copy is missing'
  if (sourceSize == null) return 'the source is missing'
  if (copySize !== sourceSize) return 'the copy has a different size'
  if (!(await filesHaveSameContent(exportPath, track.path))) {
    return 'the copy differs from the source'
  }
  return null
}

/**
 * The absolute path of the copy this app made for `track`, or `null` when there
 * is nothing safe to delete.
 */
export async function resolveExportForDeletion(
  track: Track,
  recordedPath: string | undefined,
  destinationDir: string
): Promise<string | null> {
  if (recordedPath && !(await reachesSourceFile(track, recordedPath))) {
    const st = await statOrNull(recordedPath)
    if (st?.isFile()) return recordedPath
  }
  for (const dir of [destinationDir, recordedPath ? path.dirname(recordedPath) : '']) {
    if (!dir) continue
    const derived = resolveExportTarget(track, dir)
    if (!derived) continue
    if (await reachesSourceFile(track, derived)) continue
    const st = await statOrNull(derived)
    if (!st?.isFile()) continue
    if (await filesHaveSameContent(derived, track.path)) return derived
  }
  return null
}

/**
 * Delete a previously exported copy. Returns true when a regular file was
 * actually removed. Missing files are treated as a no-op.
 */
export async function deleteExportedFile(filePath: string): Promise<boolean> {
  try {
    const st = await fs.stat(filePath)
    if (!st.isFile()) return false
    await fs.unlink(filePath)
    return true
  } catch {
    return false
  }
}

/**
 * Remove the folders an export left behind, walking up from `filePath` towards
 * (but never past) `stopAt`. Only empty folders are removed.
 */
export async function pruneEmptyExportFolders(filePath: string, stopAt: string): Promise<void> {
  if (!stopAt) return
  const stop = (await realpathOrNull(stopAt)) ?? path.resolve(stopAt)
  let dir = path.dirname(path.resolve(filePath))
  for (;;) {
    const real = await realpathOrNull(dir)
    if (!real || real === stop || !real.startsWith(stop + path.sep)) return
    try {
      const entries = await fs.readdir(dir)
      if (entries.length > 0) return
      await fs.rmdir(dir)
    } catch {
      return
    }
    dir = path.dirname(dir)
  }
}
