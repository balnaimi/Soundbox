import { useCallback, useEffect, useRef, useState } from 'react'
import {
  FolderPlus,
  Heart,
  ListMusic,
  Pause,
  Play,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  ThumbsDown,
  Volume2,
  VolumeX,
  Waves
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { Track } from '../../../shared/types'
import { useClickOutside } from '../hooks/useClickOutside'
import { formatTime, trackByline, trackTitle } from '../lib'
import Artwork from './Artwork'
import IconButton from './IconButton'
import Logo from './Logo'
import Waveform from './Waveform'

const RATES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]
const EQ_PRESETS = ['flat', 'bass', 'treble', 'rock', 'vocal'] as const

interface Props {
  currentTrack: Track | null
  isPlaying: boolean
  currentTime: number
  duration: number
  volume: number
  muted: boolean
  playbackRate: number
  eqPreset: string
  shuffle: boolean
  liked: boolean
  disliked: boolean
  analyser: AnalyserNode | null
  peaks: number[] | null
  upcomingCount: number
  queueOpen: boolean
  onTogglePlay: () => void
  onNext: () => void
  onPrev: () => void
  onSeek: (seconds: number) => void
  onVolume: (value: number) => void
  onToggleMute: () => void
  onRateChange: (rate: number) => void
  onEqChange: (preset: string) => void
  onToggleShuffle: () => void
  onToggleLike: () => void
  onToggleDislike: () => void
  onOpenQueue: () => void
  onCopyCurrent: () => void
  onOpenVisualizer: () => void
}

