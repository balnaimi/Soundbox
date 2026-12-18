import { useMemo } from 'react'
import { Copy } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { Track } from '../../../shared/types'
import { findDuplicates, formatTime } from '../lib'
import Artwork from './Artwork'
import EmptyState from './EmptyState'
import PageHeader from './PageHeader'

interface Props {
  tracks: Track[]
}

export default function DuplicatesView({ tracks }: Props) {
  const { t } = useTranslation()
  const groups = useMemo(() => findDuplicates(tracks), [tracks])

  return (
    <div className="view">
      <PageHeader
        eyebrow={t('duplicates.eyebrow')}
        title={t('duplicates.title')}
        subtitle={t('duplicates.subtitle')}
      />

      {groups.length === 0 ? (
        <EmptyState
          icon={<Copy size={32} />}
          title={t('duplicates.emptyTitle')}
          description={t('duplicates.emptyDesc')}
        />
      ) : (
        <div className="dupe-list">
          {groups.map((group) => (
            <section className="dupe-group" key={group.key}>
              <header className="dupe-group-head">
                <h2 className="dupe-title">{group.tracks[0].name}</h2>
                <span className="chip">{t('duplicates.groupCount', { count: group.tracks.length })}</span>
              </header>
              <div className="dupe-rows">
                {group.tracks.map((track) => (
                  <div className="dupe-row" key={track.path}>
                    <Artwork
                      seed={`${track.name}|${track.folderName}`}
                      label={track.name}
                      cover={track.coverKey}
                      size="sm"
                    />
                    <div className="dupe-copy">
                      <span className="dupe-name">{track.fileName}</span>
                      <span className="dupe-folder">{track.folderName}</span>
                    </div>
                    <span className="track-ext">{track.ext.replace('.', '').toUpperCase()}</span>
                    <span className="dupe-time">
                      {track.duration > 0 ? formatTime(track.duration) : '—'}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
