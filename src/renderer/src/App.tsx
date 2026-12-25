import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type {
  AppState,
  CollectionSaveResult,
  CollectionSummary,
  ExportProgress,
  ExportResult,
  Language,
  SendProgress,
  SendResult,
  ThemePreference,
  ToggleResult,
  Track,
  UpdateDownloadProgress,
  UpdateDownloadResult,
  UpdateInfo
} from '../../shared/types'
import CollectionDialog from './components/CollectionDialog'
import CollectionsView from './components/CollectionsView'
import ConfirmDialog from './components/ConfirmDialog'
import DuplicatesView from './components/DuplicatesView'
import GuideView from './components/GuideView'
import LibraryView from './components/LibraryView'
import Logo from './components/Logo'
import PlayerDock from './components/PlayerDock'
import ProgressStrip from './components/ProgressStrip'
import QueueDrawer from './components/QueueDrawer'
import Rail, { type Page } from './components/Rail'
import RatingView from './components/RatingView'
import SendDialog from './components/SendDialog'
import SettingsView from './components/SettingsView'
import Toast, { type ToastData } from './components/Toast'
import VisualizerOverlay from './components/VisualizerOverlay'
import { usePlayer } from './hooks/usePlayer'
import { useSystemDark } from './hooks/useSystemDark'
import { useVisualizer } from './hooks/useVisualizer'
import {
  computeFolders,
  filterByFolder,
  formatBytes,
  isCarFriendlyAudio,
  summarizeSendResults,
  trackArtist,
  trackTitle,
  undoIdsForSendResults
} from './lib'

const RESUME_KEY = 'soundbox.resume.v1'
const LEGACY_RESUME_KEY = 'resume'
const EMPTY_TRACKS: Track[] = []
const EMPTY_COLLECTIONS: CollectionSummary[] = []

interface ResumeState {
  baseDir: string
  folderFilter: string
  trackPath: string
  trackName: string
  folderName: string
  position: number
  shuffle: boolean
  queue: string[]
  queuePos: number
}

type ResumeRefState = Omit<ResumeState, 'queue' | 'queuePos'>

interface ConfirmState {
  title: string
  message: string
  confirmLabel: string
  cancelLabel: string
  danger?: boolean
  onConfirm: () => void
}

interface CollectionDialogState {
  mode: 'create' | 'edit'
  collection?: CollectionSummary
  resumeSend?: Track[]
}

