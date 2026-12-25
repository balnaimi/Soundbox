export type Language = 'en' | 'ar'

export type ThemePreference = 'system' | 'light' | 'dark'

/** Audio tags embedded in a file, when they are available. */
export interface TrackTags {
  title?: string
  artist?: string
  album?: string
  genre?: string
  year?: number
}

/** A named destination folder created by the user. */
export interface Collection {
  id: string
  name: string
  path: string
  createdAt: number
}

/** A collection with the number of tracks last copied into it. */
export interface CollectionSummary extends Collection {
  count: number
  lastCopiedAt: number | null
}

/** One track copied into a collection, used to build the collection's history. */
export interface CollectionCopy {
  collectionId: string
  trackPath: string
  exportedPath: string
  relativePath: string
  name: string
  fileName: string
  folderName: string
  copiedAt: number
}

export interface Settings {
  language: Language
  theme: ThemePreference
  baseDir: string
  likeDir: string
  dislikeDir: string
  playbackRate: number
  eqPreset: string
}

export interface Track {
  id: string
  path: string
  name: string
  fileName: string
  relativePath: string
  folderName: string
  baseDir: string
  ext: string
  size: number
  duration: number
  mtime: number
  /** Embedded title, artist and album information, when present. */
  tags?: TrackTags
  /** Content-addressed cover image key served by the main process. */
  coverKey?: string
  /** Destination folder this track was exported to, when it was rated. */
  exportedDir?: string
  /** Exact file this app created for the track; only this path may be deleted. */
  exportedPath?: string
  /**
   * The source file was moved out of the library: the export is now the only
   * copy, so it is never deleted when the rating is removed.
   */
  moved?: boolean
  /** Where the file lived before it was moved, kept for reference. */
  movedFrom?: string
}

export interface AppState {
  settings: Settings
  collections: CollectionSummary[]
  likedTracks: Track[]
  dislikedTracks: Track[]
  version: string
}

export interface FolderAdoptResult {
  path: string
  rebound: number
}

export interface ToggleResult {
  active: boolean
  copied: boolean
  destinationMissing: boolean
  error: string | null
  deleted?: boolean
  /** The track had been moved out of the library, so nothing was deleted. */
  keptInPlace?: boolean
}

export interface ExportResult {
  copied: number
  failed: number
  destinationMissing: boolean
  cancelled?: boolean
  insufficientSpace?: boolean
  freeBytes?: number
  neededBytes?: number
  nonMp3?: number
}

export interface ExportProgress {
  channel: 'liked' | 'disliked'
  done: number
  total: number
}

export interface MoveResult {
  moved: number
  failed: number
  skipped: number
  cancelled: boolean
}

export interface ImportResult {
  addedLiked: number
  addedDisliked: number
  skipped: number
  cancelled: boolean
  error: string | null
}

export type CollectionError =
  | 'invalid-name'
  | 'duplicate-name'
  | 'invalid-path'
  | 'path-missing'
  | 'path-duplicate'
  | 'path-is-base'
  | 'not-found'
  | 'write-failed'

export type CollectionSaveResult =
  | { ok: true; collection: CollectionSummary }
  | { ok: false; error: CollectionError }

export type RemoveCollectionResult = { ok: true } | { ok: false; error: CollectionError }

export interface SendResult {
  collectionId: string
  copied: number
  alreadyThere: number
  conflicts: number
  failed: number
  missingSource: number
  destinationMissing: boolean
  error: string | null
  /**
   * Present when every new file from this call can be removed again. The main
   * process keeps the exact paths and never accepts paths from the renderer.
   */
  undoId?: string
}

export interface UndoResult {
  removed: number
  skipped: number
  error: string | null
}

export interface SendProgress {
  collectionId: string
  done: number
  total: number
}

export interface UpdateInfo {
  currentVersion: string
  latestVersion: string
  hasUpdate: boolean
  name: string
  url: string
  sourceUrl: string
  /** AppImage asset attached to the release, when one exists. */
  assetName?: string
  assetSize?: number
  /** SHA-256 checksum file attached to the release. */
  checksumUrl?: string
  /** Set when the release list could not be read at all. */
  failed?: boolean
}

export interface UpdateDownloadProgress {
  done: number
  total: number
}

export interface UpdateDownloadResult {
  cancelled: boolean
  error: string | null
  path: string | null
  fileName: string | null
  version: string
  size: number
  verified: boolean
}
