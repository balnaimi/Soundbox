import { useId, useState } from 'react'
import { CircleAlert, FolderOpen } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type {
  CollectionError,
  CollectionSaveResult,
  CollectionSummary
} from '../../../shared/types'
import { basenameOfPath } from '../lib'
import Modal from './Modal'

interface Props {
  mode: 'create' | 'edit'
  collection?: CollectionSummary
  onClose: () => void
  onSave: (name: string, path: string) => Promise<CollectionSaveResult>
}

export default function CollectionDialog({ mode, collection, onClose, onSave }: Props) {
  const { t } = useTranslation()
  const titleId = useId()
  const [name, setName] = useState(collection?.name ?? '')
  const [path, setPath] = useState(collection?.path ?? '')
  const [error, setError] = useState<CollectionError | null>(null)
  const [saving, setSaving] = useState(false)

  const pathChanged = mode === 'edit' && collection && path !== collection.path
  const canSave = name.trim().length > 0 && path.length > 0 && !saving

  const chooseFolder = async (): Promise<void> => {
    const chosen = await window.api.selectFolder(t('collections.chooseFolderTitle'))
    if (!chosen) return
    const previousBasename = path ? basenameOfPath(path) : ''
    setPath(chosen)
    if (mode === 'create' && (!name.trim() || name.trim() === previousBasename)) {
      setName(basenameOfPath(chosen))
    }
    setError(null)
  }

  const submit = async (): Promise<void> => {
    if (!canSave) return
    setSaving(true)
    setError(null)
    try {
      const result = await onSave(name.trim(), path)
      if (result.ok) {
        onClose()
      } else {
        setError(result.error)
      }
    } catch {
      setError('write-failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal onClose={onClose} labelledBy={titleId} className="collection-modal">
      <div className="modal-head">
        <div>
          <h2 id={titleId} className="modal-title">
            {mode === 'create' ? t('collections.dialogNewTitle') : t('collections.dialogEditTitle')}
          </h2>
          <p className="modal-text">{t('collections.dialogSubtitle')}</p>
        </div>
      </div>

      <form
        className="form"
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <div className="form-field">
          <label htmlFor="collection-name">{t('collections.nameLabel')}</label>
          <input
            id="collection-name"
            type="text"
            className="text-input"
            value={name}
            maxLength={80}
            placeholder={t('collections.namePlaceholder')}
            onChange={(event) => {
              setName(event.target.value)
              setError(null)
            }}
            data-autofocus
          />
        </div>

        <div className="form-field">
          <span className="form-label">{t('collections.folderLabel')}</span>
          <button type="button" className="folder-picker" onClick={() => void chooseFolder()}>
            <FolderOpen size={17} />
            <span className={path ? 'folder-picker-path' : 'folder-picker-empty'}>
              {path || t('collections.folderPlaceholder')}
            </span>
            <span className="folder-picker-action">{t('collections.chooseFolder')}</span>
          </button>
          <span className="field-note">{t('collections.folderNote')}</span>
        </div>

        {pathChanged && (
          <div className="notice notice--warning">
            <CircleAlert size={16} />
            <span>{t('collections.pathChangeNote')}</span>
          </div>
        )}
        {error && (
          <div className="form-error" role="alert">
            <CircleAlert size={16} />
            <span>{t(`collections.errors.${error}`)}</span>
          </div>
        )}

        <div className="modal-actions">
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn btn--primary" disabled={!canSave}>
            {mode === 'create' ? t('collections.create') : t('collections.save')}
          </button>
        </div>
      </form>
    </Modal>
  )
}
