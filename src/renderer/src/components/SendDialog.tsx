import { useId } from 'react'
import { ArrowUpRight, Layers3, Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { CollectionSummary, Track } from '../../../shared/types'
import { tailPath } from '../lib'
import Artwork from './Artwork'
import EmptyState from './EmptyState'
import Modal from './Modal'

interface Props {
  tracks: Track[]
  collections: CollectionSummary[]
  onClose: () => void
  onSend: (collectionId: string) => void
  onNewCollection: () => void
}

export default function SendDialog({
  tracks,
  collections,
  onClose,
  onSend,
  onNewCollection
}: Props) {
  const { t } = useTranslation()
  const titleId = useId()
  const single = tracks.length === 1 ? tracks[0] : null
  const subtitle = single
    ? t('send.subtitleSingle', { name: single.name })
    : t('send.subtitleMany', { count: tracks.length })

  return (
    <Modal onClose={onClose} labelledBy={titleId} className="send-modal">
      <div className="modal-head">
        <div className="modal-head-icon">
          {single ? (
            <Artwork
              seed={`${single.name}|${single.folderName}`}
              label={single.name}
              size="md"
            />
          ) : (
            <span className="modal-head-glyph">
              <Layers3 size={24} />
            </span>
          )}
        </div>
        <div>
          <h2 id={titleId} className="modal-title">
            {t('send.title')}
          </h2>
          <p className="modal-text">{subtitle}</p>
        </div>
      </div>

      {collections.length === 0 ? (
        <EmptyState
          icon={<Layers3 size={30} />}
          title={t('send.emptyTitle')}
          description={t('send.emptyDesc')}
          action={
            <button
              type="button"
              className="btn btn--primary"
              onClick={onNewCollection}
              data-autofocus
            >
              <Plus size={16} />
              {t('send.emptyAction')}
            </button>
          }
        />
      ) : (
        <>
          <div className="send-grid">
            {collections.map((collection, index) => (
              <button
                type="button"
                key={collection.id}
                className="send-card"
                aria-label={t('send.chooseCollection', { name: collection.name })}
                onClick={() => onSend(collection.id)}
                data-autofocus={index === 0 ? '' : undefined}
              >
                <Artwork seed={collection.name} label={collection.name} size="sm" />
                <span className="send-card-copy">
                  <span className="send-card-name">{collection.name}</span>
                  <span className="send-card-path" title={collection.path}>
                    {tailPath(collection.path)}
                  </span>
                </span>
                <span className="send-card-count">
                  {t('send.collectionCount', { count: collection.count })}
                </span>
                <ArrowUpRight size={17} className="send-card-arrow" />
              </button>
            ))}
          </div>
          <div className="modal-actions modal-actions--between">
            <button type="button" className="btn btn--ghost" onClick={onNewCollection}>
              <Plus size={16} />
              {t('send.newCollection')}
            </button>
          </div>
        </>
      )}
    </Modal>
  )
}
