import { useEffect, useId, useMemo, useState } from 'react'
import { Check, FolderPlus, Layers3, Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { CollectionSummary, Track } from '../../../shared/types'
import { tailPath, trackTitle } from '../lib'
import Artwork from './Artwork'
import EmptyState from './EmptyState'
import Modal from './Modal'

interface Props {
  tracks: Track[]
  collections: CollectionSummary[]
  onClose: () => void
  onSend: (collectionIds: string[]) => void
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
  const singleTitle = single ? trackTitle(single) : null
  const subtitle = single
    ? t('send.subtitleSingle', { name: singleTitle ?? single.name })
    : t('send.subtitleMany', { count: tracks.length })
  const [selected, setSelected] = useState<Set<string>>(new Set())

  useEffect(() => {
    setSelected((previous) => {
      if (previous.size === 0) return previous
      const valid = new Set(collections.map((collection) => collection.id))
      const next = new Set([...previous].filter((id) => valid.has(id)))
      return next.size === previous.size ? previous : next
    })
  }, [collections])

  const selectedIds = useMemo(
    () =>
      collections
        .filter((collection) => selected.has(collection.id))
        .map((collection) => collection.id),
    [collections, selected]
  )
  const selectedOne =
    selectedIds.length === 1
      ? collections.find((collection) => collection.id === selectedIds[0])
      : null

  const toggle = (id: string): void => {
    setSelected((previous) => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  return (
    <Modal onClose={onClose} labelledBy={titleId} className="send-modal">
      <div className="modal-head">
        <div className="modal-head-icon">
          {single ? (
            <Artwork
              seed={`${single.name}|${single.folderName}`}
              label={singleTitle ?? single.name}
              cover={single.coverKey}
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
                aria-pressed={selected.has(collection.id)}
                onClick={() => toggle(collection.id)}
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
                <span className="send-card-check" aria-hidden="true">
                  {selected.has(collection.id) && <Check size={14} />}
                </span>
              </button>
            ))}
          </div>
          <div className="modal-actions modal-actions--between">
            <button type="button" className="btn btn--ghost" onClick={onNewCollection}>
              <Plus size={16} />
              {t('send.newCollection')}
            </button>
            <button
              type="button"
              className="btn btn--primary"
              disabled={selectedIds.length === 0}
              onClick={() => onSend(selectedIds)}
            >
              <FolderPlus size={16} />
              {selectedIds.length === 0
                ? t('send.selectPrompt')
                : selectedOne
                  ? t('send.actionOne', { name: selectedOne.name })
                  : t('send.actionMany', { count: selectedIds.length })}
            </button>
          </div>
        </>
      )}
    </Modal>
  )
}
