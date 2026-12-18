import type { Language, SendResult, TrackTags } from '../../shared/types'

export function getErrorMessage(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err)
  const idx = msg.lastIndexOf('Error: ')
  return idx >= 0 ? msg.slice(idx + 'Error: '.length) : msg
}

/**
 * Fold a string into a search-friendly form. Latin diacritics, Arabic
 * diacritics and tatweel are dropped, and Arabic letter variants that people
 * type interchangeably collapse onto one form.
 */
export function normalizeForSearch(value: string): string {
  if (!value) return ''
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f\u064b-\u065f\u0670\u06d6-\u06ed]/g, '')
    .replace(/\u0640/g, '')
    .replace(/\u0649/g, '\u064a')
    .replace(/\u0629/g, '\u0647')
    .toLowerCase()
    .trim()
}

/** True when `haystack` matches `needle`, ignoring Arabic spelling variants. */
export function matchesSearch(haystack: string, needle: string): boolean {
  const q = normalizeForSearch(needle)
  if (!q) return true
  return normalizeForSearch(haystack).includes(q)
}

export function formatDate(timestamp: number, lang: Language): string {
  if (!Number.isFinite(timestamp) || timestamp <= 0) return '—'
  const locale = lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB'
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'short',
    day: '2-digit'
  }).format(new Date(timestamp))
}

export function mediaUrl(filePath: string): string {
  const normalized = filePath.replace(/\\/g, '/')
  const prefix = normalized.startsWith('/') ? 'file://' : 'file:///'
  return prefix + normalized.split('/').map(encodeURIComponent).join('/')
}

/** URL for a cached cover image served by the main process. */
export function coverUrl(key: string): string {
  return `soundbox-asset://cover/${encodeURIComponent(key)}`
}

interface TrackMetaLike {
  name: string
  tags?: TrackTags
}

/** Prefer the embedded title, falling back to the file name. */
export function trackTitle(track: TrackMetaLike): string {
  const title = track.tags?.title?.trim()
  return title || track.name
}

export function trackArtist(track: TrackMetaLike): string {
  return track.tags?.artist?.trim() ?? ''
}

/** Artist and album for a secondary line, empty when neither is tagged. */
export function trackByline(track: TrackMetaLike): string {
  return [trackArtist(track), track.tags?.album?.trim()].filter(Boolean).join(' · ')
}

interface SearchableTrack extends TrackMetaLike {
  fileName: string
  folderName: string
}

/** Search names, paths and embedded tags with the same Arabic-aware folding. */
export function trackMatchesSearch(track: SearchableTrack, query: string): boolean {
  return [
    track.name,
    track.fileName,
    track.folderName,
    track.tags?.title,
    track.tags?.artist,
    track.tags?.album,
    track.tags?.genre,
    track.tags?.year != null ? String(track.tags.year) : undefined
  ].some((value) => typeof value === 'string' && value.length > 0 && matchesSearch(value, query))
}

/**
 * Where the audio for a track actually lives. A track that was moved out of the
 * library no longer exists at its library path — its exported copy is the only
 * one left.
 */
export function playablePath(track: {
  path: string
  moved?: boolean
  exportedPath?: string
}): string {
  return track.moved && track.exportedPath ? track.exportedPath : track.path
}

const CAR_UNFRIENDLY = new Set(['.flac', '.ogg', '.oga', '.opus', '.m4a', '.aac', '.wav'])

/**
 * Most car head units only read MP3. This is a hint for the export notice, not
 * a hard rule — plenty of newer units handle more.
 */
export function isCarFriendlyAudio(ext: string): boolean {
  return !CAR_UNFRIENDLY.has(String(ext || '').toLowerCase())
}

/** Playback clock: floors to whole seconds, adding an hours field past 1h. */
export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const s = Math.floor(seconds)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const r = s % 60
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m)
  return h > 0 ? `${h}:${mm}:${String(r).padStart(2, '0')}` : `${mm}:${String(r).padStart(2, '0')}`
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—'
  const units = ['B', 'KB', 'MB', 'GB']
  let i = 0
  let v = bytes
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i++
  }
  return `${v >= 100 || i === 0 ? Math.round(v) : v.toFixed(1)} ${units[i]}`
}

export function shuffleArray<T>(arr: readonly T[]): T[] {
  const a = arr.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = a[i]
    a[i] = a[j]
    a[j] = tmp
  }
  return a
}

function slash(relativePath: string): string {
  return relativePath.replace(/\\/g, '/')
}

/**
 * Collect every ancestor folder path (base-relative) that contains at least
 * one track, so the user can pick any folder and play everything under it.
 */
export function computeFolders(tracks: { relativePath: string }[]): string[] {
  const set = new Set<string>()
  for (const track of tracks) {
    const parts = slash(track.relativePath).split('/')
    if (parts.length <= 1) continue
    parts.pop()
    let acc = ''
    for (const part of parts) {
      acc = acc ? `${acc}/${part}` : part
      set.add(acc)
    }
  }
  return [...set].sort((a, b) => a.localeCompare(b))
}

/** Keep only tracks located inside the given folder (recursively). */
export function filterByFolder<T extends { relativePath: string }>(list: T[], folder: string): T[] {
  if (!folder) return list
  return list.filter((t) => slash(t.relativePath).startsWith(folder + '/'))
}

export type SortKey = 'name' | 'artist' | 'duration' | 'mtime' | 'folder'

