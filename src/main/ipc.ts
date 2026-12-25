import { promises as fs } from 'fs'
import path from 'path'
import { randomUUID } from 'crypto'
import { app, BrowserWindow, clipboard, dialog, ipcMain, nativeTheme, shell } from 'electron'
import type {
  AppState,
  CollectionCopy,
  CollectionError,
  CollectionSaveResult,
  ExportProgress,
  ExportResult,
  FolderAdoptResult,
  ImportResult,
  Language,
  MoveResult,
  RemoveCollectionResult,
  SendProgress,
  SendResult,
  ThemePreference,
  ToggleResult,
  Track,
  UndoResult,
  UpdateDownloadProgress,
  UpdateDownloadResult
} from '../shared/types'
import {
  loadCollectionCopies,
  loadCollections,
  loadDisliked,
  loadLiked,
  loadMetadataCache,
  loadSettings,
  normalizeImportedTracks,
  saveCollectionCopies,
  saveCollections,
  saveDisliked,
  saveLiked,
  saveMetadataCache,
  saveSettings,
  SCHEMA_VERSION
} from './store'
import {
  copyTrackToCollection,
  copyTrackToDestination,
  createDurationCache,
  deleteExportedFile,
  fileSizeOrNull,
  isAudioFile,
  isTrackRelativePathSafe,
  pruneEmptyExportFolders,
  resolveExportForDeletion,
  resolveExportTarget,
  scanDirectory,
  verifyExportedCopy
} from './library'
import { rate, type RatingIo, type RatingKind } from './ratings'
import { checkForUpdates } from './updates'
import { updateMpris } from './mpris'
import { getLogFilePath, log } from './logger'
import { rebindFolder, rememberFolder } from './folders'
import { getCoverCacheDir } from './paths'
import { setMainLanguage, t as mt } from './i18n'
import {
  MAX_COLLECTION_NAME,
  cleanCollectionName,
  sendTracksToCollection,
  summarizeCollections,
  validateCollection
} from './collections'
import { UndoStore, applyUndoBatches, type UndoEntry } from './undo'
import { downloadUpdateAsset, fetchUpdateChecksum } from './update-download'

/**
 * A track handed over from the renderer is untrusted input: it decides where an
 * exported copy is written and, on undo, what gets deleted. Only a well-formed
 * record with a plain base-relative path is accepted.
 */
function isUsableTrack(track: unknown): track is Track {
  if (!track || typeof track !== 'object') return false
  const t = track as Partial<Track>
  if (typeof t.path !== 'string' || !t.path) return false
  return isTrackRelativePathSafe(t.relativePath as string)
}

const ratingIo: RatingIo = {
  copy: copyTrackToDestination,
  remove: deleteExportedFile,
  pruneEmptyFolders: pruneEmptyExportFolders,
  resolveDeleteTarget: (track, existing, destinationDir) =>
    resolveExportForDeletion(track, existing.exportedPath, existing.exportedDir || destinationDir),
  save: async (kind: RatingKind, tracks: Track[]) => {
    if (kind === 'like') await saveLiked(tracks)
    else await saveDisliked(tracks)
  }
}

const undoStore = new UndoStore()

/**
 * Rating, exporting, collection edits and copy history all rewrite shared
 * files. One queue keeps them from reading the same state and overwriting each
 * other's results.
 */
let taskQueue: Promise<unknown> = Promise.resolve()

/** Set by `export:cancel` while a copy run is in flight. */
let exportCancelRequested = false

/** Active in-app update download, if any. */
let activeUpdateDownload: AbortController | null = null
let lastDownloadedUpdatePath: string | null = null

function inTaskQueue<T>(fn: () => Promise<T>): Promise<T> {
  const run = taskQueue.then(fn, fn)
  taskQueue = run.then(
    () => undefined,
    () => undefined
  )
  return run
}

async function isDirectory(dir: string): Promise<boolean> {
  try {
    const st = await fs.stat(dir)
    return st.isDirectory()
  } catch {
    return false
  }
}

/** Accept only an existing absolute directory as a folder setting. */
async function resolveFolder(dir: unknown): Promise<string | null> {
  if (typeof dir !== 'string' || !dir || !path.isAbsolute(dir)) return null
  if (!(await isDirectory(dir))) return null
  return path.resolve(dir)
}

async function realpathOrNull(p: string): Promise<string | null> {
  try {
    return await fs.realpath(p)
  } catch {
    return null
  }
}

/**
 * Take ownership of a folder setting: remember the folder by its file system
 * identity, and if this is a folder we already knew under another path, point
 * everything that referred to the old path at the new one.
 */
async function adoptFolder(dir: unknown): Promise<FolderAdoptResult | null> {
  const resolved = await resolveFolder(dir)
  if (!resolved) return null
  let rebound = 0
  try {
    const { previousPath } = await rememberFolder(resolved)
    if (previousPath && previousPath !== resolved) {
      rebound = await rebindFolder(previousPath, resolved)
    }
  } catch (err) {
    log.error('folders', 'could not register the chosen folder', err)
  }
  return { path: resolved, rebound }
}

