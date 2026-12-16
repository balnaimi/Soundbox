import { useCallback, useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import type { Track } from '../../../shared/types'
import { playablePath } from '../lib'

const MAX_DECODE_BYTES = 25 * 1024 * 1024

function computePeaks(buffer: AudioBuffer, bins = 96): number[] {
  const data = buffer.getChannelData(0)
  const peaks: number[] = []
  const step = Math.max(1, Math.floor(data.length / bins))
  for (let i = 0; i < bins; i++) {
    const start = i * step
    const end = Math.min(start + step, data.length)
    let max = 0
    for (let j = start; j < end; j++) {
      const v = Math.abs(data[j])
      if (v > max) max = v
    }
    peaks.push(max)
  }
  const m = Math.max(0.0001, ...peaks)
  return peaks.map((p) => p / m)
}

export interface VisualizerState {
  analyser: AnalyserNode | null
  peaks: number[] | null
}

/**
 * Isolated visualiser that NEVER touches the <audio> playback path. It decodes
 * a silent copy of the current track (read over IPC) and plays it through an
 * analyser whose output is disconnected. Also exposes waveform peaks.
 */
export function useVisualizer(
  audioRef: RefObject<HTMLAudioElement | null>,
  currentTrack: Track | null,
  isPlaying: boolean,
  playbackRate = 1
): VisualizerState {
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null)
  const [peaks, setPeaks] = useState<number[] | null>(null)
  const ctxRef = useRef<AudioContext | null>(null)
  const analyserRef = useRef<AnalyserNode | null>(null)
  const bufferRef = useRef<AudioBuffer | null>(null)
  const sourceRef = useRef<AudioBufferSourceNode | null>(null)
  const isPlayingRef = useRef(isPlaying)
  isPlayingRef.current = isPlaying
  const rateRef = useRef(playbackRate)
  rateRef.current = playbackRate

  const ensureContext = useCallback((): AudioContext | null => {
    if (ctxRef.current) return ctxRef.current
    try {
      const Ctor: typeof AudioContext =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      const ctx = new Ctor()
      const an = ctx.createAnalyser()
      an.fftSize = 256
      an.smoothingTimeConstant = 0.82
      ctxRef.current = ctx
      analyserRef.current = an
      setAnalyser(an)
      ctx.resume().catch(() => {})
      return ctx
    } catch {
      return null
    }
  }, [])

  useEffect(() => {
    const unlock = (): void => {
      const ctx = ensureContext()
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {})
    }
    window.addEventListener('click', unlock)
    window.addEventListener('keydown', unlock)
    return () => {
      window.removeEventListener('click', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [ensureContext])

  const stopSource = useCallback(() => {
    const src = sourceRef.current
    if (src) {
      try {
        src.stop()
      } catch {
        // already stopped
      }
      sourceRef.current = null
    }
  }, [])

  const startSource = useCallback(
    (offset: number) => {
      const ctx = ctxRef.current
      const an = analyserRef.current
      const buf = bufferRef.current
      if (!ctx || !an || !buf) return
      stopSource()
      if (ctx.state === 'suspended') ctx.resume().catch(() => {})
      const src = ctx.createBufferSource()
      src.buffer = buf
      // Match the playback rate so the bars do not drift out of sync.
      src.playbackRate.value = rateRef.current
      src.connect(an)
      const o = Math.max(0, Math.min(offset, buf.duration))
      src.start(0, o)
      sourceRef.current = src
    },
    [stopSource]
  )

  useEffect(() => {
    stopSource()
    bufferRef.current = null
    setPeaks(null)
    const track = currentTrack
    if (!track) return
    if (track.size > MAX_DECODE_BYTES) return
    let cancelled = false
    ;(async () => {
      try {
        const ctx = ensureContext()
        if (!ctx) return
        const data = await window.api.readAudio(playablePath(track))
        if (!data) return
        if (cancelled) return
        const ab = data.buffer.slice(
          data.byteOffset,
          data.byteOffset + data.byteLength
        ) as ArrayBuffer
        const buf = await ctx.decodeAudioData(ab)
        if (cancelled) return
        bufferRef.current = buf
        setPeaks(computePeaks(buf))
        if (isPlayingRef.current) {
          const audio = audioRef.current
          startSource(audio ? audio.currentTime : 0)
        }
      } catch {
        // visualiser unavailable for this track; playback is unaffected
      }
    })()
    return () => {
      cancelled = true
    }
  }, [currentTrack, audioRef, ensureContext, stopSource, startSource])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    if (isPlaying) startSource(audio.currentTime)
    else stopSource()
  }, [isPlaying, audioRef, startSource, stopSource])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    const onSeeked = (): void => {
      if (isPlayingRef.current) startSource(audio.currentTime)
    }
    audio.addEventListener('seeked', onSeeked)
    return () => audio.removeEventListener('seeked', onSeeked)
    // `currentTrack` is in the deps on purpose: the <audio> element is mounted
    // only after the initial state load, so a mount-only effect would bind to
    // nothing. Re-running once a track is loaded guarantees it is bound.
  }, [audioRef, startSource, currentTrack])

  // A speed change has to restart the decoded source at the current position,
  // otherwise the analyser keeps running at the old rate.
  useEffect(() => {
    const audio = audioRef.current
    if (audio && isPlayingRef.current) startSource(audio.currentTime)
  }, [playbackRate, audioRef, startSource])

  return { analyser, peaks }
}
