import type { ReactNode } from 'react'

interface Props {
  label: string
  onClick?: () => void
  children: ReactNode
  className?: string
  disabled?: boolean
  active?: boolean
  ariaExpanded?: boolean
  ariaHasPopup?: boolean
}

export default function IconButton({
  label,
  onClick,
  children,
  className = '',
  disabled = false,
  active = false,
  ariaExpanded,
  ariaHasPopup
}: Props) {
  return (
    <button
      type="button"
      className={`icon-btn ${className} ${active ? 'is-active' : ''}`.trim()}
      aria-label={label}
      title={label}
      aria-pressed={active || undefined}
      aria-expanded={ariaExpanded}
      aria-haspopup={ariaHasPopup ? 'dialog' : undefined}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  )
}
