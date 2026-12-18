import { promises as fs, existsSync, mkdirSync, renameSync, writeFileSync } from 'fs'
import path from 'path'
import type {
  Collection,
  CollectionCopy,
  Language,
  Settings,
  ThemePreference,
  Track
} from '../shared/types'
import {
  cleanTrackTags,
  isCoverCacheKey,
  type DurationCacheEntry
} from './library'
import { log } from './logger'
import { getDataDir } from './paths'

/**
 * Version of the on-disk shape of settings.json, liked.json and disliked.json.
 *
 * Bump it whenever a change cannot be read by the previous version, and handle
 * the old shape in the readers below.
 */
export const SCHEMA_VERSION = 3

interface TrackListFile {
  schemaVersion: number
  tracks: Track[]
}

/** A folder this app has opened before, identified by its file system id. */
export interface KnownFolder {
  path: string
  dev: number
  ino: number
  lastOpened: number
}

interface FolderListFile {
  schemaVersion: number
  folders: KnownFolder[]
}

interface CollectionsFile {
  schemaVersion: number
  collections: Collection[]
}

interface CopiesFile {
  schemaVersion: number
  copies: CollectionCopy[]
}

export interface StoredSettings extends Settings {
  schemaVersion: number
}

export interface WindowBounds {
  x: number
  y: number
  width: number
  height: number
}

export const DEFAULT_SETTINGS: Settings = {
  language: 'en',
  theme: 'system',
  baseDir: '',
  likeDir: '',
  dislikeDir: '',
  playbackRate: 1,
  eqPreset: 'flat'
}

function settingsPath(): string {
  return path.join(getDataDir(), 'settings.json')
}

function likedPath(): string {
  return path.join(getDataDir(), 'liked.json')
}

function dislikedPath(): string {
  return path.join(getDataDir(), 'disliked.json')
}

function windowPath(): string {
  return path.join(getDataDir(), 'window.json')
}

function metadataPath(): string {
  return path.join(getDataDir(), 'metadata.json')
}

function foldersPath(): string {
  return path.join(getDataDir(), 'folders.json')
}

function collectionsPath(): string {
  return path.join(getDataDir(), 'collections.json')
}

function copiesPath(): string {
  return path.join(getDataDir(), 'collection-copies.json')
}

async function writeJsonAtomic(file: string, data: unknown): Promise<void> {
  await fs.mkdir(getDataDir(), { recursive: true })
  const tmp = file + '.tmp'
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), 'utf8')
  await fs.rename(tmp, file)
}

function isLanguage(value: unknown): value is Language {
  return value === 'en' || value === 'ar'
}

function isTheme(value: unknown): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark'
}

export async function loadSettings(): Promise<StoredSettings> {
  try {
    const raw = await fs.readFile(settingsPath(), 'utf8')
    const parsed = JSON.parse(raw) as Partial<StoredSettings> & { destinationDir?: string }
    const likeDir =
      typeof parsed.likeDir === 'string'
        ? parsed.likeDir
        : typeof parsed.destinationDir === 'string'
          ? parsed.destinationDir
          : ''
    return {
      schemaVersion:
        typeof parsed.schemaVersion === 'number' && Number.isFinite(parsed.schemaVersion)
          ? parsed.schemaVersion
          : 0,
      language: isLanguage(parsed.language) ? parsed.language : 'en',
      theme: isTheme(parsed.theme) ? parsed.theme : 'system',
      baseDir: typeof parsed.baseDir === 'string' ? parsed.baseDir : '',
      likeDir,
      dislikeDir: typeof parsed.dislikeDir === 'string' ? parsed.dislikeDir : '',
      playbackRate:
        typeof parsed.playbackRate === 'number' && parsed.playbackRate > 0
          ? parsed.playbackRate
          : 1,
      eqPreset: typeof parsed.eqPreset === 'string' && parsed.eqPreset ? parsed.eqPreset : 'flat'
    }
  } catch {
    return { ...DEFAULT_SETTINGS, schemaVersion: SCHEMA_VERSION }
  }
}

export async function saveSettings(s: Settings): Promise<void> {
  await writeJsonAtomic(settingsPath(), { ...s, schemaVersion: SCHEMA_VERSION })
}

/**
 * The folders seen so far. A directory is identified by its device and inode,
 * which survive a rename or move within the same file system. That is what
 * lets the app recognise "the same folder" after it has been relocated.
 */
