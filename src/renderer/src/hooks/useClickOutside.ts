import { useEffect, type RefObject } from 'react'

/** Run `handler` when a pointer press lands outside `ref`. */
export function useClickOutside<T extends HTMLElement>(
  ref: RefObject<T | null>,
  handler: () => void,
  active = true
): void {
  useEffect(() => {
    if (!active) return
    const onPointerDown = (event: PointerEvent): void => {
      const el = ref.current
      if (!el) return
      if (event.target instanceof Node && !el.contains(event.target)) handler()
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [active, handler, ref])
}