/** Apply a settings change; a failed write must not reject the IPC call. */
async function persistSettings(mutate: (s: Awaited<ReturnType<typeof loadSettings>>) => void): Promise<void> {
  try {
    const s = await loadSettings()
    mutate(s)
    await saveSettings(s)
  } catch {
    // Read-only or full userData: keep running with the previous value.
  }
}

const BAD_TRACK: ToggleResult = {
  active: false,
  copied: false,
  destinationMissing: false,
  error: 'invalid track'
}

const EMPTY_MOVE: MoveResult = { moved: 0, failed: 0, skipped: 0, cancelled: true }

async function getState(): Promise<AppState> {
  const [settings, likedTracks, dislikedTracks, collections, copies] = await Promise.all([
    loadSettings(),
    loadLiked(),
    loadDisliked(),
    loadCollections(),
    loadCollectionCopies()
  ])
  return {
    settings,
    collections: summarizeCollections(collections, copies),
    likedTracks,
    dislikedTracks,
    version: app.getVersion()
  }
}

async function pickFolder(title: string): Promise<string | null> {
  const options = {
    title: String(title || '').slice(0, 200),
    properties: ['openDirectory', 'createDirectory'] as Array<'openDirectory' | 'createDirectory'>
  }
  const parent = BrowserWindow.getFocusedWindow()
  const result = parent
    ? await dialog.showOpenDialog(parent, options)
    : await dialog.showOpenDialog(options)
  if (result.canceled || result.filePaths.length === 0) return null
  return result.filePaths[0]
}

function reportExportProgress(progress: ExportProgress): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send('export:progress', progress)
  }
}

function reportSendProgress(progress: SendProgress): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send('send:progress', progress)
  }
}

function reportUpdateProgress(progress: UpdateDownloadProgress): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send('updates:progress', progress)
  }
}

function failedUpdateDownload(version: string, error: string): UpdateDownloadResult {
  return {
    cancelled: false,
    error,
    path: null,
    fileName: null,
    version,
    size: 0,
    verified: false
  }
}

function cancelledUpdateDownload(version: string): UpdateDownloadResult {
  return {
    cancelled: true,
    error: null,
    path: null,
    fileName: null,
    version,
    size: 0,
    verified: false
  }
}

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === 'https:'
  } catch {
    return false
  }
}

async function freeBytesAt(dir: string): Promise<number | null> {
  try {
    const stats = await fs.statfs(dir)
    return Number(stats.bavail) * Number(stats.bsize)
  } catch {
    return null
  }
}

/** Rough size of what still has to be written into the destination. */
async function bytesStillNeeded(tracks: Track[], destDir: string): Promise<number> {
  let total = 0
  for (const track of tracks) {
    const target = resolveExportTarget(track, destDir)
    if (!target) continue
    const size = await fileSizeOrNull(target)
    const want = track.size || 0
    if (size == null || size !== want) total += want
  }
  return total
}

/** Files a typical car head unit will refuse to play. */
const CAR_UNFRIENDLY = new Set(['.flac', '.ogg', '.oga', '.opus', '.m4a', '.aac', '.wav'])

function isCarUnfriendly(ext: string): boolean {
  return CAR_UNFRIENDLY.has(String(ext || '').toLowerCase())
}

async function pickFile(
  title: string,
  extensions: string[],
  filterName: string
): Promise<string | null> {
  const options = {
    title,
    properties: ['openFile'] as Array<'openFile'>,
    filters: [{ name: filterName, extensions }]
  }
  const parent = BrowserWindow.getFocusedWindow()
  const result = parent
    ? await dialog.showOpenDialog(parent, options)
    : await dialog.showOpenDialog(options)
  if (result.canceled || result.filePaths.length === 0) return null
  return result.filePaths[0]
}

async function pickSavePath(
  title: string,
  defaultPath: string,
  extensions: string[],
  filterName: string
): Promise<string | null> {
  const options = {
    title,
    defaultPath,
    filters: [{ name: filterName, extensions }]
  }
  const parent = BrowserWindow.getFocusedWindow()
  const result = parent
    ? await dialog.showSaveDialog(parent, options)
    : await dialog.showSaveDialog(options)
  if (result.canceled || !result.filePath) return null
  return result.filePath
}

async function saveTextFile(
  title: string,
  defaultName: string,
  contents: string,
  extensions: string[],
  filterName: string
): Promise<string | null> {
  const target = await pickSavePath(title, defaultName, extensions, filterName)
  if (!target) return null
  await fs.writeFile(target, contents, 'utf8')
  return target
}

async function saveJsonFile(
  title: string,
  defaultName: string,
  data: unknown,
  filterName: string
): Promise<string | null> {
  return saveTextFile(title, defaultName, JSON.stringify(data, null, 2), ['json'], filterName)
}

function isTheme(value: unknown): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark'
}

function collectionSummary(
  collection: { id: string; name: string; path: string; createdAt: number },
  copies: CollectionCopy[]
): CollectionSaveResult {
  return {
    ok: true,
    collection: summarizeCollections([collection], copies)[0]
  }
}