export async function loadKnownFolders(): Promise<KnownFolder[]> {
  try {
    const parsed = JSON.parse(await fs.readFile(foldersPath(), 'utf8')) as
      | Partial<FolderListFile>
      | unknown[]
    const folders = Array.isArray(parsed) ? parsed : parsed?.folders
    if (!Array.isArray(folders)) return []
    return folders.filter(
      (f): f is KnownFolder =>
        !!f &&
        typeof f === 'object' &&
        typeof (f as KnownFolder).path === 'string' &&
        typeof (f as KnownFolder).dev === 'number' &&
        typeof (f as KnownFolder).ino === 'number'
    )
  } catch {
    return []
  }
}

export async function saveKnownFolders(folders: KnownFolder[]): Promise<void> {
  try {
    await writeJsonAtomic(foldersPath(), { schemaVersion: SCHEMA_VERSION, folders })
  } catch {
    // Losing the folder registry only costs a re-scan.
  }
}

/** Metadata measured by earlier scans, so a rescan only parses what changed. */
export async function loadMetadataCache(): Promise<Record<string, DurationCacheEntry>> {
  try {
    const raw = await fs.readFile(metadataPath(), 'utf8')
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const out: Record<string, DurationCacheEntry> = {}
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      const entry = value as Partial<DurationCacheEntry>
      if (
        typeof entry?.size === 'number' &&
        typeof entry.mtime === 'number' &&
        typeof entry.duration === 'number'
      ) {
        const cached: DurationCacheEntry = {
          size: entry.size,
          mtime: entry.mtime,
          duration: entry.duration
        }
        if (
          typeof entry.metadataVersion === 'number' &&
          Number.isFinite(entry.metadataVersion)
        ) {
          cached.metadataVersion = entry.metadataVersion
        }
        const tags = cleanTrackTags(entry.tags)
        if (tags) cached.tags = tags
        if (isCoverCacheKey(entry.coverKey)) cached.coverKey = entry.coverKey
        out[key] = cached
      }
    }
    return out
  } catch {
    return {}
  }
}

export async function saveMetadataCache(
  entries: Record<string, DurationCacheEntry>
): Promise<void> {
  try {
    await writeJsonAtomic(metadataPath(), entries)
  } catch {
    // A cache that cannot be written only costs time on the next scan.
  }
}

export async function loadWindowBounds(): Promise<WindowBounds | null> {
  try {
    const raw = await fs.readFile(windowPath(), 'utf8')
    const parsed = JSON.parse(raw) as Partial<WindowBounds>
    if (typeof parsed.width === 'number' && typeof parsed.height === 'number') {
      return {
        x: typeof parsed.x === 'number' ? parsed.x : 0,
        y: typeof parsed.y === 'number' ? parsed.y : 0,
        width: parsed.width,
        height: parsed.height
      }
    }
    return null
  } catch {
    return null
  }
}

export async function saveWindowBounds(b: WindowBounds): Promise<void> {
  try {
    await writeJsonAtomic(windowPath(), b)
  } catch {
    // Losing the window position is not worth failing over.
  }
}

/**
 * Synchronous variant used on window close, where the process may exit before
 * an async write would have completed.
 */
export function saveWindowBoundsSync(b: WindowBounds): void {
  try {
    mkdirSync(getDataDir(), { recursive: true })
    const tmp = windowPath() + '.tmp'
    writeFileSync(tmp, JSON.stringify(b, null, 2), 'utf8')
    renameSync(tmp, windowPath())
  } catch {
    // Losing the window position is not worth failing a quit over.
  }
}

function isStoredTrack(value: unknown): value is Track {
  if (!value || typeof value !== 'object') return false
  const t = value as Partial<Track>
  return (
    typeof t.path === 'string' &&
    t.path.length > 0 &&
    typeof t.relativePath === 'string' &&
    t.relativePath.length > 0
  )
}

/**
 * Normalise a list coming from disk or from a backup file: keep only usable
 * records (the file is user-writable) and fill in display fields an older
 * version may not have written.
 */
function normalizeTracks(value: unknown, keepExports: boolean): Track[] {
  if (!Array.isArray(value)) return []
  return value.filter(isStoredTrack).map((t) => {
    const entry = { ...t }
    if (!keepExports) {
      delete entry.exportedPath
      delete entry.exportedDir
    }
    if (typeof entry.fileName !== 'string' || !entry.fileName) {
      entry.fileName = path.basename(entry.path)
    }
    if (typeof entry.name !== 'string' || !entry.name) {
      entry.name = entry.fileName.replace(/\.[^.]+$/, '')
    }
    if (typeof entry.folderName !== 'string') entry.folderName = ''
    if (typeof entry.duration !== 'number' || !Number.isFinite(entry.duration)) {
      entry.duration = 0
    }
    const tags = cleanTrackTags(entry.tags)
    if (tags) entry.tags = tags
    else delete entry.tags
    if (!isCoverCacheKey(entry.coverKey)) delete entry.coverKey
    return entry
  })
}

