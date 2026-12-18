import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Track } from '../../../shared/types'
import { formatTime, trackByline, trackTitle } from '../lib'
import Artwork from './Artwork'

interface Props {
  track: Track
  active?: boolean
  playing?: boolean
  selectable?: boolean
  selected?: boolean
  onSelect?: (selected: boolean) => void
  onPlay: () => void
  actions?: ReactNode
}

export default function TrackRow({
  track,
  active = false,
  playing = false,
  selectable = false,
  selected = false,
  onSelect,
  onPlay,
  actions
}: Props) {
  const { t } = useTranslation()
  const title = trackTitle(track)
  const byline = trackByline(track)
  const playLabel = t('track.play', { name: title })
  return (
    <div
      className={`track-row ${active ? 'is-current' : ''} ${selected ? 'is-selected' : ''} ${
        selectable ? '' : 'track-row--plain'
      }`}
      data-track-path={track.path}
    >
      {selectable && (
        <span className="track-select">
          <input
            type="checkbox"
            className="select-box"
            checked={selected}
            aria-label={t('track.select', { name: title })}
            onChange={(event) => onSelect?.(event.target.checked)}
          />
        </span>
      )}
      <button type="button" className="track-primary" aria-label={playLabel} onClick={onPlay}>
        <Artwork
          seed={`${track.name}|${track.folderName}`}
          label={title}
          cover={track.coverKey}
          size="md"
          active={active}
          playing={playing}
        />
        <span className="track-text">
          <span className="track-name" title={track.fileName}>
            {title}
          </span>
          <span className="track-file">{byline || track.fileName}</span>
        </span>
      </button>
      <span className="track-folder" title={track.folderName}>
        {track.folderName || '—'}
      </span>
      <span className="track-meta">
        <span className="track-ext">{track.ext.replace('.', '').toUpperCase() || '—'}</span>
        <span className="track-time">{track.duration > 0 ? formatTime(track.duration) : '—'}</span>
      </span>
      <span className="track-actions">{actions}</span>
    </div>
  )
}