interface TrackLike {
  name: string
  tags?: TrackTags
  duration: number
  mtime: number
  path: string
  relativePath: string
}

export function sortTracks<T extends TrackLike>(tracks: T[], key: SortKey): T[] {
  const arr = tracks.slice()
  if (key === 'name') arr.sort((a, b) => trackTitle(a).localeCompare(trackTitle(b)))
  else if (key === 'artist') {
    arr.sort((a, b) => {
      const aArtist = trackArtist(a)
      const bArtist = trackArtist(b)
      if (!aArtist !== !bArtist) return aArtist ? -1 : 1
      return (
        aArtist.localeCompare(bArtist) ||
        (a.tags?.album ?? '').localeCompare(b.tags?.album ?? '') ||
        trackTitle(a).localeCompare(trackTitle(b))
      )
    })
  }
  else if (key === 'duration') arr.sort((a, b) => b.duration - a.duration)
  else if (key === 'folder') {
    arr.sort(
      (a, b) =>
        a.relativePath.localeCompare(b.relativePath) ||
        trackTitle(a).localeCompare(trackTitle(b))
    )
  } else arr.sort((a, b) => b.mtime - a.mtime)
  return arr
}

export interface SendSummary {
  copied: number
  copiedCollections: number
  alreadyThere: number
  conflicts: number
  failed: number
  missingSource: number
  destinationMissing: number
  errors: number
}

/** Add up the per-collection results of a single multi-send action. */
export function summarizeSendResults(results: SendResult[]): SendSummary {
  const summary: SendSummary = {
    copied: 0,
    copiedCollections: 0,
    alreadyThere: 0,
    conflicts: 0,
    failed: 0,
    missingSource: 0,
    destinationMissing: 0,
    errors: 0
  }
  for (const result of results) {
    summary.copied += result.copied
    if (result.copied > 0) summary.copiedCollections++
    summary.alreadyThere += result.alreadyThere
    summary.conflicts += result.conflicts
    summary.failed += result.failed
    summary.missingSource += result.missingSource
    if (result.destinationMissing) summary.destinationMissing++
    if (result.error) summary.errors++
  }
  return summary
}

/**
 * Opaque undo tokens for one send action. If any new copy in the action could
 * not be removed again, the whole action is treated as non-undoable.
 */
export function undoIdsForSendResults(results: SendResult[]): string[] {
  if (results.some((result) => result.copied > 0 && !result.undoId)) return []
  return results
    .map((result) => result.undoId)
    .filter((id): id is string => Boolean(id))
}

/**
 * Group tracks that share a title across different folders, which is what the
 * Duplicates page promises. Several formats of the same song in one folder are
 * not reported.
 */
export function findDuplicates<T extends TrackLike>(tracks: T[]): { key: string; tracks: T[] }[] {
  const map = new Map<string, T[]>()
  for (const t of tracks) {
    const key = normalizeForSearch(t.name)
    if (!key) continue
    const arr = map.get(key) ?? []
    arr.push(t)
    map.set(key, arr)
  }
  return [...map.entries()]
    .map(([key, v]) => ({
      key,
      tracks: v,
      folders: new Set(v.map((t) => folderOf(t.path))).size
    }))
    .filter((g) => g.tracks.length > 1 && g.folders > 1)
    .map(({ key, tracks: group }) => ({ key, tracks: group }))
}

function folderOf(filePath: string): string {
  const idx = Math.max(filePath.lastIndexOf('/'), filePath.lastIndexOf('\\'))
  return idx > 0 ? filePath.slice(0, idx) : ''
}

export function basenameOfPath(value: string): string {
  const clean = value.replace(/[\\/]+$/, '')
  const parts = clean.split(/[\\/]/)
  return parts[parts.length - 1] || clean
}

/** The last few segments of a path, for compact display next to a full-path title. */
export function tailPath(value: string, segments = 2): string {
  const clean = value.replace(/[\\/]+$/, '')
  if (!clean) return value
  const parts = clean.split(/[\\/]/).filter(Boolean)
  if (parts.length === 0) return clean
  return parts.slice(-segments).join('/')
}

export function getInitial(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return '•'
  return Array.from(trimmed)[0].toUpperCase()
}

/** Tiny deterministic string hash (FNV-1a), used for cover art colors. */
export function hashString(value: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

const COVER_PALETTES: Array<[string, string]> = [
  ['#d9ff63', '#57e39f'],
  ['#ff9a70', '#ffd36e'],
  ['#6f8cff', '#8be7ff'],
  ['#ff79b0', '#ffbd7a'],
  ['#a98cff', '#6ed6ff'],
  ['#f7d568', '#f08b5b'],
  ['#79e0c1', '#4c9dff'],
  ['#f08cff', '#ff8a70']
]

const COVER_PATTERNS = ['rings', 'bars', 'grid'] as const

export type CoverPattern = (typeof COVER_PATTERNS)[number]

export interface CoverStyle {
  c1: string
  c2: string
  pattern: CoverPattern
  angle: number
}

/** Deterministic placeholder cover derived from a track or collection name. */
export function coverStyle(seed: string): CoverStyle {
  const hash = hashString(seed || 'soundbox')
  const palette = COVER_PALETTES[hash % COVER_PALETTES.length]
  return {
    c1: palette[0],
    c2: palette[1],
    pattern: COVER_PATTERNS[Math.floor(hash / COVER_PALETTES.length) % COVER_PATTERNS.length],
    angle: 120 + (hash % 4) * 35
  }
}
