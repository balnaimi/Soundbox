import { useCallback, useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import type { Track } from '../../../shared/types'
import { mediaUrl, playablePath, shuffleArray } from '../lib'

const EQ_BANDS = [60, 230, 910, 3600, 14000]
const EQ_PRESETS: Record<string, number[]> = {
  flat: [0, 0, 0, 0, 0],
  bass: [7, 5, 1, 0, 0],
  treble: [0, 0, 1, 5, 7],
  rock: [5, 3, -1, 3, 5],
  vocal: [-2, 1, 4, 3, -1]
}

const VOLUME_KEY = 'volume'
const MUTED_KEY = 'muted'
const DEFAULT_VOLUME = 0.9

function readStoredVolume(): number {
  try {
    const raw = localStorage.getItem(VOLUME_KEY)
    if (raw == null) return DEFAULT_VOLUME
    const v = Number(raw)
    return Number.isFinite(v) && v >= 0 && v <= 1 ? v : DEFAULT_VOLUME
  } catch {
    return DEFAULT_VOLUME
  }
}

function readStoredMuted(): boolean {
  try {
    return localStorage.getItem(MUTED_KEY) === '1'
  } catch {
    return false
  }
}

function persist(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Storage unavailable: the in-memory value still applies.
  }
}

export interface PlayerApi {
  audioRef: RefObject<HTMLAudioElement | null>
  currentTrack: Track | null
  isPlaying: boolean
  currentTime: number
  duration: number
  volume: number
  muted: boolean
  playbackRate: number
  shuffle: boolean
  playTrack: (track: Track, list: Track[], startAt?: number) => void
  playAll: (list: Track[]) => void
  setPlaylist: (list: Track[]) => void
  setShuffle: (on: boolean) => void
  togglePlay: () => void
  next: () => void
  prev: () => void
  seek: (sec: number) => void
  setVolume: (v: number) => void
  toggleMute: () => void
  setPlaybackRate: (r: number) => void
  toggleShuffle: () => void
  eqPreset: string
  setEqPreset: (preset: string) => void
  /** Adopt a preset from settings without creating the audio graph yet. */
  rememberEqPreset: (preset: string) => void
  /** Current shuffle queue (paths) and the playhead inside it. */
  getQueue: () => { paths: string[]; pos: number }
  restoreQueue: (paths: string[], pos: number) => void
  /** What will play after the current track, in order. */
  upcoming: Track[]
  /** Jump straight to a track that is already in the queue. */
  playFromQueue: (path: string) => void
}

const UPCOMING_LIMIT = 40

export interface PlayerOptions {
  /** Called when the media element fails to load/play the current track. */
  onPlaybackError?: () => void
}

