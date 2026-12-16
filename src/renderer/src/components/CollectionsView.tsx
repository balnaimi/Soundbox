import { useMemo, useState } from 'react'
import {
  FolderOpen,
  FolderPlus,
  History,
  Layers3,
  Pencil,
  Plus,
  Trash2
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { CollectionSummary, Track } from '../../../shared/types'
import { formatDate } from '../lib'
import Artwork from './Artwork'
import CollectionHistoryDialog from './CollectionHistoryDialog'
import EmptyState from './EmptyState'
import IconButton from './IconButton'
import PageHeader from './PageHeader'

interface Props {
  collections: CollectionSummary[]
  currentTrack: Track | null
  onCopyCurrent: (collectionId: string) => void
  onOpenFolder: (path: string) => void
  onOpenNew: () => void
  onEdit: (collection: CollectionSummary) => void
  onRemove: (collection: CollectionSummary) => void
}

export default function CollectionsView({
  collections,
  currentTrack,
  onCopyCurrent,
  onOpenFolder,
  onOpenNew,
  onEdit,
  onRemove
}: Props) {
  const { t, i18n } = useTranslation()
  const [historyId, setHistoryId] = useState<string | null>(null)
  const lang = i18n.language === 'ar' ? 'ar' : 'en'
  const historyCollection = useMemo(
    () => collections.find((collection) => collection.id === historyId) ?? null,
    [collections, historyId]
  )

  return (
    <div className="view">
      <PageHeader
        eyebrow={t('collections.eyebrow')}
        title={t('collections.title')}
        subtitle={t('collections.subtitle')}
        actions={
          <button type="button" className="btn btn--primary" onClick={onOpenNew}>
            <Plus size={16} />
            {t('collections.newCollection')}
          </button>
        }
      />

      {collections.length === 0 ? (
        <EmptyState
          icon={<Layers3 size={32} />}
          title={t('collections.emptyTitle')}
          description={t('collections.emptyDesc')}
          action={
            <button type="button" className="btn btn--primary" onClick={onOpenNew}>
              <Plus size={16} />
              {t('collections.emptyAction')}
            </button>
          }
        />
      ) : (
        <div className="collection-grid">
          {collections.map((collection) => (
            <article className="collection-card" key={collection.id}>
              <div className="collection-card-head">
                <Artwork seed={collection.name} label={collection.name} size="lg" />
                <div className="collection-card-heading">
                  <h2 className="collection-card-name">{collection.name}</h2>
                  <p className="collection-card-path" title={collection.path}>
                    {collection.path}
                  </p>
                </div>
              </div>
              <div className="collection-card-stats">
                <span className="chip chip--accent">
                  {t('collections.cardTrackCount', { count: collection.count })}
                </span>
                {collection.lastCopiedAt != null && (
                  <span className="collection-last">
                    {t('collections.cardLastCopied', {
                      date: formatDate(collection.lastCopiedAt, lang)
                    })}
                  </span>
                )}
              </div>
              <div className="collection-card-actions">
                <button
                  type="button"
                  className="btn btn--soft btn--sm collection-copy"
                  title={t('collections.copyCurrentTitle')}
                  disabled={!currentTrack}
                  onClick={() => onCopyCurrent(collection.id)}
                >
                  <FolderPlus size={15} />
                  {t('collections.copyCurrent')}
                </button>
                <div className="collection-icons">
                  <IconButton
                    label={t('collections.history')}
                    onClick={() => setHistoryId(collection.id)}
                  >
                    <History size={17} />
                  </IconButton>
                  <IconButton
                    label={t('collections.openFolder')}
                    onClick={() => onOpenFolder(collection.path)}
                  >
                    <FolderOpen size={17} />
                  </IconButton>
                  <IconButton label={t('collections.edit')} onClick={() => onEdit(collection)}>
                    <Pencil size={16} />
                  </IconButton>
                  <IconButton
                    label={t('collections.remove')}
                    className="icon-btn--danger"
                    onClick={() => onRemove(collection)}
                  >
                    <Trash2 size={16} />
                  </IconButton>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {historyCollection && (
        <CollectionHistoryDialog
          collection={historyCollection}
          onClose={() => setHistoryId(null)}
          onOpenFolder={onOpenFolder}
        />
      )}
    </div>
  )
}
