import { contextBridge, ipcRenderer } from 'electron'
import type {
  AppState,
  CollectionCopy,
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
  UpdateDownloadResult,
  UpdateInfo
} from '../shared/types'

const api = {
  getState: (): Promise<AppState> => ipcRenderer.invoke('app:getState'),
  setLanguage: (language: Language): Promise<void> =>
    ipcRenderer.invoke('settings:setLanguage', language),
  setTheme: (theme: ThemePreference): Promise<void> =>
    ipcRenderer.invoke('settings:setTheme', theme),
  setBaseDir: (dir: string): Promise<FolderAdoptResult | null> =>
    ipcRenderer.invoke('settings:setBaseDir', dir),
  setLikeDir: (dir: string): Promise<FolderAdoptResult | null> =>
    ipcRenderer.invoke('settings:setLikeDir', dir),
  setDislikeDir: (dir: string): Promise<FolderAdoptResult | null> =>
    ipcRenderer.invoke('settings:setDislikeDir', dir),
  setPlaybackRate: (rate: number): Promise<void> =>
    ipcRenderer.invoke('settings:setPlaybackRate', rate),
  setEqPreset: (preset: string): Promise<void> =>
    ipcRenderer.invoke('settings:setEqPreset', preset),
  selectFolder: (title: string): Promise<string | null> =>
    ipcRenderer.invoke('dialog:selectFolder', title),
  scan: (dir: string): Promise<Track[]> => ipcRenderer.invoke('library:scan', dir),
  readAudio: (filePath: string): Promise<Uint8Array | null> =>
    ipcRenderer.invoke('library:readAudio', filePath),
  toggleLike: (track: Track): Promise<ToggleResult> =>
    ipcRenderer.invoke('library:toggleLike', track),
  toggleDislike: (track: Track): Promise<ToggleResult> =>
    ipcRenderer.invoke('library:toggleDislike', track),
  exportLiked: (): Promise<ExportResult> => ipcRenderer.invoke('library:exportLiked'),
  exportDisliked: (): Promise<ExportResult> => ipcRenderer.invoke('library:exportDisliked'),
  cancelExport: (): Promise<void> => ipcRenderer.invoke('export:cancel'),
  onExportProgress: (cb: (progress: ExportProgress) => void): (() => void) => {
    const listener = (_e: unknown, progress: ExportProgress): void => cb(progress)
    ipcRenderer.on('export:progress', listener)
    return () => ipcRenderer.removeListener('export:progress', listener)
  },
  moveSources: (kind: 'liked' | 'disliked'): Promise<MoveResult> =>
    ipcRenderer.invoke('library:moveSources', kind),
  exportBackup: (): Promise<string | null> => ipcRenderer.invoke('export:backup'),
  importBackup: (): Promise<ImportResult> => ipcRenderer.invoke('import:backup'),
  exportM3u: (kind: 'liked' | 'disliked'): Promise<string | null> =>
    ipcRenderer.invoke('export:m3u', kind),
  addCollection: (name: string, dir: string): Promise<CollectionSaveResult> =>
    ipcRenderer.invoke('collections:add', name, dir),
  updateCollection: (
    id: string,
    patch: { name?: string; path?: string }
  ): Promise<CollectionSaveResult> => ipcRenderer.invoke('collections:update', id, patch),
  removeCollection: (id: string): Promise<RemoveCollectionResult> =>
    ipcRenderer.invoke('collections:remove', id),
  collectionCopies: (id: string): Promise<CollectionCopy[]> =>
    ipcRenderer.invoke('collections:copies', id),
  sendToCollection: (id: string, tracks: Track[]): Promise<SendResult> =>
    ipcRenderer.invoke('collections:send', id, tracks),
  undoCollectionSend: (ids: string[]): Promise<UndoResult> =>
    ipcRenderer.invoke('collections:undoSend', ids),
  onSendProgress: (cb: (progress: SendProgress) => void): (() => void) => {
    const listener = (_e: unknown, progress: SendProgress): void => cb(progress)
    ipcRenderer.on('send:progress', listener)
    return () => ipcRenderer.removeListener('send:progress', listener)
  },
  openFolder: (dir: string): Promise<boolean> => ipcRenderer.invoke('shell:openFolder', dir),
  onMediaKey: (cb: (action: 'toggle' | 'next' | 'prev') => void): (() => void) => {
    const listener = (_e: unknown, action: 'toggle' | 'next' | 'prev'): void => cb(action)
    ipcRenderer.on('media:key', listener)
    return () => ipcRenderer.removeListener('media:key', listener)
  },
  updateMpris: (info: {
    title: string
    artist: string
    lengthSeconds: number
    playing: boolean
  }): Promise<void> => ipcRenderer.invoke('mpris:update', info),
  onMprisCommand: (cb: (action: string) => void): (() => void) => {
    const listener = (_e: unknown, action: string): void => cb(action)
    ipcRenderer.on('mpris:command', listener)
    return () => ipcRenderer.removeListener('mpris:command', listener)
  },
  writeClipboard: (text: string): Promise<void> => ipcRenderer.invoke('clipboard:write', text),
  logError: (message: string): Promise<void> => ipcRenderer.invoke('log:write', 'error', message),
  logWarning: (message: string): Promise<void> => ipcRenderer.invoke('log:write', 'warn', message),
  openLogFolder: (): Promise<string> => ipcRenderer.invoke('log:openFolder'),
  logPath: (): Promise<string> => ipcRenderer.invoke('log:path'),
  checkForUpdates: (): Promise<UpdateInfo> => ipcRenderer.invoke('updates:check'),
  downloadUpdate: (): Promise<UpdateDownloadResult> => ipcRenderer.invoke('updates:download'),
  cancelUpdateDownload: (): Promise<boolean> =>
    ipcRenderer.invoke('updates:cancelDownload'),
  showDownloadedUpdate: (): Promise<boolean> =>
    ipcRenderer.invoke('updates:showDownloaded'),
  onUpdateProgress: (cb: (progress: UpdateDownloadProgress) => void): (() => void) => {
    const listener = (_e: unknown, progress: UpdateDownloadProgress): void => cb(progress)
    ipcRenderer.on('updates:progress', listener)
    return () => ipcRenderer.removeListener('updates:progress', listener)
  },
  openExternal: (url: string): Promise<void> => ipcRenderer.invoke('shell:openExternal', url)
}

export type Api = typeof api

contextBridge.exposeInMainWorld('api', api)
