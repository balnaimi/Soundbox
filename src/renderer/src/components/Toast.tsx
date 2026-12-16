import { CircleCheck, CircleAlert, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export interface ToastData {
  message: string
  kind: 'ok' | 'error'
  action?: { label: string; run: () => void }
}

interface Props {
  toast: ToastData
  onDismiss: () => void
}

export default function Toast({ toast, onDismiss }: Props) {
  const { t } = useTranslation()
  return (
    <div
      className={`toast ${toast.kind === 'error' ? 'toast--error' : ''}`}
      role={toast.kind === 'error' ? 'alert' : 'status'}
    >
      <span className="toast-icon">
        {toast.kind === 'error' ? <CircleAlert size={17} /> : <CircleCheck size={17} />}
      </span>
      <span className="toast-message">{toast.message}</span>
      {toast.action && (
        <button
          type="button"
          className="toast-action"
          onClick={() => {
            toast.action?.run()
            onDismiss()
          }}
        >
          {toast.action.label}
        </button>
      )}
      <button
        type="button"
        className="toast-close"
        aria-label={t('common.close')}
        title={t('common.close')}
        onClick={onDismiss}
      >
        <X size={14} />
      </button>
    </div>
  )
}
