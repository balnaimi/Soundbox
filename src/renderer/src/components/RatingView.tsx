import { useDeferredValue, useMemo, useState } from 'react'
import {
  FolderOpen,
  Heart,
  HeartOff,
  Info,
  RefreshCw,
  Search,
  SearchX,
  ThumbsDown,
  ThumbsUp,
  X
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { Track } from '../../../shared/types'
import { matchesSearch } from '../lib'
import EmptyState from './EmptyState'
import IconButton from './IconButton'
import PageHeader from './PageHeader'
import TrackRow from './TrackRow'

interface Props {
  kind: 'liked' | 'disliked'
  tracks: Track[]
  destination: string
  nonMp3Count: number
  currentTrackPath?: string
  isPlaying: boolean
  exporting?: boolean
  onPlay: (track: Track, list: Track[]) => void
  onRemove: (track: Track) => void
  onExportAll: () => void
  onOpenFolder: () => void
}

export default function RatingView({
  kind,
  tracks,
  destination,
  nonMp3Count,
  currentTrackPath,
  isPlaying,
  exporting = false,
  onPlay,
  onRemove,
  onExportAll,
  onOpenFolder
}: Props) {
  const { t } = useTranslation()
  const prefix = kind === 'liked' ? 'liked' : 'disliked'
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)

  const filtered = useMemo(() => {
    const q = deferredQuery.trim()
    if (!q) return tracks
    return tracks.filter(
      (track) =>
        matchesSearch(track.name, q) ||
        matchesSearch(track.fileName, q) ||
        matchesSearch(track.folderName, q)
    )
  }, [tracks, deferredQuery])

  const Icon = kind === 'liked' ? Heart : ThumbsDown
  const removeLabel = (track: Track): string =>
    kind === 'liked'
      ? t('track.removeLike', { name: track.name })
      : t('track.removeDislike', { name: track.name })

  return (
    <div className="view">
      <PageHeader
        eyebrow={t(`${prefix}.eyebrow`)}
        title={t(`${prefix}.title`)}
        subtitle={t(`${prefix}.subtitle`)}
        actions={
          <>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={onOpenFolder}
              disabled={!destination}
            >
              <FolderOpen size={16} />
              {t(`${prefix}.openFolder`)}
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={onExportAll}
              disabled={tracks.length === 0 || exporting}
            >
              <RefreshCw size={16} className={exporting ? 'spin' : ''} />
              {t(`${prefix}.exportAll`)}
            </button>
          </>
        }
      />

      {!destination && (
        <div className="notice notice--warning">
          <Info size={17} />
          <span>{t(`${prefix}.destinationMissing`)}</span>
        </div>
      )}
      {nonMp3Count > 0 && (
        <div className="notice notice--warning">
          <Info size={17} />
          <span>{t(`${prefix}.carNotice`, { count: nonMp3Count })}</span>
        </div>
      )}

      {tracks.length === 0 ? (
        <EmptyState icon={<Icon size={32} />} title={t(`${prefix}.emptyTitle`)} description={t(`${prefix}.emptyDesc`)} />
      ) : (
        <>
          <div className="rating-strip">
            <span className="chip chip--accent">{t(`${prefix}.count`, { count: tracks.length })}</span>
            {destination && (
              <span className="path-chip" title={destination}>
                <FolderOpen size={13} />
                <span>{destination}</span>
              </span>
            )}
          </div>
          <div className="rating-toolbar">
            <div className="search-field">
              <Search size={17} />
              <input
                type="text"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t(`${prefix}.searchPlaceholder`)}
                aria-label={t('common.search')}
                spellCheck={false}
              />
              {query && (
                <button
                  type="button"
                  className="search-clear"
                  aria-label={t('common.reset')}
                  title={t('common.reset')}
                  onClick={() => setQuery('')}
                >
                  <X size={15} />
                </button>
              )}
            </div>
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={<SearchX size={32} />}
              title={t('library.noMatchTitle')}
              description={t(`${prefix}.noMatch`)}
              action={
                <button type="button" className="btn btn--ghost" onClick={() => setQuery('')}>
                  {t('common.reset')}
                </button>
              }
            />
          ) : (
            <div className="track-list">
              {filtered.map((track) => (
                <TrackRow
                  key={track.path}
                  track={track}
                  active={track.path === currentTrackPath}
                  playing={track.path === currentTrackPath && isPlaying}
                  onPlay={() => onPlay(track, filtered)}
                  actions={
                    <IconButton
                      label={removeLabel(track)}
                      className={kind === 'liked' ? 'icon-btn--like' : 'icon-btn--dislike'}
                      onClick={() => onRemove(track)}
                    >
                      {kind === 'liked' ? <HeartOff size={17} /> : <ThumbsUp size={17} />}
                    </IconButton>
                  }
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