export function usePlayer(options?: PlayerOptions): PlayerApi {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const onPlaybackErrorRef = useRef<() => void>(() => {})
  onPlaybackErrorRef.current = options?.onPlaybackError ?? (() => {})

  const [playlist, setPlaylistState] = useState<Track[]>([])
  const playlistRef = useRef<Track[]>([])
  const [currentTrack, setCurrentTrack] = useState<Track | null>(null)
  const currentTrackRef = useRef<Track | null>(null)
  const [currentIndex, setCurrentIndex] = useState(-1)
  const currentIndexRef = useRef(-1)
  const [isPlaying, setIsPlaying] = useState(false)
  const isPlayingRef = useRef(false)
  const [shuffle, setShuffleState] = useState(false)
  const shuffleRef = useRef(false)
  const queueRef = useRef<string[]>([])
  const queuePosRef = useRef(0)
  const [currentTime, setCurrentTime] = useState(0)
  const [upcoming, setUpcoming] = useState<Track[]>([])
  const [duration, setDuration] = useState(0)
  const durationRef = useRef(0)
  const [volume, setVolumeState] = useState(readStoredVolume)
  const volumeRef = useRef(volume)
  const [muted, setMuted] = useState(readStoredMuted)
  const mutedRef = useRef(muted)
  const [playbackRate, setPlaybackRateState] = useState(1)
  const playbackRateRef = useRef(1)
  const [eqPreset, setEqPresetState] = useState('flat')
  const eqPresetRef = useRef('flat')
  /** Set once `applyEq` exists; lets `loadTrack` unlock the EQ without a cycle. */
  const ensureEqRef = useRef<() => void>(() => {})
  const eqFiltersRef = useRef<BiquadFilterNode[]>([])
  const eqContextRef = useRef<AudioContext | null>(null)
  const eqAttemptedRef = useRef(false)
  const playOffsetRef = useRef(0)
  const playingSinceRef = useRef(0)
  const timerRef = useRef<number | null>(null)
  const endingRef = useRef(false)
  const pendingSeekRef = useRef<number | null>(null)
  const backStackRef = useRef<string[]>([])
  const nextRef = useRef<() => void>(() => {})
  // Bumped on every load so a superseded play() rejection cannot stop the new
  // track's clock or flip the UI back to "paused".
  const loadSeqRef = useRef(0)
  // Consecutive load failures, so a run of broken files plays through once
  // instead of looping forever.
  const errorStreakRef = useRef(0)
  const advanceTimerRef = useRef<number | null>(null)
  /** The media element the listeners are currently bound to. */
  const listenersRef = useRef<{ audio: HTMLAudioElement; cleanup: () => void } | null>(null)

  durationRef.current = duration

  const stopTimer = useCallback(() => {
    if (timerRef.current != null) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const startTimer = useCallback(() => {
    stopTimer()
    playingSinceRef.current = Date.now()
    timerRef.current = window.setInterval(() => {
      const t =
        playOffsetRef.current +
        ((Date.now() - playingSinceRef.current) / 1000) * playbackRateRef.current
      setCurrentTime(t)
      const d = durationRef.current
      if (d > 0 && t >= d + 0.5) {
        // fallback when the media element does not fire `ended`
        if (endingRef.current) return
        endingRef.current = true
        stopTimer()
        nextRef.current()
      }
    }, 250)
  }, [stopTimer])

  /**
   * Apply the position a track was loaded at (resume / "continue where you
   * stopped"). The element may refuse a seek until it knows its duration, so
   * the request is kept pending and retried on `loadedmetadata`/`canplay`.
   */
  const applyPendingSeek = useCallback((audio: HTMLAudioElement): void => {
    const target = pendingSeekRef.current
    if (target == null || !Number.isFinite(target)) return
    if (audio.readyState < 1) return
    try {
      audio.currentTime = target
    } catch {
      return
    }
    // Only clear the request once the element really moved there.
    if (Math.abs(audio.currentTime - target) < 1) pendingSeekRef.current = null
  }, [])

  /** Recompute the "up next" preview from the live queue or list order. */
  const refreshUpcoming = useCallback(() => {
    const list = playlistRef.current
    if (list.length === 0) {
      setUpcoming([])
      return
    }
    const out: Track[] = []
    if (shuffleRef.current && queueRef.current.length > 0) {
      for (
        let i = queuePosRef.current;
        i < queueRef.current.length && out.length < UPCOMING_LIMIT;
        i++
      ) {
        const idx = list.findIndex((t) => t.path === queueRef.current[i])
        if (idx >= 0) out.push(list[idx])
      }
    } else {
      // Straight remainder of the list; the wrap-around is not "up next".
      const cur = currentIndexRef.current
      for (let i = cur < 0 ? 0 : cur + 1; i < list.length && out.length < UPCOMING_LIMIT; i++) {
        out.push(list[i])
      }
    }
    setUpcoming(out)
  }, [])

  /**
   * Attach the media-element listeners to the `<audio>` node that is currently
   * mounted.
   *
   * This cannot live in a plain mount effect: the element is rendered only after
   * the initial `getState()` round-trip resolves, which happens *after* the
   * first effect pass, so a mount-only effect would silently attach nothing —
   * taking the resume seek, the end-of-track handling and the error handling
   * with it. Instead it is (re)attached lazily, right before every load/play.
   */
  const attachAudioListeners = useCallback((): HTMLAudioElement | null => {
    const audio = audioRef.current
    if (!audio) return null
    if (listenersRef.current?.audio === audio) return audio
    listenersRef.current?.cleanup()

    const onEnded = (): void => {
      if (endingRef.current) return
      endingRef.current = true
      stopTimer()
      nextRef.current()
    }
    const onPlaying = (): void => {
      errorStreakRef.current = 0
    }
    const onError = (): void => {
      isPlayingRef.current = false
      setIsPlaying(false)
      stopTimer()
      endingRef.current = false
      errorStreakRef.current += 1
      // Only the first failure of a run is announced, so one broken folder does
      // not fire a toast per file.
      if (errorStreakRef.current === 1) onPlaybackErrorRef.current()
      const total = playlistRef.current.length
      // Skip past the unplayable file instead of stalling the queue, but never
      // cycle through the whole list more than once.
      if (total > 1 && errorStreakRef.current < total) {
        if (advanceTimerRef.current != null) window.clearTimeout(advanceTimerRef.current)
        advanceTimerRef.current = window.setTimeout(() => {
          advanceTimerRef.current = null
          nextRef.current()
        }, 400)
      }
    }
    const onDuration = (): void => {
      const d = audio.duration
      if (Number.isFinite(d) && d > 0 && durationRef.current <= 0) {
        setDuration(d)
      }
    }
    const onLoadedMetadata = (): void => {
      onDuration()
      applyPendingSeek(audio)
    }
    const onCanPlay = (): void => {
      if (pendingSeekRef.current == null) return
      applyPendingSeek(audio)
      if (pendingSeekRef.current != null) {
        // The element will not take the seek at all: keep the clock honest
        // about where playback actually is instead of drifting ahead of it.
        pendingSeekRef.current = null
        const actual = Number.isFinite(audio.currentTime) ? audio.currentTime : 0
        playOffsetRef.current = actual
        playingSinceRef.current = Date.now()
        setCurrentTime(actual)
      }
    }

    audio.addEventListener('ended', onEnded)
    audio.addEventListener('playing', onPlaying)
    audio.addEventListener('error', onError)
    audio.addEventListener('canplay', onCanPlay)
    audio.addEventListener('durationchange', onDuration)
    audio.addEventListener('loadedmetadata', onLoadedMetadata)

    listenersRef.current = {
      audio,
      cleanup: () => {
        audio.removeEventListener('ended', onEnded)
        audio.removeEventListener('playing', onPlaying)
        audio.removeEventListener('error', onError)
        audio.removeEventListener('canplay', onCanPlay)
        audio.removeEventListener('durationchange', onDuration)
        audio.removeEventListener('loadedmetadata', onLoadedMetadata)
      }
    }
    return audio
  }, [applyPendingSeek, stopTimer])

  const loadTrack = useCallback(
    (track: Track, startAt?: number) => {
      endingRef.current = false
      const seq = ++loadSeqRef.current
      currentTrackRef.current = track
      setCurrentTrack(track)
      const start = startAt != null && startAt > 0 ? startAt : 0
      playOffsetRef.current = start
      pendingSeekRef.current = start > 0 ? start : null
      setCurrentTime(start)
      setDuration(track.duration || 0)
      const audio = attachAudioListeners()
      if (audio) {
        audio.src = mediaUrl(playablePath(track))
        audio.volume = volumeRef.current
        audio.muted = mutedRef.current
        audio.playbackRate = playbackRateRef.current
        const p = audio.play()
        if (p && typeof p.then === 'function') {
          p.then(
            () => {
              // Belt and braces: if the metadata event already passed us by,
              // this still lands the resume position.
              if (seq === loadSeqRef.current) applyPendingSeek(audio)
            },
            () => {
              // Changing `src` aborts a pending play() with AbortError; that
              // rejection belongs to the previous track and must not stop the
              // clock or the UI of the one now loading.
              if (seq !== loadSeqRef.current) return
              isPlayingRef.current = false
              setIsPlaying(false)
              stopTimer()
            }
          )
        }
        ensureEqRef.current()
      }
      isPlayingRef.current = true
      setIsPlaying(true)
      startTimer()
      refreshUpcoming()
    },
    [applyPendingSeek, attachAudioListeners, refreshUpcoming, startTimer, stopTimer]
  )

  /**
   * Build the shuffle queue as a list of paths, so it survives the library list
   * being re-created (after a like, a dislike or a rescan) without losing the
   * "play everything once" guarantee.
   */
  const rebuildQueue = useCallback((list: Track[], currentIdx: number) => {
    if (!shuffleRef.current || list.length === 0) {
      queueRef.current = []
      queuePosRef.current = 0
      return
    }
    const paths = list.map((t) => t.path)
    const currentPath = currentIdx >= 0 && currentIdx < paths.length ? paths[currentIdx] : ''
    const rest = paths.filter((p) => p !== currentPath)
    queueRef.current = currentPath ? [currentPath, ...shuffleArray(rest)] : shuffleArray(rest)
    queuePosRef.current = currentPath ? 1 : 0
  }, [])

  /** Drop queue entries whose track is gone, keeping the playhead position. */
  const pruneQueue = useCallback((list: Track[]) => {
    const present = new Set(list.map((t) => t.path))
    const played = queueRef.current.slice(0, queuePosRef.current).filter((p) => present.has(p))
    const upcoming = queueRef.current.slice(queuePosRef.current).filter((p) => present.has(p))
    queueRef.current = [...played, ...upcoming]
    queuePosRef.current = played.length
  }, [])

  const playTrack = useCallback(
    (track: Track, list: Track[], startAt?: number) => {
      playlistRef.current = list
      setPlaylistState(list)
      backStackRef.current = []
      const idx = list.findIndex((t) => t.path === track.path)
      currentIndexRef.current = idx
      setCurrentIndex(idx)
      rebuildQueue(list, idx)
      loadTrack(track, startAt)
    },
    [rebuildQueue, loadTrack]
  )

  const playAll = useCallback(
    (list: Track[]) => {
      if (!list.length) return
      playTrack(list[0], list)
    },
    [playTrack]
  )

  const setPlaylist = useCallback(
    (list: Track[]) => {
      playlistRef.current = list
      setPlaylistState(list)
      const now = currentTrackRef.current
      const found = now ? list.findIndex((t) => t.path === now.path) : -1
      // When the playing track is no longer part of the visible list (it was
      // just rated, or the folder filter changed) keep the last position, so
      // "next" and the up-next panel continue from where the user was instead
      // of jumping back to the top of the list.
      const previous = currentIndexRef.current
      const idx =
        found >= 0 ? found : previous >= 0 && previous < list.length ? previous : -1
      currentIndexRef.current = idx
      setCurrentIndex(idx)
      if (shuffleRef.current) {
        // Keep the running shuffle cycle alive; only prune what disappeared.
        if (queueRef.current.length === 0 && queuePosRef.current === 0) {
          rebuildQueue(list, idx)
        } else {
          pruneQueue(list)
        }
      }
      refreshUpcoming()
    },
    [pruneQueue, rebuildQueue, refreshUpcoming]
  )

  const setShuffle = useCallback(
    (on: boolean) => {
      shuffleRef.current = on
      setShuffleState(on)
      if (!on) {
        queueRef.current = []
        queuePosRef.current = 0
      } else {
        rebuildQueue(playlistRef.current, currentIndexRef.current)
      }
      refreshUpcoming()
    },
    [rebuildQueue, refreshUpcoming]
  )

  const next = useCallback(() => {
    const list = playlistRef.current
    if (!list.length) return
    const cur = currentIndexRef.current
    const curPath = currentTrackRef.current?.path
    if (cur >= 0 && curPath) backStackRef.current.push(curPath)
    if (shuffleRef.current) {
      pruneQueue(list)
      if (queuePosRef.current >= queueRef.current.length) {
        // A full cycle is done: reshuffle everything except the current track.
        const rest = list.map((t) => t.path).filter((p) => p !== curPath)
        queueRef.current = shuffleArray(rest.length ? rest : list.map((t) => t.path))
        queuePosRef.current = 0
      }
      const path = queueRef.current[queuePosRef.current++]
      const idx = list.findIndex((t) => t.path === path)
      const target = idx >= 0 ? idx : 0
      currentIndexRef.current = target
      setCurrentIndex(target)
      loadTrack(list[target])
      return
    }
    const idx = cur < 0 ? 0 : (cur + 1) % list.length
    currentIndexRef.current = idx
    setCurrentIndex(idx)
    loadTrack(list[idx])
  }, [loadTrack, pruneQueue])

  const prev = useCallback(() => {
    const list = playlistRef.current
    if (!list.length) return
    const pos = isPlayingRef.current
      ? playOffsetRef.current +
        ((Date.now() - playingSinceRef.current) / 1000) * playbackRateRef.current
      : playOffsetRef.current

    const restart = (): void => {
      playOffsetRef.current = 0
      playingSinceRef.current = Date.now()
      setCurrentTime(0)
      const audio = audioRef.current
      if (audio) {
        try {
          audio.currentTime = 0
        } catch {
          // ignore
        }
      }
    }

    // First press: rewind the track that is already past its grace period.
    if (pos > 3) {
      restart()
      return
    }

    // Second press: step back through the actual play history, skipping any
    // entry that is no longer in the list.
    const stack = backStackRef.current
    while (stack.length > 0) {
      const path = stack.pop() as string
      const idx = list.findIndex((t) => t.path === path)
      if (idx >= 0) {
        currentIndexRef.current = idx
        setCurrentIndex(idx)
        loadTrack(list[idx])
        return
      }
    }

    // No history (the track was picked directly from the list): fall back to
    // the previous entry in list order.
    if (list.length > 1) {
      const cur = currentIndexRef.current
      const idx = cur <= 0 ? list.length - 1 : cur - 1
      backStackRef.current = []
      currentIndexRef.current = idx
      setCurrentIndex(idx)
      loadTrack(list[idx])
      return
    }

    restart()
  }, [loadTrack])

  const togglePlay = useCallback(() => {
    const audio = attachAudioListeners()
    if (!audio) return
    if (isPlayingRef.current) {
      audio.pause()
      isPlayingRef.current = false
      setIsPlaying(false)
      stopTimer()
      playOffsetRef.current =
        playOffsetRef.current +
        ((Date.now() - playingSinceRef.current) / 1000) * playbackRateRef.current
      setCurrentTime(playOffsetRef.current)
      return
    }
    if (!audio.src && playlistRef.current.length) {
      const idx = 0
      currentIndexRef.current = idx
      setCurrentIndex(idx)
      loadTrack(playlistRef.current[idx])
      return
    }
    const p = audio.play()
    if (p && typeof p.then === 'function') {
      const seq = loadSeqRef.current
      p.then(
        () => {
          if (seq === loadSeqRef.current) applyPendingSeek(audio)
        },
        () => {
          if (seq !== loadSeqRef.current) return
          isPlayingRef.current = false
          setIsPlaying(false)
          stopTimer()
        }
      )
    }
    isPlayingRef.current = true
    setIsPlaying(true)
    startTimer()
  }, [applyPendingSeek, attachAudioListeners, loadTrack, startTimer, stopTimer])

  const toggleShuffle = useCallback(() => {
    setShuffle(!shuffleRef.current)
  }, [setShuffle])

  const seek = useCallback((sec: number) => {
    const d = durationRef.current
    let target = Number.isFinite(sec) ? sec : 0
    if (target < 0) target = 0
    if (d > 0 && target > d) target = d
    playOffsetRef.current = target
    playingSinceRef.current = Date.now()
    setCurrentTime(target)
    const audio = audioRef.current
    if (audio) {
      try {
        audio.currentTime = target
      } catch {
        // ignore if the element cannot seek
      }
    }
  }, [])

  const setVolume = useCallback((v: number) => {
    const val = Math.max(0, Math.min(1, v))
    volumeRef.current = val
    setVolumeState(val)
    persist(VOLUME_KEY, String(val))
    const audio = audioRef.current
    if (audio) audio.volume = val
  }, [])

  const toggleMute = useCallback(() => {
    const val = !mutedRef.current
    mutedRef.current = val
    setMuted(val)
    persist(MUTED_KEY, val ? '1' : '0')
    const audio = audioRef.current
    if (audio) audio.muted = val
  }, [])

  const setPlaybackRate = useCallback((r: number) => {
    const val = Math.min(2, Math.max(0.5, r))
    if (isPlayingRef.current) {
      playOffsetRef.current =
        playOffsetRef.current +
        ((Date.now() - playingSinceRef.current) / 1000) * playbackRateRef.current
      playingSinceRef.current = Date.now()
    }
    playbackRateRef.current = val
    setPlaybackRateState(val)
    const audio = audioRef.current
    if (audio) audio.playbackRate = val
  }, [])

  const applyEq = useCallback((preset: string) => {
    const gains = EQ_PRESETS[preset] || EQ_PRESETS.flat
    if (!eqContextRef.current && !eqAttemptedRef.current) {
      const audio = audioRef.current
      if (!audio) return
      eqAttemptedRef.current = true
      try {
        const Ctor: typeof AudioContext =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
        const ctx = new Ctor()
        const source = ctx.createMediaElementSource(audio)
        const filters = EQ_BANDS.map((freq) => {
          const f = ctx.createBiquadFilter()
          f.type = 'peaking'
          f.frequency.value = freq
          f.Q.value = 1
          f.gain.value = 0
          return f
        })
        let prev: AudioNode = source
        for (const f of filters) {
          prev.connect(f)
          prev = f
        }
        const gain = ctx.createGain()
        prev.connect(gain)
        gain.connect(ctx.destination)
        eqFiltersRef.current = filters
        eqContextRef.current = ctx
        ctx.resume().catch(() => {})
      } catch {
        eqContextRef.current = null
      }
    }
    const filters = eqFiltersRef.current
    if (filters.length) {
      filters.forEach((f, i) => {
        f.gain.value = gains[i] ?? 0
      })
    }
  }, [])

  /**
   * Apply the remembered preset the first time the user actually interacts.
   * Creating the audio graph before a gesture would leave a suspended context
   * in the signal path, which is exactly how an equaliser turns into silence.
   */
  const ensureEqApplied = useCallback(() => {
    const ctx = eqContextRef.current
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {})
      return
    }
    if (eqPresetRef.current && eqPresetRef.current !== 'flat') applyEq(eqPresetRef.current)
  }, [applyEq])

  const setEqPreset = useCallback(
    (preset: string) => {
      eqPresetRef.current = preset
      setEqPresetState(preset)
      applyEq(preset)
      if (eqContextRef.current) eqContextRef.current.resume().catch(() => {})
    },
    [applyEq]
  )

  const rememberEqPreset = useCallback((preset: string) => {
    eqPresetRef.current = preset
    setEqPresetState(preset)
  }, [])

  const getQueue = useCallback(
    (): { paths: string[]; pos: number } => ({
      paths: [...queueRef.current],
      pos: queuePosRef.current
    }),
    []
  )

  /** Continue a saved shuffle session instead of starting a fresh order. */
  const restoreQueue = useCallback((paths: string[], pos: number) => {
    if (!shuffleRef.current || !Array.isArray(paths) || paths.length === 0) return
    const present = new Set(playlistRef.current.map((t) => t.path))
    const start = Number.isFinite(pos) ? Math.max(0, Math.floor(pos)) : 0
    const kept: string[] = []
    let keptBeforePlayhead = 0
    for (let i = 0; i < paths.length; i++) {
      if (!present.has(paths[i])) continue
      if (i < start) keptBeforePlayhead++
      kept.push(paths[i])
    }
    if (kept.length === 0) return
    queueRef.current = kept
    queuePosRef.current = Math.min(keptBeforePlayhead, kept.length)
    refreshUpcoming()
  }, [refreshUpcoming])

  /** Jump to a track that is already part of the current queue. */
  const playFromQueue = useCallback(
    (path: string) => {
      const list = playlistRef.current
      const idx = list.findIndex((t) => t.path === path)
      if (idx < 0) return
      const curPath = currentTrackRef.current?.path
      if (curPath) backStackRef.current.push(curPath)
      if (shuffleRef.current) {
        const qi = queueRef.current.indexOf(path, queuePosRef.current)
        if (qi >= 0) queuePosRef.current = qi + 1
      }
      currentIndexRef.current = idx
      setCurrentIndex(idx)
      loadTrack(list[idx])
    },
    [loadTrack]
  )

  nextRef.current = next
  ensureEqRef.current = ensureEqApplied

  // A click or key press is the gesture the audio context needs.
  useEffect(() => {
    const unlock = (): void => ensureEqApplied()
    window.addEventListener('click', unlock)
    window.addEventListener('keydown', unlock)
    return () => {
      window.removeEventListener('click', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [ensureEqApplied])

  useEffect(() => {
    return () => {
      listenersRef.current?.cleanup()
      listenersRef.current = null
      stopTimer()
      if (advanceTimerRef.current != null) {
        window.clearTimeout(advanceTimerRef.current)
        advanceTimerRef.current = null
      }
    }
  }, [stopTimer])

  return {
    audioRef,
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    volume,
    muted,
    playbackRate,
    shuffle,
    playTrack,
    playAll,
    setPlaylist,
    setShuffle,
    togglePlay,
    next,
    prev,
    seek,
    setVolume,
    toggleMute,
    setPlaybackRate,
    toggleShuffle,
    eqPreset,
    setEqPreset,
    rememberEqPreset,
    getQueue,
    restoreQueue,
    upcoming,
    playFromQueue
  }
}
