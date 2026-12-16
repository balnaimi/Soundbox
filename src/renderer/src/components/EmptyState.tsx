import type { ReactNode } from 'react'

interface Props {
  icon: ReactNode
  title: string
  description?: string
  action?: ReactNode
  className?: string
}

export default function EmptyState({ icon, title, description, action, className = '' }: Props) {
  return (
    <div className={`empty-state ${className}`}>
      <div className="empty-orbit" aria-hidden="true">
        <span className="empty-orbit-ring" />
        <span className="empty-icon">{icon}</span>
      </div>
      <h2 className="empty-title">{title}</h2>
      {description && <p className="empty-desc">{description}</p>}
      {action && <div className="empty-action">{action}</div>}
    </div>
  )
}
