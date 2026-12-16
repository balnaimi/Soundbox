import { useEffect, useId, useState } from 'react'
import { FolderOpen, History } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { CollectionCopy, CollectionSummary } from '../../../shared/types'
import { formatDate } from '../lib'
import Artwork from './Artwork'
import EmptyState from './EmptyState'
import Modal from './Modal'

interface Props {
  collection: CollectionSummary
  onClose: () => void
  onOpenFolder: (path: string) => void
}

export default function CollectionHistoryDialog({ collection, onClose, onOpenFolder }: Props) {
  const { t, i18n } = useTranslation()
  const titleId = useId()
  const [copies, setCopies] = useState<CollectionCopy[] | null>(null)
  const lang = i18n.language === 'ar' ? 'ar' : 'en'

  useEffect(() => {
    let cancelled = false
    window.api
      .collectionCopies(collection.id)
      .then((list) => {
        if (!cancelled) setCopies(list)
      })
      .catch(() => {
        if (!cancelled) setCopies([])
      })
    return () => {
      cancelled = true
    }
  }, [collection.id])

  return (
    <Modal onClose={onClose} labelledBy={titleId} className="history-modal">
      <div className="modal-head">
        <div className="modal-head-icon">
          <Artwork seed={collection.name} label={collection.name} size="md" />
        </div>
        <div>
          <h2 id={titleId} className="modal-title">
            {t('collections.historyTitle', { name: collection.name })}
          </h2>
          <p className="modal-text">
            {t('collections.cardTrackCount', { count: collection.count })}
          </p>
        </div>
      </div>

      {copies === null ? (
        <div className="history-loading">{t('common.loading')}</div>
      ) : copies.length === 0 ? (
        <EmptyState
          icon={<History size={28} />}
          title={t('collections.history')}
          description={t('collections.historyEmpty')}
        />
      ) : (
        <div className="history-list">
          {copies.map((copy) => (
            <div className="history-row" key={`${copy.collectionId}:${copy.trackPath}`}>
              <Artwork
                seed={`${copy.name}|${copy.folderName}`}
                label={copy.name}
                size="sm"
              />
              <div className="history-copy">
                <span className="history-name">{copy.name}</span>
                <span className="history-file">{copy.fileName}</span>
              </div>
              <span className="history-folder" title={copy.folderName}>
                {copy.folderName}
              </span>
              <span className="history-date">{formatDate(copy.copiedAt, lang)}</span>
            </div>
          ))}
        </div>
      )}

      <div className="modal-actions modal-actions--between">
        <button
          type="button"
          className="btn btn--ghost"
          onClick={() => onOpenFolder(collection.path)}
        >
          <FolderOpen size={16} />
          {t('collections.openFolder')}
        </button>
        <button type="button" className="btn btn--primary" onClick={onClose}>
          {t('common.done')}
        </button>
      </div>
    </Modal>
  )
}