/** Tracks read from a backup file, with machine-specific export paths removed. */
export function normalizeImportedTracks(value: unknown): Track[] {
  return normalizeTracks(value, false)
}

async function loadTrackList(file: string): Promise<Track[]> {
  let parsed: unknown
  try {
    parsed = JSON.parse(await fs.readFile(file, 'utf8'))
  } catch {
    return []
  }

  if (Array.isArray(parsed)) {
    const tracks = normalizeTracks(parsed, true)
    await backupBeforeMigration(file)
    try {
      await saveTrackList(file, tracks)
      log.info('store', `migrated ${path.basename(file)} to schema ${SCHEMA_VERSION}`)
    } catch (err) {
      log.error('store', `could not migrate ${path.basename(file)}`, err)
    }
    return tracks
  }

  if (parsed && typeof parsed === 'object') {
    const wrapper = parsed as Partial<TrackListFile>
    if (typeof wrapper.schemaVersion === 'number' && wrapper.schemaVersion > SCHEMA_VERSION) {
      log.warn(
        'store',
        `${path.basename(file)} was written by a newer version (schema ${wrapper.schemaVersion})`
      )
    }
    if (Array.isArray(wrapper.tracks)) return normalizeTracks(wrapper.tracks, true)
  }
  return []
}

/** Keep the pre-migration file once, next to the migrated one. */
async function backupBeforeMigration(file: string): Promise<void> {
  const backup = `${file}.v0.bak`
  try {
    if (existsSync(backup)) return
    await fs.copyFile(file, backup)
  } catch {
    // A missing backup must not stop the migration itself.
  }
}

async function saveTrackList(file: string, tracks: Track[]): Promise<void> {
  const payload: TrackListFile = { schemaVersion: SCHEMA_VERSION, tracks }
  await writeJsonAtomic(file, payload)
}

export async function loadLiked(): Promise<Track[]> {
  return loadTrackList(likedPath())
}

export async function saveLiked(tracks: Track[]): Promise<void> {
  await saveTrackList(likedPath(), tracks)
}

export async function loadDisliked(): Promise<Track[]> {
  return loadTrackList(dislikedPath())
}

export async function saveDisliked(tracks: Track[]): Promise<void> {
  await saveTrackList(dislikedPath(), tracks)
}

function validCollection(value: unknown): value is Collection {
  if (!value || typeof value !== 'object') return false
  const c = value as Partial<Collection>
  return (
    typeof c.id === 'string' &&
    c.id.length > 0 &&
    typeof c.name === 'string' &&
    typeof c.path === 'string' &&
    c.path.length > 0 &&
    typeof c.createdAt === 'number'
  )
}

export async function loadCollections(): Promise<Collection[]> {
  try {
    const parsed = JSON.parse(await fs.readFile(collectionsPath(), 'utf8')) as Partial<CollectionsFile>
    return Array.isArray(parsed.collections) ? parsed.collections.filter(validCollection) : []
  } catch {
    return []
  }
}

export async function saveCollections(collections: Collection[]): Promise<void> {
  const payload: CollectionsFile = { schemaVersion: SCHEMA_VERSION, collections }
  await writeJsonAtomic(collectionsPath(), payload)
}

function validCopy(value: unknown): value is CollectionCopy {
  if (!value || typeof value !== 'object') return false
  const c = value as Partial<CollectionCopy>
  return (
    typeof c.collectionId === 'string' &&
    typeof c.trackPath === 'string' &&
    typeof c.exportedPath === 'string' &&
    typeof c.relativePath === 'string' &&
    typeof c.copiedAt === 'number'
  )
}

export async function loadCollectionCopies(): Promise<CollectionCopy[]> {
  try {
    const parsed = JSON.parse(await fs.readFile(copiesPath(), 'utf8')) as Partial<CopiesFile>
    return Array.isArray(parsed.copies) ? parsed.copies.filter(validCopy) : []
  } catch {
    return []
  }
}

export async function saveCollectionCopies(copies: CollectionCopy[]): Promise<void> {
  const payload: CopiesFile = { schemaVersion: SCHEMA_VERSION, copies }
  await writeJsonAtomic(copiesPath(), payload)
}