function loadResume(): ResumeState | null {
  try {
    const raw =
      localStorage.getItem(RESUME_KEY) ?? localStorage.getItem(LEGACY_RESUME_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<ResumeState>
    if (typeof parsed.trackPath !== 'string' || !parsed.trackPath) return null
    return {
      baseDir: typeof parsed.baseDir === 'string' ? parsed.baseDir : '',
      folderFilter: typeof parsed.folderFilter === 'string' ? parsed.folderFilter : '',
      trackPath: parsed.trackPath,
      trackName: typeof parsed.trackName === 'string' ? parsed.trackName : '',
      folderName: typeof parsed.folderName === 'string' ? parsed.folderName : '',
      position: typeof parsed.position === 'number' ? parsed.position : 0,
      shuffle: parsed.shuffle === true,
      queue: Array.isArray(parsed.queue)
        ? parsed.queue.filter((path): path is string => typeof path === 'string')
        : [],
      queuePos: typeof parsed.queuePos === 'number' ? parsed.queuePos : 0
    }
  } catch {
    return null
  }
}

/** `formatBytes` shows an em dash for 0, which reads badly in "x free". */
function asSize(bytes: number | undefined): string {
  return bytes && bytes > 0 ? formatBytes(bytes) : '0 B'
}

export default function App() {
  const { t, i18n } = useTranslation()
  const [appState, setAppState] = useState<AppState | null>(null)
  const [bootError, setBootError] = useState(false)
  const [page, setPage] = useState<Page>('library')
  const [tracks, setTracks] = useState<Track[]>([])
  const [scanning, setScanning] = useState(false)
  const [folderFilter, setFolderFilter] = useState('')
  const [playContext, setPlayContext] = useState<'library' | 'liked' | 'disliked'>('library')
  const [toast, setToast] = useState<ToastData | null>(null)
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(null)
  const [sendProgress, setSendProgress] = useState<SendProgress | null>(null)
  const [exportingKind, setExportingKind] = useState<'liked' | 'disliked' | null>(null)
  const [bulkBusy, setBulkBusy] = useState(false)
  const [queueOpen, setQueueOpen] = useState(false)
  const [vizOpen, setVizOpen] = useState(false)
  const [sendDialogTracks, setSendDialogTracks] = useState<Track[] | null>(null)
  const [collectionDialog, setCollectionDialog] = useState<CollectionDialogState | null>(null)
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null)
  const [resume, setResume] = useState<ResumeState | null>(null)
  const [resumeDismissed, setResumeDismissed] = useState(false)
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null)
  const [updateChecking, setUpdateChecking] = useState(false)
  const [updateCheckFailed, setUpdateCheckFailed] = useState(false)
  const [updateDownload, setUpdateDownload] = useState<UpdateDownloadProgress | null>(null)
  const [updateDownloadResult, setUpdateDownloadResult] = useState<UpdateDownloadResult | null>(
    null
  )

  const viewScrollRef = useRef<HTMLDivElement>(null)
  const toastTimer = useRef<number | null>(null)
  const scanningRef = useRef(false)
  const lastScanAtRef = useRef(0)
  const scanSeqRef = useRef(0)
  const exportingRef = useRef(false)
  const bulkBusyRef = useRef(false)
  const ratingBusyRef = useRef<Set<string>>(new Set())
  const ratingActionsRef = useRef<Record<'like' | 'dislike', (track: Track) => void>>({
    like: () => {},
    dislike: () => {}
  })
  const resumeLoadedRef = useRef(false)
  const autoScannedRef = useRef(false)
  const resumeRef = useRef<ResumeRefState | null>(null)
  const autoUpdateCheckedRef = useRef(false)
  const updateCheckingRef = useRef(false)
  const updateDownloadingRef = useRef(false)

  const systemDark = useSystemDark()

  const notify = useCallback(
    (
      message: string,
      kind: 'ok' | 'error' = 'ok',
      action?: NonNullable<ToastData['action']>
    ) => {
      setToast({ message, kind, action })
      if (toastTimer.current) window.clearTimeout(toastTimer.current)
      toastTimer.current = window.setTimeout(() => setToast(null), action ? 7000 : 3200)
    },
    []
  )

  const guard = useCallback(
    async (fn: () => Promise<void>): Promise<void> => {
      try {
        await fn()
      } catch (err) {
        console.error(err)
        notify(t('errors.generic'), 'error')
      }
    },
    [notify, t]
  )

  const player = usePlayer({
    onPlaybackError: () => notify(t('errors.playback'), 'error')
  })
  const { analyser, peaks } = useVisualizer(
    player.audioRef,
    player.currentTrack,
    player.isPlaying,
    player.playbackRate
  )
  const {
    audioRef,
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    volume,
    muted,
    shuffle,
    eqPreset,
    upcoming,
    playTrack,
    playAll,
    setPlaylist,
    togglePlay,
    next,
    prev,
    seek,
    setVolume,
    toggleMute,
    toggleShuffle,
    playbackRate: activeRate,
    setPlaybackRate: applyRate,
    setEqPreset,
    setShuffle,
    rememberEqPreset,
    getQueue,
    restoreQueue,
    playFromQueue
  } = player

  const settings = appState?.settings
  const language = settings?.language ?? 'en'
  const theme = settings?.theme ?? 'system'
  const dark = theme === 'dark' || (theme === 'system' && systemDark)
  const liked = appState?.likedTracks ?? EMPTY_TRACKS
  const disliked = appState?.dislikedTracks ?? EMPTY_TRACKS
  const collections = appState?.collections ?? EMPTY_COLLECTIONS
  const baseDir = settings?.baseDir ?? ''
  const likeDir = settings?.likeDir ?? ''
  const dislikeDir = settings?.dislikeDir ?? ''
  const version = appState?.version ?? ''
  const savedRate = settings?.playbackRate
  const savedEq = settings?.eqPreset

  const likedSet = useMemo(() => new Set(liked.map((track) => track.path)), [liked])
  const dislikedSet = useMemo(() => new Set(disliked.map((track) => track.path)), [disliked])
  const remaining = useMemo(
    () => tracks.filter((track) => !likedSet.has(track.path) && !dislikedSet.has(track.path)),
    [tracks, likedSet, dislikedSet]
  )
  const folders = useMemo(() => computeFolders(remaining), [remaining])
  const activeList = useMemo(
    () =>
      playContext === 'liked'
        ? liked
        : playContext === 'disliked'
          ? disliked
          : filterByFolder(remaining, folderFilter),
    [playContext, liked, disliked, remaining, folderFilter]
  )
  const likedNonMp3 = useMemo(
    () => liked.filter((track) => !isCarFriendlyAudio(track.ext)).length,
    [liked]
  )
  const dislikedNonMp3 = useMemo(
    () => disliked.filter((track) => !isCarFriendlyAudio(track.ext)).length,
    [disliked]
  )

  useLayoutEffect(() => {
    document.documentElement.lang = language
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr'
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
    if (i18n.language !== language) void i18n.changeLanguage(language)
    document.title = i18n.t('app.title')
  }, [language, dark, i18n])

  useLayoutEffect(() => {
    viewScrollRef.current?.scrollTo({ top: 0, left: 0 })
  }, [page])

  const refresh = useCallback(async (): Promise<AppState> => {
    const nextState = await window.api.getState()
    setAppState(nextState)
    return nextState
  }, [])

  const retryBoot = useCallback((): void => {
    setBootError(false)
    void refresh().catch((err) => {
      console.error(err)
      setBootError(true)
    })
  }, [refresh])

  useEffect(() => {
    void refresh()
      .then(() => setBootError(false))
      .catch((err) => {
        console.error(err)
        setBootError(true)
        void window.api.logError(`initial load failed: ${String(err)}`)
      })
  }, [refresh])

  useEffect(() => {
    if (savedRate !== undefined) applyRate(savedRate)
    if (savedEq !== undefined) rememberEqPreset(savedEq)
  }, [savedRate, savedEq, applyRate, rememberEqPreset])

  const scan = useCallback(async (dir: string): Promise<number | null> => {
    const seq = ++scanSeqRef.current
    scanningRef.current = true
    setScanning(true)
    try {
      const list = await window.api.scan(dir)
      if (seq !== scanSeqRef.current) return null
      setTracks(list)
      return list.length
    } catch (err) {
      console.error(err)
      return null
    } finally {
      if (seq === scanSeqRef.current) {
        scanningRef.current = false
        setScanning(false)
        lastScanAtRef.current = Date.now()
      }
    }
  }, [])

  const chooseBaseDir = useCallback(
    (): void => {
      void guard(async () => {
        const dir = await window.api.selectFolder(t('dialogs.chooseLibraryFolder'))
        if (!dir) return
        const adopted = await window.api.setBaseDir(dir)
        if (!adopted) {
          notify(t('errors.generic'), 'error')
          return
        }
        await refresh()
        setFolderFilter('')
        setTracks([])
        const count = await scan(adopted.path)
        if (count == null) {
          notify(t('errors.generic'), 'error')
          return
        }
        if (adopted.rebound > 0) {
          notify(
            `${t('library.scanned', { count })} · ${t('settings.folderMovedDesc', {
              count: adopted.rebound
            })}`
          )
        } else {
          notify(t('library.scanned', { count }))
        }
      })
    },
    [guard, notify, refresh, scan, t]
  )

  const rescan = useCallback(
    (): void => {
      if (!baseDir) return
      void guard(async () => {
        const count = await scan(baseDir)
        if (count == null) {
          notify(t('errors.generic'), 'error')
          return
        }
        notify(t('library.scanned', { count }))
      })
    },
    [baseDir, guard, notify, scan, t]
  )

  const pickDestination = useCallback(
    async (kind: 'like' | 'dislike'): Promise<boolean> => {
      const title = t(
        kind === 'like' ? 'dialogs.chooseLikeFolder' : 'dialogs.chooseDislikeFolder'
      )
      const dir = await window.api.selectFolder(title)
      if (!dir) return false
      const adopted =
        kind === 'like' ? await window.api.setLikeDir(dir) : await window.api.setDislikeDir(dir)
      if (!adopted) {
        notify(t('errors.generic'), 'error')
        return false
      }
      await refresh()
      if (adopted.rebound > 0) {
        notify(t('settings.folderMovedDesc', { count: adopted.rebound }))
      } else {
        notify(t('common.saved'))
      }
      if (baseDir) void scan(baseDir)
      return true
    },
    [baseDir, notify, refresh, scan, t]
  )

  const chooseLikeDir = useCallback((): void => {
    void guard(async () => {
      await pickDestination('like')
    })
  }, [guard, pickDestination])

  const chooseDislikeDir = useCallback((): void => {
    void guard(async () => {
      await pickDestination('dislike')
    })
  }, [guard, pickDestination])

  const withRatingLock = useCallback(
    async (trackPath: string, fn: () => Promise<void>): Promise<void> => {
      if (ratingBusyRef.current.has(trackPath)) return
      ratingBusyRef.current.add(trackPath)
      try {
        await fn()
      } catch (err) {
        console.error(err)
        notify(t('errors.generic'), 'error')
      } finally {
        ratingBusyRef.current.delete(trackPath)
      }
    },
    [notify, t]
  )

  const showRatingToast = useCallback(
    (kind: 'like' | 'dislike', track: Track, res: ToggleResult): void => {
      const message = res.active
        ? t(
            kind === 'like'
              ? res.copied
                ? 'rating.likeAdded'
                : 'rating.likeAddedNoCopy'
              : res.copied
                ? 'rating.dislikeAdded'
                : 'rating.dislikeAddedNoCopy'
          )
        : res.keptInPlace
          ? t(kind === 'like' ? 'rating.unlikeKept' : 'rating.undislikeKept')
          : res.deleted
            ? t(kind === 'like' ? 'rating.unlikeDeleted' : 'rating.undislikeDeleted')
            : t(kind === 'like' ? 'rating.unlikeRemoved' : 'rating.undislikeRemoved')
      notify(message, 'ok', {
        label: t('common.undo'),
        run: () => ratingActionsRef.current[kind](track)
      })
    },
    [notify, t]
  )

  const toggleLike = useCallback(
    (track: Track) =>
      withRatingLock(track.path, async () => {
        let res = await window.api.toggleLike(track)
        if (res.destinationMissing) {
          const picked = await pickDestination('like')
          if (!picked) return
          res = await window.api.toggleLike(track)
        }
        if (res.error) {
          notify(t('errors.generic'), 'error')
          return
        }
        if (res.destinationMissing) return
        await refresh()
        showRatingToast('like', track, res)
      }),
    [notify, pickDestination, refresh, showRatingToast, t, withRatingLock]
  )

  const toggleDislike = useCallback(
    (track: Track) =>
      withRatingLock(track.path, async () => {
        let res = await window.api.toggleDislike(track)
        if (res.destinationMissing) {
          const picked = await pickDestination('dislike')
          if (!picked) return
          res = await window.api.toggleDislike(track)
        }
        if (res.error) {
          notify(t('errors.generic'), 'error')
          return
        }
        if (res.destinationMissing) return
        await refresh()
        showRatingToast('dislike', track, res)
      }),
    [notify, pickDestination, refresh, showRatingToast, t, withRatingLock]
  )

  ratingActionsRef.current = { like: toggleLike, dislike: toggleDislike }

  const rateMany = useCallback(
    (kind: 'like' | 'dislike', list: Track[]): void => {
      void guard(async () => {
        if (list.length === 0 || bulkBusyRef.current) return
        bulkBusyRef.current = true
        setBulkBusy(true)
        try {
          if ((kind === 'like' ? likeDir : dislikeDir).length === 0) {
            const picked = await pickDestination(kind)
            if (!picked) return
          }
          let done = 0
          let failed = 0
          let prompted = false
          for (const track of list) {
            let res =
              kind === 'like'
                ? await window.api.toggleLike(track)
                : await window.api.toggleDislike(track)
            if (res.destinationMissing && !prompted) {
              prompted = true
              const picked = await pickDestination(kind)
              if (picked) {
                res =
                  kind === 'like'
                    ? await window.api.toggleLike(track)
                    : await window.api.toggleDislike(track)
              }
            }
            if (res.error || res.destinationMissing) failed++
            else done++
          }
          await refresh()
          notify(t('library.bulkDone', { count: done, failed }))
        } finally {
          bulkBusyRef.current = false
          setBulkBusy(false)
        }
      })
    },
    [dislikeDir, guard, likeDir, notify, pickDestination, refresh, t]
  )

  const showExportResult = useCallback(
    (res: ExportResult): void => {
      if (res.destinationMissing) {
        notify(t('errors.generic'), 'error')
        return
      }
      if (res.insufficientSpace) {
        notify(
          t('export.noSpace', {
            needed: asSize(res.neededBytes),
            free: asSize(res.freeBytes)
          }),
          'error'
        )
        return
      }
      if (res.cancelled) {
        notify(t('export.cancelled', { count: res.copied }))
        return
      }
      const summary = t('export.done', { count: res.copied, failed: res.failed })
      notify(res.nonMp3 ? `${summary} ${t('export.nonMp3', { count: res.nonMp3 })}` : summary)
    },
    [notify, t]
  )

  const runExport = useCallback(
    (kind: 'liked' | 'disliked'): void => {
      void guard(async () => {
        if (exportingRef.current) return
        if ((kind === 'liked' ? likeDir : dislikeDir).length === 0) {
          const picked = await pickDestination(kind === 'liked' ? 'like' : 'dislike')
          if (!picked) return
        }
        exportingRef.current = true
        setExportingKind(kind)
        try {
          let res =
            kind === 'liked'
              ? await window.api.exportLiked()
              : await window.api.exportDisliked()
          if (res.destinationMissing) {
            exportingRef.current = false
            setExportingKind(null)
            const picked = await pickDestination(kind === 'liked' ? 'like' : 'dislike')
            if (!picked) return
            exportingRef.current = true
            setExportingKind(kind)
            res =
              kind === 'liked'
                ? await window.api.exportLiked()
                : await window.api.exportDisliked()
          }
          await refresh().catch(() => {})
          showExportResult(res)
        } finally {
          exportingRef.current = false
          setExportingKind(null)
          setExportProgress(null)
        }
      })
    },
    [
      dislikeDir,
      guard,
      likeDir,
      pickDestination,
      refresh,
      showExportResult
    ]
  )

  const cancelExport = useCallback((): void => {
    void window.api.cancelExport()
  }, [])

  const backup = useCallback((): void => {
    void guard(async () => {
      const path = await window.api.exportBackup()
      notify(path ? t('common.saved') : t('common.cancel'))
    })
  }, [guard, notify, t])

  const restore = useCallback((): void => {
    void guard(async () => {
      const res = await window.api.importBackup()
      if (res.error) {
        notify(t('errors.generic'), 'error')
        return
      }
      if (res.cancelled) return
      await refresh()
      if (res.addedLiked === 0 && res.addedDisliked === 0) {
        notify(t('settings.importEmpty'))
      } else {
        notify(
          t('settings.imported', {
            liked: res.addedLiked,
            disliked: res.addedDisliked
          })
        )
      }
    })
  }, [guard, notify, refresh, t])

  const exportM3u = useCallback(
    (kind: 'liked' | 'disliked'): void => {
      void guard(async () => {
        const path = await window.api.exportM3u(kind)
        notify(path ? t('common.saved') : t('common.cancel'))
      })
    },
    [guard, notify, t]
  )

  const askMove = useCallback(
    (kind: 'liked' | 'disliked'): void => {
      const count = kind === 'liked' ? liked.length : disliked.length
      setConfirmState({
        title: t(kind === 'liked' ? 'settings.moveLikedTitle' : 'settings.moveDislikedTitle'),
        message: t('settings.moveBody', { count }),
        confirmLabel: t('settings.moveConfirm'),
        cancelLabel: t('common.cancel'),
        danger: true,
        onConfirm: () => {
          void guard(async () => {
            const res = await window.api.moveSources(kind)
            if (res.cancelled) return
            await refresh()
            if (baseDir) await scan(baseDir)
            if (res.moved === 0 && res.failed === 0) {
              notify(t('settings.nothingToMove'))
            } else {
              notify(t('settings.moved', { moved: res.moved, failed: res.failed }))
            }
          })
        }
      })
    },
    [baseDir, disliked.length, guard, liked.length, notify, refresh, scan, t]
  )

  const undoCollectionSends = useCallback(
    async (undoIds: string[]): Promise<void> => {
      if (undoIds.length === 0) return
      try {
        const res = await window.api.undoCollectionSend(undoIds)
        if (res.error) {
          notify(t('send.undoFailed'), 'error')
          return
        }
        await refresh()
        if (res.removed === 0) {
          notify(t('send.undoNothing'), 'error')
        } else if (res.skipped > 0) {
          notify(t('send.undoPartial', { removed: res.removed, kept: res.skipped }))
        } else {
          notify(t('send.undoDone', { count: res.removed }))
        }
      } catch (err) {
        console.error(err)
        notify(t('send.undoFailed'), 'error')
      }
    },
    [notify, refresh, t]
  )

  const sendTracksToCollection = useCallback(
    async (collectionId: string, list: Track[]): Promise<void> => {
      const collection = collections.find((entry) => entry.id === collectionId)
      if (!collection) {
        notify(t('collections.errors.not-found'), 'error')
        return
      }
      if (list.length === 0) {
        notify(t('send.noTracks'), 'error')
        return
      }
      try {
        const res = await window.api.sendToCollection(collectionId, list)
        if (res.destinationMissing) {
          notify(t('send.destinationMissing', { name: collection.name }), 'error')
          return
        }
        if (res.error) {
          notify(
            res.error === 'not-found'
              ? t('collections.errors.not-found')
              : t('send.error', { name: collection.name }),
            'error'
          )
          return
        }

        let message: string
        let kind: 'ok' | 'error' = 'ok'
        if (list.length === 1) {
          if (res.copied > 0) {
            message = t('send.copiedSingle', { name: collection.name })
          } else if (res.alreadyThere > 0) {
            message = t('send.alreadySingle', { name: collection.name })
          } else if (res.conflicts > 0) {
            message = t('send.conflictSingle', { name: collection.name })
            kind = 'error'
          } else if (res.missingSource > 0) {
            message = t('send.missingSingle')
            kind = 'error'
          } else {
            message = t('send.failedSingle', { name: collection.name })
            kind = 'error'
          }
        } else {
          const parts: string[] = []
          if (res.copied > 0) {
            parts.push(
              t('send.results.copied', { count: res.copied, name: collection.name })
            )
          }
          if (res.alreadyThere > 0) {
            parts.push(t('send.results.already', { count: res.alreadyThere }))
          }
          if (res.conflicts > 0) {
            parts.push(t('send.results.conflicts', { count: res.conflicts }))
          }
          if (res.missingSource > 0) {
            parts.push(t('send.results.missing', { count: res.missingSource }))
          }
          if (res.failed > 0) {
            parts.push(t('send.results.failed', { count: res.failed }))
          }
          message = parts.join(' · ') || t('send.noTracks')
          if (res.copied === 0 && res.alreadyThere === 0) kind = 'error'
        }
        if (res.copied + res.alreadyThere > 0) await refresh()
        const undoIds = undoIdsForSendResults([res])
        notify(
          message,
          kind,
          undoIds.length > 0
            ? {
                label: t('common.undo'),
                run: () => {
                  void undoCollectionSends(undoIds)
                }
              }
            : undefined
        )
      } catch (err) {
        console.error(err)
        notify(t('send.error', { name: collection.name }), 'error')
      } finally {
        setSendProgress(null)
      }
    },
    [collections, notify, refresh, t, undoCollectionSends]
  )

  const sendTracksToCollections = useCallback(
    async (collectionIds: string[], list: Track[]): Promise<void> => {
      if (collectionIds.length === 0) {
        notify(t('collections.errors.not-found'), 'error')
        return
      }
      if (collectionIds.length === 1) {
        await sendTracksToCollection(collectionIds[0], list)
        return
      }
      if (list.length === 0) {
        notify(t('send.noTracks'), 'error')
        return
      }
      try {
        const results: SendResult[] = []
        for (const id of collectionIds) {
          results.push(await window.api.sendToCollection(id, list))
        }
        const summary = summarizeSendResults(results)
        if (summary.copied + summary.alreadyThere > 0) await refresh()
        const parts: string[] = []
        if (summary.copied > 0) {
          parts.push(
            t('send.resultsMany', {
              count: summary.copied,
              collections: summary.copiedCollections
            })
          )
        }
        if (summary.alreadyThere > 0) {
          parts.push(t('send.results.already', { count: summary.alreadyThere }))
        }
        if (summary.conflicts > 0) {
          parts.push(t('send.results.conflicts', { count: summary.conflicts }))
        }
        if (summary.missingSource > 0) {
          parts.push(t('send.results.missing', { count: summary.missingSource }))
        }
        if (summary.failed > 0) {
          parts.push(t('send.results.failed', { count: summary.failed }))
        }
        if (summary.destinationMissing > 0) {
          parts.push(
            t('send.results.missingDestination', { count: summary.destinationMissing })
          )
        }
        if (summary.errors > 0) {
          parts.push(t('send.results.errors', { count: summary.errors }))
        }
        const message = parts.join(' · ') || t('send.noTracks')
        const kind = summary.copied + summary.alreadyThere > 0 ? 'ok' : 'error'
        const undoIds = undoIdsForSendResults(results)
        notify(
          message,
          kind,
          undoIds.length > 0
            ? {
                label: t('common.undo'),
                run: () => {
                  void undoCollectionSends(undoIds)
                }
              }
            : undefined
        )
      } catch (err) {
        console.error(err)
        notify(t('errors.generic'), 'error')
      } finally {
        setSendProgress(null)
      }
    },
    [notify, refresh, sendTracksToCollection, t, undoCollectionSends]
  )

  const saveCollection = useCallback(
    async (name: string, path: string): Promise<CollectionSaveResult> => {
      if (!collectionDialog) return { ok: false, error: 'not-found' }
      const result =
        collectionDialog.mode === 'edit' && collectionDialog.collection
          ? await window.api.updateCollection(collectionDialog.collection.id, { name, path })
          : await window.api.addCollection(name, path)
      if (!result.ok) return result
      await refresh()
      const resumeSend = collectionDialog.resumeSend
      const wasEdit = collectionDialog.mode === 'edit'
      setCollectionDialog(null)
      if (resumeSend) setSendDialogTracks(resumeSend)
      notify(t(wasEdit ? 'collections.updated' : 'collections.created'))
      if (baseDir) void scan(baseDir)
      return result
    },
    [baseDir, collectionDialog, notify, refresh, scan, t]
  )

  const askRemoveCollection = useCallback(
    (collection: CollectionSummary): void => {
      setConfirmState({
        title: t('collections.removeConfirmTitle'),
        message: t('collections.removeConfirmBody', { name: collection.name }),
        confirmLabel: t('collections.removeConfirmAction'),
        cancelLabel: t('common.cancel'),
        danger: true,
        onConfirm: () => {
          void guard(async () => {
            const res = await window.api.removeCollection(collection.id)
            if (!res.ok) {
              notify(t(`collections.errors.${res.error}`), 'error')
              return
            }
            await refresh()
            notify(t('collections.removed'))
            if (baseDir) void scan(baseDir)
          })
        }
      })
    },
    [baseDir, guard, notify, refresh, scan, t]
  )

  const openFolder = useCallback(
    (path: string): void => {
      window.api
        .openFolder(path)
        .then((ok) => {
          if (!ok) notify(t('errors.openFolder'), 'error')
        })
        .catch(() => notify(t('errors.openFolder'), 'error'))
    },
    [notify, t]
  )

  const openExternal = useCallback((url: string): void => {
    void window.api.openExternal(url)
  }, [])

  const changeLanguage = useCallback(
    (next: Language): void => {
      if (!appState || appState.settings.language === next) return
      setAppState((previous) =>
        previous ? { ...previous, settings: { ...previous.settings, language: next } } : previous
      )
      void (async () => {
        try {
          await window.api.setLanguage(next)
          await refresh()
        } catch (err) {
          console.error(err)
          notify(t('errors.generic'), 'error')
          await refresh().catch(() => {})
        }
      })()
    },
    [appState, notify, refresh, t]
  )

  const changeTheme = useCallback(
    (next: ThemePreference): void => {
      if (!appState || appState.settings.theme === next) return
      setAppState((previous) =>
        previous ? { ...previous, settings: { ...previous.settings, theme: next } } : previous
      )
      void (async () => {
        try {
          await window.api.setTheme(next)
          await refresh()
        } catch (err) {
          console.error(err)
          notify(t('errors.generic'), 'error')
          await refresh().catch(() => {})
        }
      })()
    },
    [appState, notify, refresh, t]
  )

  const changeRate = useCallback(
    (rate: number): void => {
      applyRate(rate)
      void window.api.setPlaybackRate(rate).catch(() => notify(t('errors.generic'), 'error'))
    },
    [applyRate, notify, t]
  )

  const changeEq = useCallback(
    (preset: string): void => {
      setEqPreset(preset)
      void window.api.setEqPreset(preset).catch(() => notify(t('errors.generic'), 'error'))
    },
    [notify, setEqPreset, t]
  )

  const openSendForCurrent = useCallback((): void => {
    if (currentTrack) setSendDialogTracks([currentTrack])
  }, [currentTrack])

  const playLibraryTrack = useCallback(
    (track: Track, list: Track[]): void => {
      setPlayContext('library')
      playTrack(track, list)
    },
    [playTrack]
  )

  const playLibraryAll = useCallback(
    (list: Track[]): void => {
      setPlayContext('library')
      playAll(list)
    },
    [playAll]
  )

  const playLikedTrack = useCallback(
    (track: Track, list: Track[]): void => {
      setPlayContext('liked')
      playTrack(track, list)
    },
    [playTrack]
  )

  const playDislikedTrack = useCallback(
    (track: Track, list: Track[]): void => {
      setPlayContext('disliked')
      playTrack(track, list)
    },
    [playTrack]
  )

  useEffect(() => {
    if (folderFilter && !folders.includes(folderFilter)) setFolderFilter('')
  }, [folderFilter, folders])

  useEffect(() => {
    if (currentTrack) setPlaylist(activeList)
    // The queue follows the visible library context, not every time update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeList])

  useEffect(() => {
    if (!appState || resumeLoadedRef.current) return
    resumeLoadedRef.current = true
    const saved = loadResume()
    if (saved && appState.settings.baseDir && saved.baseDir === appState.settings.baseDir) {
      setResume(saved)
    }
  }, [appState])

  const handleResume = useCallback((): void => {
    if (!resume) return
    const savedFolder = folders.includes(resume.folderFilter) ? resume.folderFilter : ''
    setFolderFilter(savedFolder)
    const list = filterByFolder(remaining, savedFolder)
    const exact = list.find((track) => track.path === resume.trackPath)
    const target = exact ?? list[0]
    if (!target) {
      notify(t('resume.notFound'), 'error')
      return
    }
    setPlayContext('library')
    setShuffle(resume.shuffle)
    playTrack(target, list, exact ? resume.position : 0)
    if (exact) restoreQueue(resume.queue, resume.queuePos)
    setResumeDismissed(true)
  }, [
    folders,
    notify,
    playTrack,
    remaining,
    restoreQueue,
    resume,
    setShuffle,
    t
  ])

  resumeRef.current = {
    baseDir,
    folderFilter,
    trackPath: currentTrack?.path ?? '',
    trackName: currentTrack ? trackTitle(currentTrack) : '',
    folderName: currentTrack?.folderName ?? '',
    position: currentTime,
    shuffle
  }

  useEffect(() => {
    const save = (): void => {
      const current = resumeRef.current
      if (!current || !current.trackPath) return
      try {
        const queueState = getQueue()
        const payload: ResumeState = {
          ...current,
          queue: queueState.paths.slice(0, 300),
          queuePos: queueState.pos
        }
        localStorage.setItem(RESUME_KEY, JSON.stringify(payload))
      } catch {
        // Storage unavailable or full: resuming is a convenience, not a must.
      }
    }
    const id = window.setInterval(save, 5000)
    window.addEventListener('beforeunload', save)
    return () => {
      window.clearInterval(id)
      window.removeEventListener('beforeunload', save)
      save()
    }
  }, [getQueue])

  useEffect(() => {
    if (!appState || autoScannedRef.current) return
    autoScannedRef.current = true
    if (baseDir) void scan(baseDir)
  }, [appState, baseDir, scan])

  useEffect(() => {
    const onFocus = (): void => {
      if (!baseDir || scanningRef.current) return
      if (Date.now() - lastScanAtRef.current < 3000) return
      void scan(baseDir)
    }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [baseDir, scan])

  useEffect(() => {
    if (vizOpen && (!currentTrack || !analyser)) setVizOpen(false)
  }, [analyser, currentTrack, vizOpen])

  useEffect(() => {
    const onError = (event: ErrorEvent): void => {
      window.api
        .logError(`${event.message} (${event.filename}:${event.lineno}:${event.colno})`)
        .catch(() => {})
    }
    const onRejection = (event: PromiseRejectionEvent): void => {
      const reason = event.reason
      window.api
        .logError(
          `unhandled rejection: ${reason instanceof Error ? reason.message : String(reason)}`
        )
        .catch(() => {})
    }
    window.addEventListener('error', onError)
    window.addEventListener('unhandledrejection', onRejection)
    return () => {
      window.removeEventListener('error', onError)
      window.removeEventListener('unhandledrejection', onRejection)
    }
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current)
    }
  }, [])

  useEffect(() => {
    return window.api.onExportProgress((progress) => setExportProgress(progress))
  }, [])

  useEffect(() => {
    return window.api.onSendProgress((progress) => {
      setSendProgress(progress.total > 0 ? progress : null)
    })
  }, [])

  const runUpdateCheck = useCallback(async (manual: boolean): Promise<void> => {
    if (updateCheckingRef.current) return
    updateCheckingRef.current = true
    autoUpdateCheckedRef.current = true
    setUpdateChecking(true)
    if (manual) setUpdateCheckFailed(false)
    try {
      const info = await window.api.checkForUpdates()
      if (info.failed) {
        if (manual) setUpdateCheckFailed(true)
        return
      }
      setUpdateInfo(info)
      setUpdateCheckFailed(false)
    } catch (err) {
      console.error(err)
      if (manual) setUpdateCheckFailed(true)
    } finally {
      updateCheckingRef.current = false
      setUpdateChecking(false)
    }
  }, [])

  const showDownloadedUpdate = useCallback((): void => {
    void window.api
      .showDownloadedUpdate()
      .then((ok) => {
        if (!ok) notify(t('settings.updateShowFailed'), 'error')
      })
      .catch(() => notify(t('settings.updateShowFailed'), 'error'))
  }, [notify, t])

  const cancelUpdateDownload = useCallback((): void => {
    void window.api.cancelUpdateDownload()
  }, [])

  const startUpdateDownload = useCallback((): void => {
    if (updateDownloadingRef.current) return
    updateDownloadingRef.current = true
    setUpdateDownloadResult(null)
    setUpdateDownload({ done: 0, total: updateInfo?.assetSize ?? 0 })
    void (async () => {
      try {
        const result = await window.api.downloadUpdate()
        if (result.cancelled) {
          notify(t('settings.updateDownloadCancelled'))
          return
        }
        if (result.error) {
          setUpdateDownloadResult(result)
          const message =
            result.error === 'checksum-mismatch'
              ? t('settings.updateChecksumFailed')
              : result.error === 'checksum-unavailable'
                ? t('settings.updateVerifyFailed')
                : result.error === 'not-available'
                  ? t('settings.updateNoAsset')
                  : t('settings.updateDownloadFailed')
          notify(message, 'error')
          return
        }
        setUpdateDownloadResult(result)
        notify(t('settings.updateDownloaded', { name: result.fileName ?? '' }), 'ok', {
          label: t('settings.showDownloadedUpdate'),
          run: showDownloadedUpdate
        })
      } catch (err) {
        console.error(err)
        notify(t('settings.updateDownloadFailed'), 'error')
      } finally {
        updateDownloadingRef.current = false
        setUpdateDownload(null)
      }
    })()
  }, [notify, showDownloadedUpdate, t, updateInfo?.assetSize])

  const appBooted = appState !== null
  useEffect(() => {
    if (!appBooted || bootError) return
    const timer = window.setTimeout(() => {
      if (autoUpdateCheckedRef.current) return
      void runUpdateCheck(false)
    }, 1500)
    return () => window.clearTimeout(timer)
  }, [appBooted, bootError, runUpdateCheck])

  useEffect(() => {
    return window.api.onUpdateProgress((progress) => {
      if (updateDownloadingRef.current) setUpdateDownload(progress)
    })
  }, [])

  const overlayOpen = Boolean(
    sendDialogTracks || collectionDialog || confirmState || queueOpen || vizOpen
  )

  const keyboardRef = useRef<{
    togglePlay: () => void
    next: () => void
    prev: () => void
    seek: (seconds: number) => void
    like: () => void
    dislike: () => void
    openSend: () => void
    openGuide: () => void
    currentTime: number
  } | null>(null)
  keyboardRef.current = {
    togglePlay,
    next,
    prev,
    seek,
    like: () => {
      if (currentTrack) void toggleLike(currentTrack)
    },
    dislike: () => {
      if (currentTrack) void toggleDislike(currentTrack)
    },
    openSend: openSendForCurrent,
    openGuide: () => setPage('guide'),
    currentTime
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (overlayOpen || event.defaultPrevented) return
      if (event.key === 'F1') {
        const keyboard = keyboardRef.current
        if (!keyboard) return
        event.preventDefault()
        keyboard.openGuide()
        return
      }
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.isContentEditable ||
          target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return
      const keyboard = keyboardRef.current
      if (!keyboard) return
      const key = event.key.toLowerCase()
      const repeatable = key === 'arrowleft' || key === 'arrowright'
      if (event.repeat && !repeatable) return
      if (event.code === 'Space') {
        event.preventDefault()
        keyboard.togglePlay()
      } else if (key === 'arrowright') {
        event.preventDefault()
        keyboard.seek(keyboard.currentTime + 5)
      } else if (key === 'arrowleft') {
        event.preventDefault()
        keyboard.seek(keyboard.currentTime - 5)
      } else if (key === 'n') {
        keyboard.next()
      } else if (key === 'p') {
        keyboard.prev()
      } else if (key === 'l') {
        keyboard.like()
      } else if (key === 'd') {
        keyboard.dislike()
      } else if (key === 's') {
        keyboard.openSend()
      } else if (key === '?' || (key === '/' && event.shiftKey)) {
        event.preventDefault()
        keyboard.openGuide()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [overlayOpen])

  const mediaRef = useRef<{
    togglePlay: () => void
    next: () => void
    prev: () => void
  } | null>(null)
  mediaRef.current = { togglePlay, next, prev }

  useEffect(() => {
    return window.api.onMediaKey((action) => {
      const media = mediaRef.current
      if (!media) return
      if (action === 'toggle') media.togglePlay()
      else if (action === 'next') media.next()
      else if (action === 'prev') media.prev()
    })
  }, [])

  const mprisRef = useRef<{
    toggle: () => void
    next: () => void
    prev: () => void
    playing: boolean
  } | null>(null)
  mprisRef.current = { toggle: togglePlay, next, prev, playing: isPlaying }

  useEffect(() => {
    return window.api.onMprisCommand((action) => {
      const mpris = mprisRef.current
      if (!mpris) return
      if (action === 'next') mpris.next()
      else if (action === 'prev') mpris.prev()
      else if (action === 'play' && !mpris.playing) mpris.toggle()
      else if ((action === 'pause' || action === 'stop') && mpris.playing) mpris.toggle()
      else if (action === 'toggle') mpris.toggle()
    })
  }, [])

  useEffect(() => {
    void window.api
      .updateMpris({
        title: currentTrack ? trackTitle(currentTrack) : '',
        artist: (currentTrack && trackArtist(currentTrack)) || currentTrack?.folderName || '',
        lengthSeconds: duration,
        playing: isPlaying
      })
      .catch(() => {})
  }, [currentTrack, duration, isPlaying])

  if (!appState) {
    return (
      <div className="boot">
        <div className="boot-mark">
          <Logo size={78} />
        </div>
        <span className="boot-text">{bootError ? t('errors.generic') : t('app.loading')}</span>
        {bootError && (
          <button type="button" className="btn btn--primary" onClick={retryBoot}>
            {t('common.retry')}
          </button>
        )}
      </div>
    )
  }

  const resumeInfo =
    resume && !resumeDismissed && baseDir && resume.baseDir === baseDir
      ? {
          trackName: resume.trackName,
          folderName: resume.folderName,
          position: resume.position
        }
      : null

  const exportActive = Boolean(exportProgress && exportProgress.total > 0)
  const sendProgressName = sendProgress
    ? (collections.find((entry) => entry.id === sendProgress.collectionId)?.name ?? '')
    : ''
  const showSendProgress = Boolean(!exportActive && sendProgress && sendProgress.total > 0)

  return (
    <div className="app">
      <Rail
        page={page}
        onNavigate={setPage}
        language={language}
        onChangeLanguage={changeLanguage}
        theme={theme}
        onChangeTheme={changeTheme}
        version={version}
        hasUpdate={Boolean(updateInfo?.hasUpdate)}
      />

      <main className="stage">
        <div className="view-scroll" ref={viewScrollRef}>
          {page === 'library' && (
            <LibraryView
              tracks={remaining}
              totalScanned={tracks.length}
              baseDir={baseDir}
              scanning={scanning}
              folders={folders}
              folderFilter={folderFilter}
              onChangeFolder={setFolderFilter}
              currentTrackPath={currentTrack?.path}
              isPlaying={isPlaying}
              onChooseFolder={chooseBaseDir}
              onRescan={rescan}
              onPlayAll={playLibraryAll}
              onPlayTrack={playLibraryTrack}
              onToggleLike={toggleLike}
              onToggleDislike={toggleDislike}
              onSend={(list) => setSendDialogTracks(list)}
              onBulkLike={(list) => rateMany('like', list)}
              onBulkDislike={(list) => rateMany('dislike', list)}
              bulkBusy={bulkBusy}
              resume={resumeInfo}
              onResume={handleResume}
              onDismissResume={() => setResumeDismissed(true)}
            />
          )}

          {page === 'liked' && (
            <RatingView
              kind="liked"
              tracks={liked}
              destination={likeDir}
              nonMp3Count={likedNonMp3}
              currentTrackPath={currentTrack?.path}
              isPlaying={isPlaying}
              exporting={exportingKind === 'liked'}
              onPlay={playLikedTrack}
              onRemove={toggleLike}
              onExportAll={() => runExport('liked')}
              onOpenFolder={() => openFolder(likeDir)}
            />
          )}

          {page === 'disliked' && (
            <RatingView
              kind="disliked"
              tracks={disliked}
              destination={dislikeDir}
              nonMp3Count={dislikedNonMp3}
              currentTrackPath={currentTrack?.path}
              isPlaying={isPlaying}
              exporting={exportingKind === 'disliked'}
              onPlay={playDislikedTrack}
              onRemove={toggleDislike}
              onExportAll={() => runExport('disliked')}
              onOpenFolder={() => openFolder(dislikeDir)}
            />
          )}

          {page === 'collections' && (
            <CollectionsView
              collections={collections}
              currentTrack={currentTrack}
              onCopyCurrent={(id) => {
                if (currentTrack) void sendTracksToCollection(id, [currentTrack])
              }}
              onOpenFolder={openFolder}
              onOpenNew={() => setCollectionDialog({ mode: 'create' })}
              onEdit={(collection) =>
                setCollectionDialog({ mode: 'edit', collection })
              }
              onRemove={askRemoveCollection}
            />
          )}

          {page === 'duplicates' && <DuplicatesView tracks={tracks} />}

          {page === 'guide' && <GuideView onNavigate={(target) => setPage(target)} />}

          {page === 'settings' && (
            <SettingsView
              state={appState}
              playbackRate={activeRate}
              eqPreset={eqPreset}
              onChooseBaseDir={chooseBaseDir}
              onChooseLikeDir={chooseLikeDir}
              onChooseDislikeDir={chooseDislikeDir}
              onOpenFolder={openFolder}
              onChangeLanguage={changeLanguage}
              onChangeTheme={changeTheme}
              onRateChange={changeRate}
              onEqChange={changeEq}
              onManageCollections={() => setPage('collections')}
              onBackup={backup}
              onRestore={restore}
              onExportM3uLiked={() => exportM3u('liked')}
              onExportM3uDisliked={() => exportM3u('disliked')}
              onMoveLiked={() => askMove('liked')}
              onMoveDisliked={() => askMove('disliked')}
              onOpenGuide={() => setPage('guide')}
              onOpenExternal={openExternal}
              update={updateInfo}
              updateChecking={updateChecking}
              updateCheckFailed={updateCheckFailed}
              updateDownload={updateDownload}
              updateDownloadResult={updateDownloadResult}
              onCheckUpdates={() => {
                void runUpdateCheck(true)
              }}
              onDownloadUpdate={startUpdateDownload}
              onCancelUpdateDownload={cancelUpdateDownload}
              onShowDownloadedUpdate={showDownloadedUpdate}
              notify={notify}
            />
          )}
        </div>

        <PlayerDock
          currentTrack={currentTrack}
          isPlaying={isPlaying}
          currentTime={currentTime}
          duration={duration}
          volume={volume}
          muted={muted}
          playbackRate={activeRate}
          eqPreset={eqPreset}
          shuffle={shuffle}
          liked={Boolean(currentTrack && likedSet.has(currentTrack.path))}
          disliked={Boolean(currentTrack && dislikedSet.has(currentTrack.path))}
          analyser={analyser}
          peaks={peaks}
          upcomingCount={upcoming.length}
          queueOpen={queueOpen}
          onTogglePlay={togglePlay}
          onNext={next}
          onPrev={prev}
          onSeek={seek}
          onVolume={setVolume}
          onToggleMute={toggleMute}
          onRateChange={changeRate}
          onEqChange={changeEq}
          onToggleShuffle={toggleShuffle}
          onToggleLike={() => {
            if (currentTrack) void toggleLike(currentTrack)
          }}
          onToggleDislike={() => {
            if (currentTrack) void toggleDislike(currentTrack)
          }}
          onOpenQueue={() => setQueueOpen((value) => !value)}
          onCopyCurrent={openSendForCurrent}
          onOpenVisualizer={() => setVizOpen(true)}
        />
      </main>

      <audio ref={audioRef} />

      {queueOpen && (
        <QueueDrawer
          upcoming={upcoming}
          onClose={() => setQueueOpen(false)}
          onPlay={(path) => playFromQueue(path)}
        />
      )}

      {vizOpen && currentTrack && analyser && (
        <VisualizerOverlay
          track={currentTrack}
          currentTime={currentTime}
          duration={duration}
          analyser={analyser}
          onClose={() => setVizOpen(false)}
        />
      )}

      {sendDialogTracks && (
        <SendDialog
          tracks={sendDialogTracks}
          collections={collections}
          onClose={() => setSendDialogTracks(null)}
          onSend={(collectionIds) => {
            const pending = sendDialogTracks
            setSendDialogTracks(null)
            void sendTracksToCollections(collectionIds, pending)
          }}
          onNewCollection={() => {
            const pending = sendDialogTracks
            setSendDialogTracks(null)
            setCollectionDialog({ mode: 'create', resumeSend: pending })
          }}
        />
      )}

      {collectionDialog && (
        <CollectionDialog
          mode={collectionDialog.mode}
          collection={collectionDialog.collection}
          onClose={() => setCollectionDialog(null)}
          onSave={saveCollection}
        />
      )}

      {confirmState && (
        <ConfirmDialog
          title={confirmState.title}
          message={confirmState.message}
          confirmLabel={confirmState.confirmLabel}
          cancelLabel={confirmState.cancelLabel}
          danger={confirmState.danger}
          onCancel={() => setConfirmState(null)}
          onConfirm={() => {
            const action = confirmState.onConfirm
            setConfirmState(null)
            action()
          }}
        />
      )}

      {exportActive && exportProgress && (
        <ProgressStrip
          label={t('export.progress', {
            done: exportProgress.done,
            total: exportProgress.total
          })}
          done={exportProgress.done}
          total={exportProgress.total}
          onCancel={cancelExport}
          cancelLabel={t('export.cancel')}
        />
      )}
      {showSendProgress && sendProgress && (
        <ProgressStrip
          label={t('send.progress', {
            done: sendProgress.done,
            total: sendProgress.total,
            name: sendProgressName
          })}
          done={sendProgress.done}
          total={sendProgress.total}
        />
      )}

      {toast && <Toast toast={toast} onDismiss={() => setToast(null)} />}
    </div>
  )
}
