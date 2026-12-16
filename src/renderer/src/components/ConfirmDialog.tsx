import { AlertTriangle } from 'lucide-react'
import { useId } from 'react'
import Modal from './Modal'

interface Props {
  title: string
  message: string
  confirmLabel: string
  cancelLabel: string
  onConfirm: () => void
  onCancel: () => void
  danger?: boolean
}

export default function ConfirmDialog({
  title,
  message,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  danger = false
}: Props) {
  const titleId = useId()
  return (
    <Modal onClose={onCancel} labelledBy={titleId} className="modal--sm" showClose={false}>
      <div className={`confirm-head ${danger ? 'confirm-head--danger' : ''}`}>
        <span className="confirm-icon">
          <AlertTriangle size={22} />
        </span>
        <h2 id={titleId} className="modal-title">
          {title}
        </h2>
      </div>
      <p className="modal-text">{message}</p>
      <div className="modal-actions">
        <button type="button" className="btn btn--ghost" onClick={onCancel} data-autofocus>
          {cancelLabel}
        </button>
        <button
          type="button"
          className={`btn ${danger ? 'btn--danger' : 'btn--primary'}`}
          onClick={onConfirm}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  )
}
