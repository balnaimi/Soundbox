import { useEffect, useState, type CSSProperties } from 'react'
import { coverStyle, coverUrl, getInitial } from '../lib'

interface Props {
  seed: string
  label?: string
  size?: 'sm' | 'md' | 'lg' | 'xl'
  playing?: boolean
  active?: boolean
  className?: string
  /** Content-addressed cover key from the track's embedded art. */
  cover?: string
}

/**
 * Placeholder cover art: a deterministic gradient, pattern and monogram built
 * from the track or collection name. No files or network needed.
 */
export default function Artwork({
  seed,
  label,
  size = 'md',
  playing = false,
  active = false,
  className = '',
  cover
}: Props) {
  const style = coverStyle(seed)
  const [coverFailed, setCoverFailed] = useState(false)
  useEffect(() => setCoverFailed(false), [cover])
  const showCover = Boolean(cover) && !coverFailed
  const vars = {
    '--c1': style.c1,
    '--c2': style.c2,
    '--angle': `${style.angle}deg`
  } as CSSProperties
  return (
    <span
      className={`artwork artwork--${size} ${className}`}
      data-pattern={style.pattern}
      data-active={active || undefined}
      data-playing={active && playing ? true : undefined}
      style={vars}
      aria-hidden="true"
    >
      {showCover && cover ? (
        <img
          className="artwork-cover"
          src={coverUrl(cover)}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => setCoverFailed(true)}
        />
      ) : (
        <>
          <span className="artwork-pattern" />
          <span className="artwork-letter">{getInitial(label || seed)}</span>
        </>
      )}
      {active && playing && (
        <span className="artwork-eq">
          <i />
          <i />
          <i />
          <i />
        </span>
      )}
    </span>
  )
}
