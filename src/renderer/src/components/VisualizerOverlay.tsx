import { useEffect, useId, useRef, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { Track } from '../../../shared/types'
import { coverStyle, formatTime, trackByline, trackTitle } from '../lib'
import Artwork from './Artwork'
import Visualizer from './Visualizer'

interface Props {
  track: Track
  currentTime: number
  duration: number
  analyser: AnalyserNode | null
  onClose: () => void
}

export default function VisualizerOverlay({
  track,
  currentTime,
  duration,
  analyser,
  onClose
}: Props) {
  const { t } = useTranslation()
  const titleId = useId()
  const closeRef = useRef<HTMLButtonElement>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const cover = coverStyle(`${track.name}|${track.folderName}`)
  const title = trackTitle(track)
  const bodyStyle = {
    '--glow-a': cover.c1,
    '--glow-b': cover.c2
  } as CSSProperties

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    closeRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCloseRef.current()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      previous?.focus?.()
    }
  }, [])

  return createPortal(
    <div className="viz-overlay" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <div className="viz-glow" style={bodyStyle} aria-hidden="true" />
      <header className="viz-head">
        <div className="viz-track">
          <Artwork
            seed={`${track.name}|${track.folderName}`}
            label={title}
            cover={track.coverKey}
            size="md"
          />
          <div>
            <span className="eyebrow eyebrow--small">{t('player.nowPlaying')}</span>
            <h2 id={titleId} className="viz-title">
              {title}
            </h2>
            <span className="viz-folder">{trackByline(track) || track.folderName}</span>
          </div>
        </div>
        <div className="viz-head-meta">
          <span className="viz-time">
            {formatTime(currentTime)} / {formatTime(duration)}
          </span>
          <button
            type="button"
            ref={closeRef}
            className="icon-btn viz-close"
            aria-label={t('common.close')}
            title={t('common.close')}
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </div>
      </header>
      <div className="viz-stage">
        <Visualizer analyser={analyser} barCount={88} className="viz-canvas" />
      </div>
    </div>,
    document.body
  )
}