function collectionError(error: CollectionError): { ok: false; error: CollectionError } {
  return { ok: false, error }
}

function registerIpc(): void {
  ipcMain.handle('app:getState', () => getState())

  ipcMain.handle('settings:setLanguage', async (_e, language: Language) => {
    const next: Language = language === 'ar' ? 'ar' : 'en'
    setMainLanguage(next)
    await persistSettings((s) => {
      s.language = next
    })
  })

  ipcMain.handle('settings:setTheme', async (_e, theme: ThemePreference) => {
    if (!isTheme(theme)) return
    nativeTheme.themeSource = theme
    await persistSettings((s) => {
      s.theme = theme
    })
  })

  ipcMain.handle('settings:setBaseDir', async (_e, dir: string) => {
    const adopted = await adoptFolder(dir)
    if (!adopted) return null
    await persistSettings((s) => {
      s.baseDir = adopted.path
    })
    return adopted
  })

  ipcMain.handle('settings:setLikeDir', async (_e, dir: string) => {
    const adopted = await adoptFolder(dir)
    if (!adopted) return null
    await persistSettings((s) => {
      s.likeDir = adopted.path
    })
    return adopted
  })

  ipcMain.handle('settings:setDislikeDir', async (_e, dir: string) => {
    const adopted = await adoptFolder(dir)
    if (!adopted) return null
    await persistSettings((s) => {
      s.dislikeDir = adopted.path
    })
    return adopted
  })

  ipcMain.handle('dialog:selectFolder', async (_e, title: string) => {
    try {
      return await pickFolder(title)
    } catch (err) {
      log.error('dialog', 'folder picker failed', err)
      return null
    }
  })

  ipcMain.handle('library:scan', async (_e, dir: string): Promise<Track[]> => {
    if (typeof dir !== 'string' || !dir) return []
    const [settings, collections] = await Promise.all([loadSettings(), loadCollections()])
    const cache = createDurationCache(await loadMetadataCache())
    const tracks = await scanDirectory(dir, {
      exclude: [
        settings.likeDir,
        settings.dislikeDir,
        ...collections.map((collection) => collection.path)
      ],
      cache,
      coverDir: getCoverCacheDir()
    })
    if (cache.dirty) await saveMetadataCache(cache.entries)
    return tracks
  })

  ipcMain.handle('library:readAudio', async (_e, filePath: string) => {
    if (typeof filePath !== 'string' || !filePath || !isAudioFile(filePath)) return null
    const [settings, collections, liked, disliked] = await Promise.all([
      loadSettings(),
      loadCollections(),
      loadLiked(),
      loadDisliked()
    ])
    const target = path.resolve(filePath)
    const targetReal = await realpathOrNull(target)
    if (!targetReal) return null

    const roots = [
      settings.baseDir,
      settings.likeDir,
      settings.dislikeDir,
      ...collections.map((collection) => collection.path)
    ].filter((d): d is string => typeof d === 'string' && d.length > 0)
    let allowed = false
    for (const root of roots) {
      const rootReal = await realpathOrNull(path.resolve(root))
      if (rootReal && (targetReal === rootReal || targetReal.startsWith(rootReal + path.sep))) {
        allowed = true
        break
      }
    }
    if (!allowed) {
      const known = [...liked, ...disliked].some((t) => {
        const candidates = [t.path, t.exportedPath, t.movedFrom].filter(
          (p): p is string => typeof p === 'string' && p.length > 0
        )
        return candidates.some((p) => path.resolve(p) === target)
      })
      allowed = known
    }
    if (!allowed) return null

    try {
      const stat = await fs.stat(targetReal)
      if (!stat.isFile() || stat.size > 25 * 1024 * 1024) return null
      return await fs.readFile(targetReal)
    } catch {
      return null
    }
  })

  ipcMain.handle('library:toggleLike', (_e, track: Track): Promise<ToggleResult> =>
    inTaskQueue(async () => {
      if (!isUsableTrack(track)) return BAD_TRACK
      try {
        const [settings, liked, disliked] = await Promise.all([
          loadSettings(),
          loadLiked(),
          loadDisliked()
        ])
        const alreadyLiked = liked.some((entry) => entry.path === track.path)
        if (!alreadyLiked && !(await isDirectory(settings.likeDir))) {
          return { active: false, copied: false, destinationMissing: true, error: null }
        }
        return await rate(
          'like',
          { liked, disliked, likeDir: settings.likeDir, dislikeDir: settings.dislikeDir },
          track,
          ratingIo
        )
      } catch (err) {
        return { active: false, copied: false, destinationMissing: false, error: String(err) }
      }
    })
  )

  ipcMain.handle('library:toggleDislike', (_e, track: Track): Promise<ToggleResult> =>
    inTaskQueue(async () => {
      if (!isUsableTrack(track)) return BAD_TRACK
      try {
        const [settings, liked, disliked] = await Promise.all([
          loadSettings(),
          loadLiked(),
          loadDisliked()
        ])
        const alreadyDisliked = disliked.some((entry) => entry.path === track.path)
        if (!alreadyDisliked && !(await isDirectory(settings.dislikeDir))) {
          return { active: false, copied: false, destinationMissing: true, error: null }
        }
        return await rate(
          'dislike',
          { liked, disliked, likeDir: settings.likeDir, dislikeDir: settings.dislikeDir },
          track,
          ratingIo
        )
      } catch (err) {
        return { active: false, copied: false, destinationMissing: false, error: String(err) }
      }
    })
  )

  /**
   * Copy every rated track into its destination folder, reporting progress as
   * it goes and stopping on request. Shared by the liked and disliked exports.
   */
  async function runExport(kind: 'liked' | 'disliked'): Promise<ExportResult> {
    exportCancelRequested = false
    const [settings, tracks] = await Promise.all([
      loadSettings(),
      kind === 'liked' ? loadLiked() : loadDisliked()
    ])
    const destDir = kind === 'liked' ? settings.likeDir : settings.dislikeDir
    if (!destDir || !(await isDirectory(destDir))) {
      return { copied: 0, failed: 0, destinationMissing: true }
    }

    reportExportProgress({ channel: kind, done: 0, total: tracks.length })
    const free = await freeBytesAt(destDir)
    if (free != null) {
      const needed = await bytesStillNeeded(tracks, destDir)
      if (needed > free) {
        return {
          copied: 0,
          failed: 0,
          destinationMissing: false,
          insufficientSpace: true,
          freeBytes: free,
          neededBytes: needed
        }
      }
    }

    let copied = 0
    let failed = 0
    let nonMp3 = 0
    let cancelled = false
    const updated: Track[] = []
    const total = tracks.length

    for (let i = 0; i < tracks.length; i++) {
      if (tracks[i].moved) {
        updated.push({ ...tracks[i] })
        reportExportProgress({ channel: kind, done: i + 1, total: tracks.length })
        continue
      }
      if (exportCancelRequested) {
        cancelled = true
        for (let j = i; j < tracks.length; j++) updated.push({ ...tracks[j] })
        break
      }
      const track = tracks[i]
      if (!isUsableTrack(track)) {
        failed++
        updated.push(track)
      } else {
        try {
          const allowOverwrite = track.exportedDir === destDir
          const copiedTo = await copyTrackToDestination(track, destDir, allowOverwrite)
          updated.push(
            copiedTo ? { ...track, exportedDir: destDir, exportedPath: copiedTo } : { ...track }
          )
          copied++
          if (isCarUnfriendly(track.ext)) nonMp3++
        } catch {
          failed++
          updated.push({ ...track })
        }
      }
      reportExportProgress({ channel: kind, done: i + 1, total })
    }

    if (copied > 0) {
      if (kind === 'liked') await saveLiked(updated)
      else await saveDisliked(updated)
    }
    reportExportProgress({ channel: kind, done: total, total })
    return { copied, failed, destinationMissing: false, cancelled, nonMp3 }
  }

  ipcMain.handle('library:exportLiked', (): Promise<ExportResult> =>
    inTaskQueue(() => runExport('liked'))
  )

  ipcMain.handle('library:exportDisliked', (): Promise<ExportResult> =>
    inTaskQueue(() => runExport('disliked'))
  )

  ipcMain.handle('library:moveSources', (_e, kind: 'liked' | 'disliked'): Promise<MoveResult> =>
    inTaskQueue(async (): Promise<MoveResult> => {
      if (kind !== 'liked' && kind !== 'disliked') return EMPTY_MOVE
      const [settings, list] = await Promise.all([
        loadSettings(),
        kind === 'liked' ? loadLiked() : loadDisliked()
      ])
      const destDir = kind === 'liked' ? settings.likeDir : settings.dislikeDir

      const plan = new Map<string, string>()
      let skipped = 0
      for (const entry of list) {
        if (entry.moved) {
          skipped++
          continue
        }
        let exportPath = entry.exportedPath || ''
        if (!exportPath || (await fileSizeOrNull(exportPath)) == null) {
          exportPath =
            destDir || entry.exportedDir
              ? (resolveExportTarget(entry, entry.exportedDir || destDir) ?? '')
              : ''
        }
        if (!exportPath) {
          skipped++
          continue
        }
        plan.set(entry.path, exportPath)
      }
      if (plan.size === 0) return { ...EMPTY_MOVE, skipped }

      let moved = 0
      let failed = 0
      const updated: Track[] = []
      for (const entry of list) {
        const exportPath = plan.get(entry.path)
        if (!exportPath) {
          updated.push(entry)
          continue
        }
        const problem = await verifyExportedCopy(entry, exportPath)
        if (problem) {
          log.warn('move', `${entry.path}: ${problem}`)
          failed++
          updated.push(entry)
          continue
        }
        try {
          // Trash rather than unlink: the user can always get the file back.
          await shell.trashItem(entry.path)
          updated.push({
            ...entry,
            moved: true,
            movedFrom: entry.path,
            exportedDir: entry.exportedDir || destDir,
            exportedPath: exportPath
          })
          moved++
        } catch (err) {
          log.error('move', `could not move ${entry.path}`, err)
          failed++
          updated.push(entry)
        }
      }
      if (moved > 0) {
        if (kind === 'liked') await saveLiked(updated)
        else await saveDisliked(updated)
      }
      log.info('move', `moved ${moved} of ${plan.size} (failed ${failed})`)
      return { moved, failed, skipped, cancelled: false }
    })
  )

  ipcMain.handle('export:cancel', () => {
    exportCancelRequested = true
  })

  ipcMain.handle('settings:setEqPreset', (_e, preset: string) => {
    if (typeof preset !== 'string') return
    if (!['flat', 'bass', 'treble', 'rock', 'vocal'].includes(preset)) return
    return persistSettings((s) => {
      s.eqPreset = preset
    })
  })

  ipcMain.handle('settings:setPlaybackRate', (_e, value: number) => {
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return
    return persistSettings((s) => {
      s.playbackRate = Math.min(2, Math.max(0.5, value))
    })
  })

  ipcMain.handle('export:backup', async (): Promise<string | null> => {
    try {
      const [liked, disliked] = await Promise.all([loadLiked(), loadDisliked()])
      return await saveJsonFile(
        mt('dialogs.backupTitle'),
        'soundbox-backup.json',
        {
          schemaVersion: SCHEMA_VERSION,
          liked,
          disliked,
          exportedAt: new Date().toISOString()
        },
        mt('dialogs.backupFiles')
      )
    } catch {
      return null
    }
  })

  ipcMain.handle('export:m3u', async (_e, kind: 'liked' | 'disliked'): Promise<string | null> => {
    if (kind !== 'liked' && kind !== 'disliked') return null
    try {
      const [settings, tracks] = await Promise.all([
        loadSettings(),
        kind === 'liked' ? loadLiked() : loadDisliked()
      ])
      if (!tracks.length) return null
      const destDir = kind === 'liked' ? settings.likeDir : settings.dislikeDir
      const defaultPath = destDir
        ? path.join(destDir, `soundbox-${kind}.m3u`)
        : `soundbox-${kind}.m3u`
      const target = await pickSavePath(
        mt('dialogs.playlistTitle'),
        defaultPath,
        ['m3u', 'm3u8'],
        mt('dialogs.playlistFiles')
      )
      if (!target) return null

      const folder = path.dirname(target)
      const lines = ['#EXTM3U']
      for (const track of tracks) {
        if (typeof track.path !== 'string' || !track.path) continue
        let file = track.exportedPath || ''
        if (!file && destDir) file = resolveExportTarget(track, destDir) || ''
        if (!file || (await fileSizeOrNull(file)) == null) file = track.path
        const relative = path.relative(folder, file)
        const escapes =
          relative === '..' ||
          relative.startsWith('..' + path.sep) ||
          path.isAbsolute(relative)
        const entry = relative && !escapes ? relative.split(path.sep).join('/') : file
        if (track.duration > 0) lines.push(`#EXTINF:${Math.round(track.duration)},${track.name}`)
        lines.push(entry)
      }
      await fs.writeFile(target, lines.join('\n') + '\n', 'utf8')
      return target
    } catch (err) {
      log.error('export', 'playlist export failed', err)
      return null
    }
  })

  ipcMain.handle('import:backup', async (): Promise<ImportResult> => {
    const result: ImportResult = {
      addedLiked: 0,
      addedDisliked: 0,
      skipped: 0,
      cancelled: false,
      error: null
    }
    try {
      const file = await pickFile(mt('dialogs.restoreTitle'), ['json'], mt('dialogs.backupFiles'))
      if (!file) return { ...result, cancelled: true }
      const info = await fs.stat(file)
      if (!info.isFile() || info.size > 64 * 1024 * 1024) {
        return { ...result, error: 'backup file is missing or unreasonably large' }
      }
      const parsed = JSON.parse(await fs.readFile(file, 'utf8')) as {
        liked?: unknown
        disliked?: unknown
      }
      if (!Array.isArray(parsed?.liked) && !Array.isArray(parsed?.disliked)) {
        return { ...result, error: 'not a soundbox backup' }
      }
      const likedIn = normalizeImportedTracks(parsed.liked)
      const dislikedIn = normalizeImportedTracks(parsed.disliked)
      const rawCount =
        (Array.isArray(parsed.liked) ? parsed.liked.length : 0) +
        (Array.isArray(parsed.disliked) ? parsed.disliked.length : 0)
      result.skipped = Math.max(0, rawCount - likedIn.length - dislikedIn.length)

      await inTaskQueue(async () => {
        const [liked, disliked] = await Promise.all([loadLiked(), loadDisliked()])
        const likedPaths = new Set(liked.map((t) => t.path))
        const dislikedPaths = new Set(disliked.map((t) => t.path))
        const mergedLiked = [...liked]
        const mergedDisliked = [...disliked]
        for (const t of likedIn) {
          if (likedPaths.has(t.path) || dislikedPaths.has(t.path)) continue
          mergedLiked.push(t)
          likedPaths.add(t.path)
          result.addedLiked++
        }
        for (const t of dislikedIn) {
          if (likedPaths.has(t.path) || dislikedPaths.has(t.path)) continue
          mergedDisliked.push(t)
          dislikedPaths.add(t.path)
          result.addedDisliked++
        }
        if (result.addedLiked > 0) await saveLiked(mergedLiked)
        if (result.addedDisliked > 0) await saveDisliked(mergedDisliked)
      })
      return result
    } catch (err) {
      log.error('import', 'restoring a backup failed', err)
      return { ...result, error: String(err) }
    }
  })

  ipcMain.handle(
    'collections:add',
    (_e, name: unknown, dir: unknown): Promise<CollectionSaveResult> =>
      inTaskQueue(async (): Promise<CollectionSaveResult> => {
        try {
          const cleaned = cleanCollectionName(name)
          if (!cleaned || cleaned.length > MAX_COLLECTION_NAME) {
            return collectionError('invalid-name')
          }
          if ((await resolveFolder(dir)) == null) return collectionError('path-missing')
          const adopted = await adoptFolder(dir)
          if (!adopted) return collectionError('invalid-path')

          const [settings, collections] = await Promise.all([loadSettings(), loadCollections()])
          const error = validateCollection({
            name: cleaned,
            path: adopted.path,
            baseDir: settings.baseDir ? path.resolve(settings.baseDir) : '',
            otherPaths: [
              settings.likeDir,
              settings.dislikeDir,
              ...collections.map((collection) => path.resolve(collection.path))
            ].filter(Boolean),
            otherNames: collections.map((collection) => collection.name)
          })
          if (error) return collectionError(error)

          const collection = {
            id: randomUUID(),
            name: cleaned,
            path: adopted.path,
            createdAt: Date.now()
          }
          const next = [...collections, collection]
          await saveCollections(next)
          const copies = await loadCollectionCopies()
          return collectionSummary(collection, copies)
        } catch (err) {
          log.error('collections', 'could not add a collection', err)
          return collectionError('write-failed')
        }
      })
  )

  ipcMain.handle(
    'collections:update',
    (
      _e,
      id: unknown,
      patch: { name?: unknown; path?: unknown } | null
    ): Promise<CollectionSaveResult> =>
      inTaskQueue(async (): Promise<CollectionSaveResult> => {
        try {
          if (typeof id !== 'string' || !id) return collectionError('not-found')
          let [settings, collections, copies] = await Promise.all([
            loadSettings(),
            loadCollections(),
            loadCollectionCopies()
          ])
          let index = collections.findIndex((collection) => collection.id === id)
          if (index < 0) return collectionError('not-found')
          let current = collections[index]
          const requested = patch && typeof patch === 'object' ? patch : {}

          let name = current.name
          let nextPath = current.path
          if (requested.path !== undefined) {
            if ((await resolveFolder(requested.path)) == null) {
              return collectionError('path-missing')
            }
            const adopted = await adoptFolder(requested.path)
            if (!adopted) return collectionError('invalid-path')
            // Adopting a folder can re-point this collection (and its history)
            // when the user moved the folder and picked it at its new path.
            // Reload so that the history is not mistaken for stale data.
            ;[settings, collections, copies] = await Promise.all([
              loadSettings(),
              loadCollections(),
              loadCollectionCopies()
            ])
            index = collections.findIndex((collection) => collection.id === id)
            if (index < 0) return collectionError('not-found')
            current = collections[index]
            nextPath = adopted.path
          }
          if (requested.name !== undefined) name = cleanCollectionName(requested.name)

          const others = collections.filter((collection) => collection.id !== id)
          const error = validateCollection({
            name,
            path: nextPath,
            baseDir: settings.baseDir ? path.resolve(settings.baseDir) : '',
            otherPaths: [
              settings.likeDir,
              settings.dislikeDir,
              ...others.map((collection) => path.resolve(collection.path))
            ].filter(Boolean),
            otherNames: others.map((collection) => collection.name)
          })
          if (error) return collectionError(error)

          const pathChanged = nextPath !== current.path
          const updated = { ...current, name, path: nextPath }
          const next = [...collections]
          next[index] = updated
          await saveCollections(next)
          const remainingCopies = pathChanged
            ? copies.filter((copy) => copy.collectionId !== id)
            : copies
          if (pathChanged) await saveCollectionCopies(remainingCopies)
          return collectionSummary(updated, remainingCopies)
        } catch (err) {
          log.error('collections', 'could not update a collection', err)
          return collectionError('write-failed')
        }
      })
  )

  ipcMain.handle(
    'collections:remove',
    (_e, id: unknown): Promise<RemoveCollectionResult> =>
      inTaskQueue(async (): Promise<RemoveCollectionResult> => {
        try {
          if (typeof id !== 'string' || !id) return collectionError('not-found')
          const [collections, copies] = await Promise.all([
            loadCollections(),
            loadCollectionCopies()
          ])
          if (!collections.some((collection) => collection.id === id)) {
            return collectionError('not-found')
          }
          await saveCollections(collections.filter((collection) => collection.id !== id))
          await saveCollectionCopies(copies.filter((copy) => copy.collectionId !== id))
          return { ok: true }
        } catch (err) {
          log.error('collections', 'could not remove a collection', err)
          return collectionError('write-failed')
        }
      })
  )

  ipcMain.handle('collections:copies', async (_e, id: unknown): Promise<CollectionCopy[]> => {
    if (typeof id !== 'string' || !id) return []
    try {
      const copies = await loadCollectionCopies()
      return copies
        .filter((copy) => copy.collectionId === id)
        .sort((a, b) => b.copiedAt - a.copiedAt)
    } catch {
      return []
    }
  })

  ipcMain.handle('collections:send', (_e, id: unknown, tracks: unknown): Promise<SendResult> =>
    inTaskQueue(async (): Promise<SendResult> => {
      const emptyResult = (collectionId: string): SendResult => ({
        collectionId,
        copied: 0,
        alreadyThere: 0,
        conflicts: 0,
        failed: 0,
        missingSource: 0,
        destinationMissing: false,
        error: null
      })
      const failedResult = (collectionId: string, error: string): SendResult => ({
        ...emptyResult(collectionId),
        error
      })
      if (typeof id !== 'string' || !id) return failedResult('', 'not-found')
      try {
        const [collections, copies] = await Promise.all([
          loadCollections(),
          loadCollectionCopies()
        ])
        const collection = collections.find((entry) => entry.id === id)
        if (!collection) return failedResult(id, 'not-found')
        const list = Array.isArray(tracks) ? tracks : []
        if (list.length > 10000) return failedResult(id, 'too-many-tracks')
        if (!(await isDirectory(collection.path))) {
          return { ...emptyResult(id), destinationMissing: true }
        }

        const valid: Track[] = []
        let invalid = 0
        for (const track of list) {
          if (isUsableTrack(track)) valid.push(track)
          else invalid++
        }
        reportSendProgress({ collectionId: id, done: 0, total: valid.length })
        const {
          result,
          copies: updatedCopies,
          created,
          overwritten
        } = await sendTracksToCollection(collection, valid, copies, {
          copy: copyTrackToCollection,
          onProgress: (done, total) => reportSendProgress({ collectionId: id, done, total })
        })
        result.failed += invalid
        if (result.copied + result.alreadyThere > 0) {
          await saveCollectionCopies(updatedCopies)
        }
        if (
          created.length > 0 &&
          overwritten === 0 &&
          created.every((copy) => !copy.hadPrevious)
        ) {
          const entries: UndoEntry[] = []
          for (const copy of created) {
            try {
              const stat = await fs.stat(copy.exportedPath)
              if (stat.isFile()) {
                entries.push({
                  collectionId: copy.collectionId,
                  trackPath: copy.trackPath,
                  exportedPath: copy.exportedPath,
                  copiedAt: copy.copiedAt,
                  size: stat.size,
                  mtimeMs: stat.mtimeMs
                })
              }
            } catch {
              // If a just-created file cannot be inspected, do not offer undo.
            }
          }
          if (entries.length === created.length && entries.length > 0) {
            const undoId = undoStore.register(entries)
            if (undoId) result.undoId = undoId
          }
        }
        return result
      } catch (err) {
        log.error('collections', 'could not copy tracks to a collection', err)
        return failedResult(id, String(err))
      } finally {
        if (typeof id === 'string' && id) {
          // A terminal event makes sure the progress indicator can clear even
          // when the run ended early with an error.
          reportSendProgress({ collectionId: id, done: 0, total: 0 })
        }
      }
    })
  )

  ipcMain.handle('collections:undoSend', (_e, ids: unknown): Promise<UndoResult> =>
    inTaskQueue(async (): Promise<UndoResult> => {
      const tokens = Array.isArray(ids)
        ? ids
            .filter((id): id is string => typeof id === 'string' && id.length > 0)
            .slice(0, 50)
        : []
      if (tokens.length === 0) return { removed: 0, skipped: 0, error: null }
      try {
        const batches = undoStore.take(tokens)
        if (batches.length === 0) return { removed: 0, skipped: 0, error: null }
        const [collections, copies] = await Promise.all([
          loadCollections(),
          loadCollectionCopies()
        ])
        const undone = await applyUndoBatches(batches, collections, copies)
        if (undone.changed) await saveCollectionCopies(undone.copies)
        return undone.result
      } catch (err) {
        log.error('collections', 'could not undo copied tracks', err)
        return { removed: 0, skipped: 0, error: String(err) }
      }
    })
  )

  ipcMain.handle('shell:openFolder', async (_e, dir: unknown): Promise<boolean> => {
    if (typeof dir !== 'string' || !dir || !path.isAbsolute(dir)) return false
    try {
      const [settings, collections] = await Promise.all([loadSettings(), loadCollections()])
      const allowed = [
        settings.baseDir,
        settings.likeDir,
        settings.dislikeDir,
        ...collections.map((collection) => collection.path)
      ]
        .filter((entry) => typeof entry === 'string' && entry.length > 0)
        .map((entry) => path.resolve(entry))
      if (!allowed.includes(path.resolve(dir))) return false
      if (!(await isDirectory(dir))) return false
      const error = await shell.openPath(dir)
      return !error
    } catch (err) {
      log.warn('shell', 'could not open a folder', err)
      return false
    }
  })

  ipcMain.handle(
    'mpris:update',
    (_e, info: { title: string; artist: string; lengthSeconds: number; playing: boolean }) => {
      if (!info || typeof info !== 'object') return
      updateMpris({
        title: typeof info.title === 'string' ? info.title : '',
        artist: typeof info.artist === 'string' ? info.artist : '',
        lengthSeconds:
          typeof info.lengthSeconds === 'number' && Number.isFinite(info.lengthSeconds)
            ? Math.max(0, info.lengthSeconds)
            : 0,
        playing: info.playing === true
      })
    }
  )

  ipcMain.handle('log:write', (_e, level: string, message: string) => {
    if (typeof message !== 'string' || !message) return
    const text = message.slice(0, 4000)
    if (level === 'error') log.error('renderer', text)
    else if (level === 'warn') log.warn('renderer', text)
    else log.info('renderer', text)
  })

  ipcMain.handle('log:openFolder', async (): Promise<string> => {
    const file = getLogFilePath()
    const dir = path.dirname(file)
    try {
      await fs.mkdir(dir, { recursive: true })
    } catch {
      // Already there, or unreadable: openPath reports the real problem.
    }
    const error = await shell.openPath(dir)
    if (error) log.warn('app', `could not open the log folder: ${error}`)
    return file
  })

  ipcMain.handle('log:path', () => getLogFilePath())

  ipcMain.handle('clipboard:write', (_e, text: string) => {
    if (typeof text !== 'string') return
    clipboard.writeText(text)
  })

  ipcMain.handle('updates:check', () => checkForUpdates())

  ipcMain.handle('updates:download', async (): Promise<UpdateDownloadResult> => {
    if (activeUpdateDownload) return failedUpdateDownload('', 'already-downloading')
    const controller = new AbortController()
    activeUpdateDownload = controller
    let version = ''
    try {
      const info = await checkForUpdates()
      version = info.latestVersion
      if (info.failed) return failedUpdateDownload(version, 'check-failed')
      if (!info.hasUpdate || !info.assetName || !info.url || !info.checksumUrl) {
        return failedUpdateDownload(version, 'not-available')
      }
      if (!isHttpsUrl(info.url) || !isHttpsUrl(info.checksumUrl)) {
        return failedUpdateDownload(version, 'not-available')
      }
      if (controller.signal.aborted) return cancelledUpdateDownload(version)

      let expectedHash: string | null
      try {
        expectedHash = await fetchUpdateChecksum(
          info.checksumUrl,
          info.assetName,
          controller.signal
        )
      } catch (err) {
        if (controller.signal.aborted) return cancelledUpdateDownload(version)
        log.warn('update', 'could not read update checksum', err)
        return failedUpdateDownload(version, 'checksum-unavailable')
      }
      if (!expectedHash) return failedUpdateDownload(version, 'checksum-unavailable')
      if (controller.signal.aborted) return cancelledUpdateDownload(version)

      const result = await downloadUpdateAsset({
        version,
        fileName: info.assetName,
        url: info.url,
        expectedHash,
        expectedSize: info.assetSize,
        destinationDir: app.getPath('downloads'),
        signal: controller.signal,
        onProgress: reportUpdateProgress
      })
      if (result.error) {
        log.warn('update', `download failed: ${result.error}`)
      } else if (!result.cancelled && result.path) {
        lastDownloadedUpdatePath = result.path
        log.info('update', `downloaded ${result.fileName}`)
      }
      return result
    } catch (err) {
      if (controller.signal.aborted) return cancelledUpdateDownload(version)
      log.error('update', 'could not download update', err)
      return failedUpdateDownload(version, 'download-failed')
    } finally {
      if (activeUpdateDownload === controller) activeUpdateDownload = null
    }
  })

  ipcMain.handle('updates:cancelDownload', (): boolean => {
    if (!activeUpdateDownload) return false
    activeUpdateDownload.abort()
    return true
  })

  ipcMain.handle('updates:showDownloaded', async (): Promise<boolean> => {
    if (!lastDownloadedUpdatePath) return false
    try {
      const stat = await fs.stat(lastDownloadedUpdatePath)
      if (!stat.isFile()) return false
      shell.showItemInFolder(lastDownloadedUpdatePath)
      return true
    } catch {
      return false
    }
  })

  ipcMain.handle('shell:openExternal', (_e, url: string) => {
    if (typeof url === 'string' && /^https?:\/\//.test(url)) {
      shell.openExternal(url)
    }
  })
}

export function initBackend(): void {
  registerIpc()
}
