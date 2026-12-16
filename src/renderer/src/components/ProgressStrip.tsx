interface Props {
  label: string
  done: number
  total: number
  onCancel?: () => void
  cancelLabel?: string
}

export default function ProgressStrip({ label, done, total, onCancel, cancelLabel }: Props) {
  const percent = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0
  return (
    <div className="task-progress" role="status">
      <div className="task-progress-top">
        <span className="task-progress-label">{label}</span>
        <span className="task-progress-percent">{percent}%</span>
      </div>
      <div className="task-progress-track" aria-hidden="true">
        <span style={{ width: `${percent}%` }} />
      </div>
      {onCancel && (
        <button type="button" className="btn btn--ghost btn--sm" onClick={onCancel}>
          {cancelLabel}
        </button>
      )}
    </div>
  )
}
