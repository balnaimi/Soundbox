import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { ListMusic, Play, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { Track } from '../../../shared/types'
import { formatTime, trackByline, trackTitle } from '../lib'
import Artwork from './Artwork'

interface Props {
  upcoming: Track[]
  onClose: () => void
  onPlay: (path: string) => void
}

export default function QueueDrawer({ upcoming, onClose, onPlay }: Props) {
  const { t } = useTranslation()
  const titleId = useId()
  const closeRef = useRef<HTMLButtonElement>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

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
    <div
      className="queue-scrim"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <aside className="queue-drawer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="queue-head">
          <div>
            <h2 id={titleId} className="queue-title">
              {t('queue.title')}
            </h2>
            <span className="queue-count">{t('queue.count', { count: upcoming.length })}</span>
          </div>
          <button
            type="button"
            ref={closeRef}
            className="icon-btn"
            aria-label={t('queue.close')}
            title={t('queue.close')}
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </header>

        {upcoming.length === 0 ? (
          <div className="queue-empty">
            <span className="queue-empty-icon">
              <ListMusic size={26} />
            </span>
            <p>{t('queue.empty')}</p>
          </div>
        ) : (
          <div className="queue-list">
            {upcoming.map((track, index) => {
              const title = trackTitle(track)
              return (
                <button
                  type="button"
                  className="queue-item"
                  key={`${track.path}:${index}`}
                  onClick={() => {
                    onPlay(track.path)
                    onClose()
                  }}
                >
                  <span className="queue-index">{String(index + 1).padStart(2, '0')}</span>
                  <Artwork
                    seed={`${track.name}|${track.folderName}`}
                    label={title}
                    cover={track.coverKey}
                    size="sm"
                  />
                  <span className="queue-item-copy">
                    <span className="queue-name">{title}</span>
                    <span className="queue-folder">
                      {trackByline(track) || track.folderName}
                    </span>
                  </span>
                  <span className="queue-time">
                    {track.duration > 0 ? formatTime(track.duration) : '—'}
                  </span>
                  <Play size={15} className="queue-play" fill="currentColor" />
                </button>
              )
            })}
          </div>
        )}
      </aside>
    </div>,
    document.body
  )
}