export default function PlayerDock({
  currentTrack,
  isPlaying,
  currentTime,
  duration,
  volume,
  muted,
  playbackRate,
  eqPreset,
  shuffle,
  liked,
  disliked,
  analyser,
  peaks,
  upcomingCount,
  queueOpen,
  onTogglePlay,
  onNext,
  onPrev,
  onSeek,
  onVolume,
  onToggleMute,
  onRateChange,
  onEqChange,
  onToggleShuffle,
  onToggleLike,
  onToggleDislike,
  onOpenQueue,
  onCopyCurrent,
  onOpenVisualizer
}: Props) {
  const { t } = useTranslation()
  const [moreOpen, setMoreOpen] = useState(false)
  const moreRef = useRef<HTMLDivElement | null>(null)
  const closeMore = useCallback(() => setMoreOpen(false), [])
  useClickOutside(moreRef, closeMore, moreOpen)

  useEffect(() => {
    if (!currentTrack) setMoreOpen(false)
  }, [currentTrack])

  useEffect(() => {
    if (!moreOpen) return
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setMoreOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [moreOpen])

  const seekDuration = duration > 0 ? duration : currentTrack?.duration ?? 0
  const progress = seekDuration > 0 ? Math.min(1, currentTime / seekDuration) : 0
  const progressPercent = `${(progress * 100).toFixed(1)}%`
  const currentTitle = currentTrack ? trackTitle(currentTrack) : null
  const currentSubtitle = currentTrack
    ? trackByline(currentTrack) || currentTrack.folderName
    : null

  return (
    <section
      className={`player-dock ${currentTrack ? '' : 'is-idle'}`}
      aria-label={t('player.nowPlaying')}
    >
      <div className="dock-info">
        {currentTrack ? (
          <Artwork
            seed={`${currentTrack.name}|${currentTrack.folderName}`}
            label={currentTitle ?? currentTrack.name}
            cover={currentTrack.coverKey}
            size="lg"
            active
            playing={isPlaying}
          />
        ) : (
          <span className="artwork artwork--lg artwork--placeholder">
            <Logo size={30} />
          </span>
        )}
        <div className="dock-copy">
          <span className="eyebrow eyebrow--small">{t('player.nowPlaying')}</span>
          <span
            className="dock-title"
            title={currentTrack?.fileName ?? currentTitle ?? t('player.idleTitle')}
          >
            {currentTitle ?? t('player.idleTitle')}
          </span>
          <span
            className="dock-sub"
            title={currentTrack?.folderName ?? t('player.idleSubtitle')}
          >
            {currentSubtitle ?? t('player.idleSubtitle')}
          </span>
        </div>
        {currentTrack && (
          <div className="dock-reactions">
            <IconButton
              label={liked ? t('player.unlike') : t('player.like')}
              active={liked}
              className="icon-btn--like"
              onClick={onToggleLike}
            >
              <Heart size={17} fill={liked ? 'currentColor' : 'none'} />
            </IconButton>
            <IconButton
              label={disliked ? t('player.undislike') : t('player.dislike')}
              active={disliked}
              className="icon-btn--dislike"
              onClick={onToggleDislike}
            >
              <ThumbsDown size={17} fill={disliked ? 'currentColor' : 'none'} />
            </IconButton>
          </div>
        )}
      </div>

      <div className="dock-center">
        <div className="transport">
          <IconButton
            label={shuffle ? t('player.shuffleOn') : t('player.shuffle')}
            active={shuffle}
            disabled={!currentTrack}
            onClick={onToggleShuffle}
          >
            <Shuffle size={18} />
          </IconButton>
          <IconButton
            label={t('player.previous')}
            disabled={!currentTrack}
            onClick={onPrev}
          >
            <SkipBack size={20} fill="currentColor" />
          </IconButton>
          <button
            type="button"
            className="play-button"
            aria-label={isPlaying ? t('player.pause') : t('player.play')}
            title={isPlaying ? t('player.pause') : t('player.play')}
            disabled={!currentTrack}
            onClick={onTogglePlay}
          >
            {isPlaying ? (
              <Pause size={22} fill="currentColor" />
            ) : (
              <Play size={22} fill="currentColor" />
            )}
          </button>
          <IconButton label={t('player.next')} disabled={!currentTrack} onClick={onNext}>
            <SkipForward size={20} fill="currentColor" />
          </IconButton>
        </div>

        <div className="seek-row">
          <span className="dock-time">{formatTime(currentTime)}</span>
          <div className={`seek-field ${peaks ? '' : 'seek-field--plain'}`}>
            {peaks && <Waveform peaks={peaks} progress={progress} />}
            <span className="seek-line" aria-hidden="true">
              <span style={{ width: progressPercent }} />
            </span>
            <input
              type="range"
              className="seek-input"
              min={0}
              max={seekDuration || 0}
              step={0.1}
              value={Math.min(currentTime, seekDuration || 0)}
              disabled={!currentTrack || seekDuration <= 0}
              aria-label={t('player.seek')}
              onChange={(event) => onSeek(Number(event.target.value))}
            />
          </div>
          <span className="dock-time">{formatTime(seekDuration)}</span>
        </div>
      </div>

      <div className="dock-side">
        <button
          type="button"
          className="btn btn--primary dock-copyto"
          aria-label={t('player.copyAria')}
          title={t('player.copyAria')}
          disabled={!currentTrack}
          onClick={onCopyCurrent}
        >
          <FolderPlus size={16} />
          {t('player.copyTo')}
        </button>

        <div className="dock-icon-wrap">
          <IconButton
            label={t('player.queue')}
            active={queueOpen}
            disabled={!currentTrack}
            onClick={onOpenQueue}
          >
            <ListMusic size={19} />
          </IconButton>
          {upcomingCount > 0 && (
            <span className="dock-badge" aria-hidden="true">
              {upcomingCount}
            </span>
          )}
        </div>

        <div className="more-wrap" ref={moreRef}>
          <IconButton
            label={t('player.settings')}
            active={moreOpen}
            disabled={!currentTrack}
            ariaExpanded={moreOpen}
            ariaHasPopup
            onClick={() => setMoreOpen((value) => !value)}
          >
            <SlidersHorizontal size={18} />
          </IconButton>

          {moreOpen && (
            <div className="more-popover" role="dialog" aria-label={t('player.settings')}>
              <div className="more-section">
                <div className="more-section-head">
                  <span className="more-label">{t('player.volume')}</span>
                  <IconButton
                    label={muted ? t('player.unmute') : t('player.mute')}
                    onClick={onToggleMute}
                  >
                    {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
                  </IconButton>
                </div>
                <input
                  type="range"
                  className="volume-input"
                  min={0}
                  max={1}
                  step={0.01}
                  value={volume}
                  aria-label={t('player.volume')}
                  onChange={(event) => {
                    if (muted) onToggleMute()
                    onVolume(Number(event.target.value))
                  }}
                />
              </div>

              <div className="more-section">
                <span className="more-label">{t('player.speed')}</span>
                <div className="more-chips">
                  {RATES.map((rate) => (
                    <button
                      type="button"
                      key={rate}
                      className={`mini-chip ${Math.abs(playbackRate - rate) < 0.01 ? 'is-active' : ''}`}
                      aria-pressed={Math.abs(playbackRate - rate) < 0.01}
                      aria-label={`${t('player.speed')} ${rate}×`}
                      onClick={() => onRateChange(rate)}
                    >
                      {rate}×
                    </button>
                  ))}
                </div>
              </div>

              <div className="more-section">
                <span className="more-label">{t('player.equalizer')}</span>
                <div className="more-chips">
                  {EQ_PRESETS.map((preset) => (
                    <button
                      type="button"
                      key={preset}
                      className={`mini-chip ${eqPreset === preset ? 'is-active' : ''}`}
                      aria-pressed={eqPreset === preset}
                      onClick={() => onEqChange(preset)}
                    >
                      {t(`eq.${preset}`)}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                className="btn btn--soft btn--sm more-visualizer"
                disabled={!analyser}
                onClick={() => {
                  setMoreOpen(false)
                  onOpenVisualizer()
                }}
              >
                <Waves size={16} />
                {t('player.visualizer')}
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
