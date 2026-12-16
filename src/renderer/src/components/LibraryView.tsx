import {
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from 'react'
import {
  ArrowDownWideNarrow,
  CheckCheck,
  ChevronDown,
  FolderOpen,
  FolderPlus,
  Heart,
  ListTree,
  Play,
  RefreshCw,
  Search,
  SearchX,
  ThumbsDown,
  X
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { Track } from '../../../shared/types'
import {
  filterByFolder,
  formatTime,
  matchesSearch,
  sortTracks,
  type SortKey
} from '../lib'
import EmptyState from './EmptyState'
import IconButton from './IconButton'
import PageHeader from './PageHeader'
import TrackRow from './TrackRow'

const PAGE_SIZE = 200

export interface ResumeInfo {
  trackName: string
  folderName: string
  position: number
}

interface Props {
  tracks: Track[]
  totalScanned: number
  baseDir: string
  scanning: boolean
  folders: string[]
  folderFilter: string
  onChangeFolder: (folder: string) => void
  currentTrackPath?: string
  isPlaying: boolean
  onChooseFolder: () => void
  onRescan: () => void
  onPlayAll: (list: Track[]) => void
  onPlayTrack: (track: Track, list: Track[]) => void
  onToggleLike: (track: Track) => void
  onToggleDislike: (track: Track) => void
  onSend: (tracks: Track[]) => void
  onBulkLike: (tracks: Track[]) => void
  onBulkDislike: (tracks: Track[]) => void
  bulkBusy: boolean
  resume: ResumeInfo | null
  onResume: () => void
  onDismissResume: () => void
}

export default function LibraryView({
  tracks,
  totalScanned,
  baseDir,
  scanning,
  folders,
  folderFilter,
  onChangeFolder,
  currentTrackPath,
  isPlaying,
  onChooseFolder,
  onRescan,
  onPlayAll,
  onPlayTrack,
  onToggleLike,
  onToggleDislike,
  onSend,
  onBulkLike,
  onBulkDislike,
  bulkBusy,
  resume,
  onResume,
  onDismissResume
}: Props) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const [sortKey, setSortKey] = useState<SortKey>('name')
  const [grouped, setGrouped] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const sentinelRef = useRef<HTMLDivElement | null>(null)
  const selectAllRef = useRef<HTMLInputElement | null>(null)
  const searchRef = useRef<HTMLInputElement | null>(null)

  const effectiveFolder = folders.includes(folderFilter) ? folderFilter : ''

  const filtered = useMemo(() => {
    const inFolder = filterByFolder(tracks, effectiveFolder)
    const q = deferredQuery.trim()
    const searched = q
      ? inFolder.filter(
          (track) =>
            matchesSearch(track.name, q) ||
            matchesSearch(track.fileName, q) ||
            matchesSearch(track.folderName, q)
        )
      : inFolder
    return sortTracks(searched, sortKey)
  }, [tracks, effectiveFolder, deferredQuery, sortKey])

  const visible = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount])
  const hasMore = filtered.length > visible.length

  useEffect(() => {
    setVisibleCount(PAGE_SIZE)
  }, [deferredQuery, sortKey, effectiveFolder])

  useEffect(() => {
    const element = sentinelRef.current
    if (!element || !hasMore) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((count) => count + PAGE_SIZE)
        }
      },
      { rootMargin: '400px' }
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [hasMore, filtered])

  /** A selection must never survive a change of what is on screen. */
  useEffect(() => {
    setSelected((previous) => {
      if (previous.size === 0) return previous
      const valid = new Set(filtered.map((track) => track.path))
      const next = new Set([...previous].filter((path) => valid.has(path)))
      return next.size === previous.size ? previous : next
    })
  }, [filtered])

  const selectedTracks = useMemo(
    () => filtered.filter((track) => selected.has(track.path)),
    [filtered, selected]
  )
  const allSelected = filtered.length > 0 && selectedTracks.length === filtered.length
  const someSelected = selectedTracks.length > 0 && !allSelected

  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = someSelected
  }, [someSelected])

  const groups = useMemo(() => {
    if (!grouped) return null
    const map = new Map<string, Track[]>()
    for (const track of visible) {
      const key = track.folderName || '—'
      const list = map.get(key) ?? []
      list.push(track)
      map.set(key, list)
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  }, [visible, grouped])

  useEffect(() => {
    if (!currentTrackPath) return
    const escaped =
      typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
        ? CSS.escape(currentTrackPath)
        : currentTrackPath.replace(/"/g, '\\"')
    const element = document.querySelector(`[data-track-path="${escaped}"]`)
    element?.scrollIntoView({ block: 'nearest' })
  }, [currentTrackPath])

  const toggleSelected = (path: string): void => {
    setSelected((previous) => {
      const next = new Set(previous)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })
  }

  const clearFilters = (): void => {
    setQuery('')
    onChangeFolder('')
  }

  const renderRow = (track: Track): ReactNode => (
    <TrackRow
      key={track.path}
      track={track}
      active={track.path === currentTrackPath}
      playing={track.path === currentTrackPath && isPlaying}
      selectable
      selected={selected.has(track.path)}
      onSelect={() => toggleSelected(track.path)}
      onPlay={() => onPlayTrack(track, filtered)}
      actions={
        <>
          <IconButton
            label={t('track.like', { name: track.name })}
            className="icon-btn--like"
            onClick={() => onToggleLike(track)}
          >
            <Heart size={17} />
          </IconButton>
          <IconButton
            label={t('track.dislike', { name: track.name })}
            className="icon-btn--dislike"
            onClick={() => onToggleDislike(track)}
          >
            <ThumbsDown size={17} />
          </IconButton>
          <IconButton
            label={t('track.copy', { name: track.name })}
            className="icon-btn--copy"
            onClick={() => onSend([track])}
          >
            <FolderPlus size={17} />
          </IconButton>
        </>
      }
    />
  )

  const loadingLibrary = scanning && baseDir !== '' && tracks.length === 0

  return (
    <div className="view">
      <PageHeader
        eyebrow={t('library.eyebrow')}
        title={t('library.title')}
        subtitle={t('library.subtitle')}
        actions={
          baseDir ? (
            <>
              <button type="button" className="btn btn--ghost" onClick={onChooseFolder}>
                <FolderOpen size={16} />
                {t('library.changeFolder')}
              </button>
              <button
                type="button"
                className="btn btn--ghost"
                onClick={onRescan}
                disabled={scanning}
              >
                <RefreshCw size={16} className={scanning ? 'spin' : ''} />
                {t('library.rescan')}
              </button>
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => onPlayAll(filtered)}
                disabled={filtered.length === 0}
              >
                <Play size={16} fill="currentColor" />
                {t('library.playAll')}
              </button>
            </>
          ) : (
            <button type="button" className="btn btn--primary" onClick={onChooseFolder}>
              <FolderOpen size={16} />
              {t('library.chooseFolder')}
            </button>
          )
        }
      />

      {resume && (
        <div className="resume-card">
          <span className="resume-icon">
            <Play size={18} fill="currentColor" />
          </span>
          <div className="resume-copy">
            <span className="resume-eyebrow">{t('resume.title')}</span>
            <span className="resume-name">{resume.trackName}</span>
            <span className="resume-detail">
              {t('resume.subtitle', {
                folder: resume.folderName,
                time: formatTime(resume.position)
              })}
            </span>
          </div>
          <div className="resume-actions">
            <button type="button" className="btn btn--primary btn--sm" onClick={onResume}>
              <Play size={14} fill="currentColor" />
              {t('resume.resume')}
            </button>
            <button type="button" className="btn btn--ghost btn--sm" onClick={onDismissResume}>
              {t('resume.dismiss')}
            </button>
          </div>
        </div>
      )}

      {!baseDir ? (
        <EmptyState
          icon={<FolderPlus size={32} />}
          title={t('library.emptyTitle')}
          description={t('library.emptyDesc')}
          action={
            <button type="button" className="btn btn--primary" onClick={onChooseFolder}>
              <FolderOpen size={16} />
              {t('library.emptyAction')}
            </button>
          }
        />
      ) : loadingLibrary ? (
        <div className="library-loading" aria-busy="true">
          <div className="library-loading-head">
            <RefreshCw size={18} className="spin" />
            <div>
              <div className="library-loading-title">{t('library.scanningTitle')}</div>
              <div className="library-loading-desc">{t('library.scanningDesc')}</div>
            </div>
          </div>
          <div className="skeleton-list" aria-hidden="true">
            {Array.from({ length: 7 }, (_, index) => (
              <div className="skeleton-row" key={index}>
                <span className="skeleton-check" />
                <span className="skeleton-art" />
                <span className="skeleton-main">
                  <span className="skeleton-line skeleton-line--wide" />
                  <span className="skeleton-line skeleton-line--short" />
                </span>
                <span className="skeleton-line skeleton-line--folder" />
              </div>
            ))}
          </div>
        </div>
      ) : tracks.length === 0 ? (
        <EmptyState
          icon={<CheckCheck size={32} />}
          title={t('library.caughtUpTitle')}
          description={t('library.caughtUpDesc')}
        />
      ) : (
        <>
          <div className="library-toolbar">
            <div className="search-field">
              <Search size={17} />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t('library.searchPlaceholder')}
                aria-label={t('common.search')}
                spellCheck={false}
              />
              {query && (
                <button
                  type="button"
                  className="search-clear"
                  aria-label={t('common.reset')}
                  title={t('common.reset')}
                  onClick={() => {
                    setQuery('')
                    searchRef.current?.focus()
                  }}
                >
                  <X size={15} />
                </button>
              )}
            </div>

            <label className="select-field">
              <span className="select-field-icon">
                <FolderOpen size={16} />
              </span>
              <span className="sr-only">{t('library.folderLabel')}</span>
              <select
                value={effectiveFolder}
                onChange={(event) => onChangeFolder(event.target.value)}
                aria-label={t('library.folderLabel')}
              >
                <option value="">{t('library.allFolders')}</option>
                {folders.map((folder) => (
                  <option key={folder} value={folder}>
                    {folder}
                  </option>
                ))}
              </select>
              <ChevronDown size={15} className="select-chevron" />
            </label>

            <label className="select-field">
              <span className="select-field-icon">
                <ArrowDownWideNarrow size={16} />
              </span>
              <span className="sr-only">{t('library.sortLabel')}</span>
              <select
                value={sortKey}
                onChange={(event) => setSortKey(event.target.value as SortKey)}
                aria-label={t('library.sortLabel')}
              >
                <option value="name">{t('library.sortName')}</option>
                <option value="folder">{t('library.sortFolder')}</option>
                <option value="duration">{t('library.sortDuration')}</option>
                <option value="mtime">{t('library.sortNewest')}</option>
              </select>
              <ChevronDown size={15} className="select-chevron" />
            </label>

            <IconButton
              label={grouped ? t('library.ungroup') : t('library.groupByFolder')}
              active={grouped}
              className="toolbar-icon"
              onClick={() => setGrouped((value) => !value)}
            >
              <ListTree size={18} />
            </IconButton>
          </div>

          <div className="list-meta">
            <label className="select-all">
              <input
                ref={selectAllRef}
                type="checkbox"
                className="select-box"
                checked={allSelected}
                aria-label={t('library.selectAll')}
                onChange={() => {
                  setSelected(
                    allSelected ? new Set() : new Set(filtered.map((track) => track.path))
                  )
                }}
              />
              <span>{t('library.selectAll')}</span>
            </label>
            <div className="list-meta-stats">
              <span className="chip chip--accent">
                {t('library.countUnrated', { count: tracks.length })}
              </span>
              <span className="chip">{t('library.countTotal', { total: totalScanned })}</span>
              {scanning && (
                <span className="chip chip--scan">
                  <RefreshCw size={12} className="spin" />
                  {t('library.scanning')}
                </span>
              )}
            </div>
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={<SearchX size={32} />}
              title={t('library.noMatchTitle')}
              description={t('library.noMatchDesc')}
              action={
                <button type="button" className="btn btn--ghost" onClick={clearFilters}>
                  {t('library.clearFilters')}
                </button>
              }
            />
          ) : (
            <>
              <div className="library-list">
                {groups ? (
                  groups.map(([folder, list]) => (
                    <section className="folder-group" key={folder}>
                      <h2 className="folder-group-head">
                        <FolderOpen size={14} />
                        {t('library.groupHeader', { folder, count: list.length })}
                      </h2>
                      <div className="track-list">{list.map(renderRow)}</div>
                    </section>
                  ))
                ) : (
                  <div className="track-list">{visible.map(renderRow)}</div>
                )}
                {hasMore && (
                  <div className="load-more" ref={sentinelRef}>
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
                    >
                      {t('library.loadMore', {
                        shown: visible.length,
                        total: filtered.length
                      })}
                    </button>
                  </div>
                )}
              </div>

              {selectedTracks.length > 0 && (
                <div
                  className="selection-bar"
                  role="region"
                  aria-label={t('library.selectedCount', { count: selectedTracks.length })}
                >
                  <span className="selection-count">
                    {t('library.selectedCount', { count: selectedTracks.length })}
                  </span>
                  <div className="selection-actions">
                    <button
                      type="button"
                      className="btn btn--primary btn--sm"
                      onClick={() => onSend(selectedTracks)}
                    >
                      <FolderPlus size={15} />
                      {t('library.bulkCopy')}
                    </button>
                    <button
                      type="button"
                      className="btn btn--outline-light btn--sm"
                      disabled={bulkBusy}
                      onClick={() => onBulkLike(selectedTracks)}
                    >
                      <Heart size={15} />
                      {t('library.bulkLike')}
                    </button>
                    <button
                      type="button"
                      className="btn btn--outline-light btn--sm"
                      disabled={bulkBusy}
                      onClick={() => onBulkDislike(selectedTracks)}
                    >
                      <ThumbsDown size={15} />
                      {t('library.bulkDislike')}
                    </button>
                    <button
                      type="button"
                      className="icon-btn selection-clear"
                      aria-label={t('library.clearSelection')}
                      title={t('library.clearSelection')}
                      onClick={() => setSelected(new Set())}
                    >
                      <X size={17} />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}
